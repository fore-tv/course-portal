import assert from "node:assert/strict";
import { before, beforeEach, mock, test } from "node:test";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import type { Viewer } from "@/lib/access";

// Course managers may manage the logins of their own course and nothing else.
// The database is a stand-in that answers queued results in order and records
// every write and WHERE clause, so these tests check both the HTTP status and
// that the query itself was scoped to the manager's course.

const dialect = new PgDialect();
const results: unknown[][] = [];
const wheres: Array<{ sql: string; params: unknown[] }> = [];
const writes: Array<{ op: string; values?: unknown }> = [];
const invites: string[] = [];
let session: { user: { id: string } } | null;

function chain(): unknown {
  const c: Record<string, unknown> = {};
  for (const m of ["from", "leftJoin", "innerJoin", "orderBy"]) c[m] = () => c;
  c.where = (p: SQL) => {
    wheres.push(dialect.sqlToQuery(p));
    return c;
  };
  c.returning = () => c;
  c.then = (resolve: (v: unknown) => void) => resolve(results.shift() ?? []);
  return c;
}

mock.module("server-only", {});
mock.module("@/auth", { namedExports: { auth: async () => session } });
mock.module("@/lib/invites", {
  namedExports: {
    sendInvite: async (email: string) => {
      invites.push(email);
      return { url: "https://portal.example.test/set-password?token=redacted", email: "logged" };
    },
  },
});
mock.module("@/lib/db", {
  namedExports: {
    db: {
      select: () => chain(),
      insert: () => ({
        values: (values: Record<string, unknown>) => {
          writes.push({ op: "insert", values });
          return { returning: async () => [{ id: "new-user", emailVerified: null, ...values }] };
        },
      }),
      delete: () => {
        writes.push({ op: "delete" });
        return chain();
      },
      update: () => ({
        set: (values: unknown) => {
          writes.push({ op: "update", values });
          return chain();
        },
      }),
    },
  },
});

const staff: Viewer = { id: "staff-1", name: "Staff", email: "staff@a.test", role: "course", courseId: "course-a", courseManager: false };
const manager: Viewer = { ...staff, id: "manager-1", courseManager: true };
const admin: Viewer = { ...staff, id: "admin-1", role: "admin", courseId: null, courseManager: false };

let addUser: typeof import("@/app/api/admin/courses/[id]/users/route");
let userRoute: typeof import("@/app/api/admin/users/[id]/route");
let inviteRoute: typeof import("@/app/api/admin/users/[id]/invite/route");
before(async () => {
  addUser = await import("@/app/api/admin/courses/[id]/users/route");
  userRoute = await import("@/app/api/admin/users/[id]/route");
  inviteRoute = await import("@/app/api/admin/users/[id]/invite/route");
});

/** Signs in as `who`: the first query every route makes is getViewer's. */
function as(who: Viewer) {
  session = { user: { id: who.id } };
  results.push([who]);
}
beforeEach(() => {
  results.length = 0;
  wheres.length = 0;
  writes.length = 0;
  invites.length = 0;
});

const params = <T>(value: T) => ({ params: Promise.resolve(value) });
const json = (method: string, body: unknown) =>
  new Request("https://portal.example.test", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const newLogin = { name: "Pat", email: "pat@course-a.test", courseManager: true };

test("a course user who isn't a manager can't add, re-invite, remove or promote", async () => {
  as(staff);
  assert.equal((await addUser.POST(json("POST", newLogin), params({ id: "course-a" }))).status, 403);
  as(staff);
  assert.equal((await inviteRoute.POST(json("POST", {}), params({ id: "other" }))).status, 403);
  as(staff);
  assert.equal((await userRoute.DELETE(json("DELETE", {}), params({ id: "other" }))).status, 403);
  as(staff);
  assert.equal((await userRoute.PATCH(json("PATCH", { courseManager: true }), params({ id: staff.id }))).status, 403);
  session = null;
  assert.equal((await userRoute.DELETE(json("DELETE", {}), params({ id: "other" }))).status, 403);
  assert.deepEqual(writes, []);
  assert.deepEqual(invites, []);
});

test("a manager adding a login to another course gets a 404 and nothing is written", async () => {
  as(manager);
  const res = await addUser.POST(json("POST", newLogin), params({ id: "course-b" }));
  assert.equal(res.status, 404);
  assert.deepEqual(writes, []);
  assert.deepEqual(invites, []);
});

test("a manager adds staff to their own course, never as a manager", async () => {
  as(manager);
  results.push([{ id: "course-a", name: "Course A" }]);
  const res = await addUser.POST(json("POST", newLogin), params({ id: "course-a" }));
  assert.equal(res.status, 200);
  assert.deepEqual(writes, [
    { op: "insert", values: { name: "Pat", email: "pat@course-a.test", role: "course", courseId: "course-a", courseManager: false } },
  ]);
  assert.deepEqual(invites, ["pat@course-a.test"]);
});

test("an admin can add a manager directly", async () => {
  as(admin);
  results.push([{ id: "course-b", name: "Course B" }]);
  assert.equal((await addUser.POST(json("POST", newLogin), params({ id: "course-b" }))).status, 200);
  assert.equal((writes[0]!.values as { courseManager: boolean }).courseManager, true);
});

test("a manager's remove and re-invite are scoped to their own course's logins; others are 404", async () => {
  as(manager);
  results.push([]); // the scoped delete finds nothing: the login is on another course
  assert.equal((await userRoute.DELETE(json("DELETE", {}), params({ id: "user-on-course-b" }))).status, 404);
  as(manager);
  results.push([]);
  assert.equal((await inviteRoute.POST(json("POST", {}), params({ id: "user-on-course-b" }))).status, 404);
  assert.deepEqual(invites, []);
  const scoped = wheres.filter((w) => w.sql.includes('"users"."course_id"'));
  assert.equal(scoped.length, 2);
  for (const w of scoped) {
    assert.match(w.sql, /"users"\."id" = \$1 and "users"\."course_id" = \$2 and "users"\."role" = \$3/);
    assert.deepEqual(w.params, ["user-on-course-b", "course-a", "course"]);
  }
});

test("a manager can remove and re-invite their own staff, but not themselves", async () => {
  as(manager);
  results.push([{ id: "staff-1" }]);
  assert.equal((await userRoute.DELETE(json("DELETE", {}), params({ id: "staff-1" }))).status, 200);
  as(manager);
  results.push([{ email: "staff@a.test", courseName: "Course A" }]);
  assert.equal((await inviteRoute.POST(json("POST", {}), params({ id: "staff-1" }))).status, 200);
  assert.deepEqual(invites, ["staff@a.test"]);
  as(manager);
  assert.equal((await userRoute.DELETE(json("DELETE", {}), params({ id: manager.id }))).status, 400);
  assert.equal(writes.filter((w) => w.op === "delete").length, 1);
});

test("only an admin toggles the manager flag, and only on course logins", async () => {
  as(manager);
  assert.equal((await userRoute.PATCH(json("PATCH", { courseManager: true }), params({ id: "staff-1" }))).status, 403);
  as(admin);
  assert.equal((await userRoute.PATCH(json("PATCH", { courseManager: "yes" }), params({ id: "staff-1" }))).status, 400);
  as(admin);
  results.push([{ id: "staff-1", courseManager: true }]);
  const ok = await userRoute.PATCH(json("PATCH", { courseManager: true }), params({ id: "staff-1" }));
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { user: { id: "staff-1", courseManager: true } });
  assert.match(wheres.at(-1)!.sql, /"users"\."role" = \$2/);
  as(admin);
  results.push([]);
  assert.equal((await userRoute.PATCH(json("PATCH", { courseManager: true }), params({ id: "admin-2" }))).status, 404);
});
