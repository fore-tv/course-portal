import assert from "node:assert/strict";
import { before, beforeEach, mock, test } from "node:test";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import type { Viewer } from "@/lib/access";
import { streamOverlays, streams, users } from "@/lib/db/schema";

const courseViewer: Viewer = {
  id: "course-user",
  name: "Course user",
  email: "course@example.test",
  role: "course",
  courseId: "course-a",
  courseManager: false,
};
const admin: Viewer = { ...courseViewer, id: "staff", role: "admin", courseId: null };
const own = { id: "own", courseId: "course-a", isActive: true, forecloudSlug: "own-feed" };
const foreign = { ...own, id: "foreign", courseId: "course-b", forecloudSlug: "other-feed" };
const inactive = { ...own, id: "inactive", isActive: false };
const overlay = { id: "logo", streamId: own.id, imageUrl: "https://example.test/logo.png" };
const otherOverlay = { ...overlay, id: "other-stream-logo", streamId: foreign.id };
const fixtureStreams = [own, foreign, inactive];
const dialect = new PgDialect();

let account: Viewer | null;
let session: { user: { id: string; role: string } } | null;
const requests: Array<{ slug: string; path: string; method?: string; body?: unknown }> = [];
const refreshes: Array<string | null> = [];
const mutations: Array<{ operation: string; params: unknown[] }> = [];

function overlayMutation(operation: string) {
  return {
    where(predicate: SQL) {
      const { sql, params } = dialect.sqlToQuery(predicate);
      // A mutation scoped only by overlay ID would allow cross-stream changes.
      assert.match(sql, /"stream_overlays"\."id" = \$1/);
      assert.match(sql, /"stream_overlays"\."stream_id" = \$2/);
      mutations.push({ operation, params });
      return {
        returning: async () =>
          [overlay, otherOverlay].filter((row) => row.id === params[0] && row.streamId === params[1]),
      };
    },
  };
}

mock.module("server-only", {});
mock.module("@/auth", { namedExports: { auth: async () => session } });
mock.module("@/lib/db", {
  namedExports: {
    db: {
      select() {
        return {
          from(table: unknown) {
            return {
              async where(predicate: SQL) {
                const { params: [id] } = dialect.sqlToQuery(predicate);
                if (table === users) return account?.id === id ? [account] : [];
                if (table === streams) return fixtureStreams.filter((stream) => stream.id === id);
                assert.fail("unexpected select");
              },
            };
          },
        };
      },
      update(table: unknown) {
        assert.equal(table, streamOverlays);
        return { set: () => overlayMutation("update") };
      },
      delete(table: unknown) {
        assert.equal(table, streamOverlays);
        return overlayMutation("delete");
      },
      insert() {
        assert.fail("unexpected insert");
      },
    },
  },
});
let forecloudAnswer: Response | null = null;
mock.module("@/lib/forecloud", {
  namedExports: {
    clampUptimeDays: (raw: unknown) => Math.min(31, Math.max(1, Number(raw) || 14)),
    forecloudConfigured: () => true,
    forecloudFetch: async (slug: string, path: string, init?: RequestInit) => {
      requests.push({ slug, path, ...(init?.method ? { method: init.method, body: init.body } : {}) });
      if (forecloudAnswer) return forecloudAnswer;
      return Response.json({
        mode: "program",
        modeSince: "2026-01-01T12:00:00Z",
        healthy: true,
        open: true,
        hours: "07:00-18:00 America/New_York",
        lastFailure: { reason: "encoder detail" },
      });
    },
    forecloudPlayerUrl: async () => null,
    refreshOverlays: async (slug: string | null) => {
      refreshes.push(slug);
      return { state: "on-air" };
    },
  },
});

let access: typeof import("@/lib/access");
let forecloud: typeof import("@/app/api/streams/[id]/forecloud/[resource]/route");
let overlays: typeof import("@/app/api/streams/[id]/overlays/route");
let overlayRoute: typeof import("@/app/api/streams/[id]/overlays/[overlayId]/route");
let adminStreams: typeof import("@/app/api/admin/streams/route");

before(async () => {
  access = await import("@/lib/access");
  forecloud = await import("@/app/api/streams/[id]/forecloud/[resource]/route");
  overlays = await import("@/app/api/streams/[id]/overlays/route");
  overlayRoute = await import("@/app/api/streams/[id]/overlays/[overlayId]/route");
  adminStreams = await import("@/app/api/admin/streams/route");
});

beforeEach(() => {
  account = courseViewer;
  // Retain an old admin claim to exercise the database as the authority.
  session = { user: { id: courseViewer.id, role: "admin" } };
  requests.length = 0;
  forecloudAnswer = null;
  refreshes.length = 0;
  mutations.length = 0;
});

const params = <T>(value: T) => ({ params: Promise.resolve(value) });
const request = () => new Request("https://portal.example.test");
const write = (method: string) =>
  new Request("https://portal.example.test", {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Graphic", imageUrl: overlay.imageUrl }),
  });

test("getViewer requires a session and an existing database user", async () => {
  session = null;
  assert.equal(await access.getViewer(), null);
  session = { user: { id: courseViewer.id, role: "admin" } };
  account = null;
  assert.equal(await access.getViewer(), null);
});

test("the database controls admin access and course reassignment", async () => {
  assert.equal(await access.getAdmin(), null);
  account = { ...courseViewer, courseId: "course-b" };
  const viewer = await access.getViewer();
  assert.ok(viewer);
  assert.equal(await access.getStreamFor(viewer, own.id), null);
  assert.deepEqual(await access.getStreamFor(viewer, foreign.id), foreign);
  account = { ...courseViewer, role: "admin", courseId: null };
  assert.deepEqual(await access.getAdmin(), account);
});

test("course and stream permissions include unassigned and inactive cases", async () => {
  assert.equal(access.canSeeStream(courseViewer, own), true);
  assert.equal(access.canSeeStream(courseViewer, foreign), false);
  assert.equal(access.canSeeStream({ ...courseViewer, courseId: null }, own), false);
  assert.equal(await access.getStreamFor(courseViewer, inactive.id), null);
  assert.equal(await access.getStreamFor(courseViewer, "missing"), null);
  assert.deepEqual(await access.getStreamFor(admin, inactive.id), inactive);
});

test("ForeCloud GET returns 401 without a session", async () => {
  session = null;
  const res = await forecloud.GET(request(), params({ id: own.id, resource: "status" }));
  assert.equal(res.status, 401);
  assert.deepEqual(requests, []);
});

test("ForeCloud GET hides foreign, inactive, missing and unknown resources", async () => {
  for (const [id, resource] of [
    [foreign.id, "status"],
    [inactive.id, "snapshot"],
    ["missing", "overlay"],
    [own.id, "unknown"],
    [own.id, "constructor"],
    [own.id, "toString"],
  ]) {
    assert.equal((await forecloud.GET(request(), params({ id, resource }))).status, 404);
  }
  assert.deepEqual(requests, []);
});

test("ForeCloud GET trims diagnostic fields for the course and retains them for staff", async () => {
  const ownStatus = await forecloud.GET(request(), params({ id: own.id, resource: "status" }));
  assert.equal(ownStatus.status, 200);
  assert.equal(ownStatus.headers.get("cache-control"), "no-store");
  assert.deepEqual(await ownStatus.json(), {
    mode: "program", modeSince: "2026-01-01T12:00:00Z", healthy: true,
    open: true, hours: "07:00-18:00 America/New_York",
  });
  account = admin;
  session = { user: { id: admin.id, role: "course" } };
  const staffStatus = await forecloud.GET(request(), params({ id: foreign.id, resource: "status" }));
  assert.equal(staffStatus.status, 200);
  assert.deepEqual((await staffStatus.json()).lastFailure, { reason: "encoder detail" });
  assert.deepEqual(requests, [
    { slug: own.forecloudSlug, path: "/status" },
    { slug: foreign.forecloudSlug, path: "/status" },
  ]);
});

test("foreign course overlay reads, creates, updates and deletes all look missing", async () => {
  const scope = params({ id: foreign.id });
  const overlayScope = params({ id: foreign.id, overlayId: overlay.id });
  assert.equal((await overlays.GET(request(), scope)).status, 404);
  assert.equal((await overlays.POST(write("POST"), scope)).status, 404);
  assert.equal((await overlayRoute.PATCH(write("PATCH"), overlayScope)).status, 404);
  assert.equal((await overlayRoute.DELETE(request(), overlayScope)).status, 404);
  assert.deepEqual(mutations, []);
  assert.deepEqual(refreshes, []);
});

test("own-stream overlay mutations cannot reach an overlay on another stream", async () => {
  const wrongId = params({ id: own.id, overlayId: otherOverlay.id });
  assert.equal((await overlayRoute.PATCH(write("PATCH"), wrongId)).status, 404);
  assert.equal((await overlayRoute.DELETE(request(), wrongId)).status, 404);
  assert.deepEqual(mutations.map((call) => call.params), [
    [otherOverlay.id, own.id], [otherOverlay.id, own.id],
  ]);
  assert.deepEqual(refreshes, []);
});

test("own-stream overlay mutations refresh only that stream", async () => {
  const scope = params({ id: own.id, overlayId: overlay.id });
  assert.equal((await overlayRoute.PATCH(write("PATCH"), scope)).status, 200);
  assert.equal((await overlayRoute.DELETE(request(), scope)).status, 200);
  assert.deepEqual(mutations, [
    { operation: "update", params: [overlay.id, own.id] },
    { operation: "delete", params: [overlay.id, own.id] },
  ]);
  assert.deepEqual(refreshes, [own.forecloudSlug, own.forecloudSlug]);
});

test("admin stream writes reject a former admin claim and a deleted user", async () => {
  assert.equal((await adminStreams.POST(write("POST"))).status, 403);
  account = null;
  assert.equal((await adminStreams.POST(write("POST"))).status, 403);
});

test("uptime: own course only, days capped at 31, an old ForeCloud's 404 passes through", async () => {
  const uptime = (id: string, days: string) =>
    forecloud.GET(new Request(`https://portal.example.test/x?days=${days}`), params({ id, resource: "uptime" }));
  assert.equal((await uptime(foreign.id, "7")).status, 404);
  assert.equal((await uptime(own.id, "90")).status, 200);
  forecloudAnswer = new Response("not found", { status: 404 });
  const old = await uptime(own.id, "7");
  assert.equal(old.status, 404);
  assert.match((await old.json()).error, /doesn't report uptime/);
  forecloudAnswer = new Response("boom", { status: 500 });
  assert.equal((await uptime(own.id, "7")).status, 502);
  assert.deepEqual(requests.map((r) => r.path), ["/uptime?days=31", "/uptime?days=7", "/uptime?days=7"]);
});

const schedule = {
  openTime: "08:00", closeTime: "17:00", timezone: "America/New_York",
  mode: "auto", source: "env", updatedAt: null, internal: "not for the browser",
};
const put = (body: unknown) =>
  new Request("https://portal.example.test", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

test("schedule GET: any viewer of the stream, only the agreed fields, foreign streams hidden", async () => {
  forecloudAnswer = Response.json(schedule);
  const res = await forecloud.GET(request(), params({ id: own.id, resource: "schedule" }));
  assert.equal(res.status, 200);
  const { internal, ...expected } = schedule;
  assert.ok(internal);
  assert.deepEqual(await res.json(), expected);
  assert.equal((await forecloud.GET(request(), params({ id: foreign.id, resource: "schedule" }))).status, 404);
  forecloudAnswer = new Response("no route", { status: 404 });
  assert.equal((await forecloud.GET(request(), params({ id: own.id, resource: "schedule" }))).status, 404);
  forecloudAnswer = Response.json({ openTime: "8am" });
  assert.equal((await forecloud.GET(request(), params({ id: own.id, resource: "schedule" }))).status, 502);
});

test("schedule PUT: a course user who isn't a manager can't change hours", async () => {
  const res = await forecloud.PUT(put({ mode: "off" }), params({ id: own.id, resource: "schedule" }));
  assert.equal(res.status, 403);
  session = null;
  assert.equal((await forecloud.PUT(put({ mode: "off" }), params({ id: own.id, resource: "schedule" }))).status, 401);
  assert.deepEqual(requests, []);
});

test("schedule PUT: a manager can't reach another course's camera, or other resources", async () => {
  account = { ...courseViewer, courseManager: true };
  assert.equal((await forecloud.PUT(put({ mode: "off" }), params({ id: foreign.id, resource: "schedule" }))).status, 404);
  assert.equal((await forecloud.PUT(put({ mode: "off" }), params({ id: inactive.id, resource: "schedule" }))).status, 404);
  assert.equal((await forecloud.PUT(put({ mode: "off" }), params({ id: own.id, resource: "status" }))).status, 404);
  assert.deepEqual(requests, []);
});

test("schedule PUT: hours are validated before ForeCloud sees them", async () => {
  account = { ...courseViewer, courseManager: true };
  for (const body of [
    { openTime: "17:00", closeTime: "08:00" },
    { openTime: "08:00", closeTime: "08:00" },
    { openTime: "8:00", closeTime: "17:00" },
    { openTime: "08:00" },
    { openTime: "24:00", closeTime: "25:00" },
    { mode: "always" },
    { mode: "on", extra: 1 },
    {},
    [],
  ]) {
    const res = await forecloud.PUT(put(body), params({ id: own.id, resource: "schedule" }));
    assert.equal(res.status, 400, JSON.stringify(body));
  }
  assert.deepEqual(requests, []);
});

test("schedule PUT: a manager's own camera, and staff anywhere, are forwarded with the control token path", async () => {
  account = { ...courseViewer, courseManager: true };
  forecloudAnswer = Response.json({ ...schedule, mode: "off", source: "override", updatedAt: "2026-12-12T20:00:00Z" });
  const res = await forecloud.PUT(put({ openTime: "07:30", closeTime: "18:00", mode: "off" }), params({ id: own.id, resource: "schedule" }));
  assert.equal(res.status, 200);
  assert.equal((await res.json()).mode, "off");
  account = admin;
  session = { user: { id: admin.id, role: "admin" } };
  forecloudAnswer = Response.json(schedule);
  assert.equal((await forecloud.PUT(put({ mode: "auto" }), params({ id: foreign.id, resource: "schedule" }))).status, 200);
  assert.deepEqual(requests, [
    { slug: own.forecloudSlug, path: "/schedule", method: "PUT", body: JSON.stringify({ openTime: "07:30", closeTime: "18:00", mode: "off" }) },
    { slug: foreign.forecloudSlug, path: "/schedule", method: "PUT", body: JSON.stringify({ mode: "auto" }) },
  ]);
  forecloudAnswer = new Response("no route", { status: 404 });
  assert.equal((await forecloud.PUT(put({ mode: "auto" }), params({ id: own.id, resource: "schedule" }))).status, 404);
});
