import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { getViewer } from "@/lib/access";
import { manageableUser } from "@/lib/course-users";

type Params = { params: Promise<{ id: string }> };

/**
 * Removes a login. Takes effect on their next request (access is checked
 * against the database). Admins: anyone. Course managers: logins of their
 * own course only; any other id is a 404.
 */
export async function DELETE(_req: Request, { params }: Params) {
  const viewer = await getViewer();
  const { id } = await params;
  const scope = viewer && manageableUser(viewer, id);
  if (!viewer || !scope) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (id === viewer.id) return NextResponse.json({ error: "You can't remove your own account." }, { status: 400 });
  const [user] = await db.delete(users).where(scope).returning();
  if (!user) return NextResponse.json({ error: "User not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}

/** Admins only: make a course login a course manager, or not. */
export async function PATCH(req: Request, { params }: Params) {
  const viewer = await getViewer();
  if (viewer?.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;
  const body = (await req.json().catch(() => null)) as { courseManager?: unknown } | null;
  if (typeof body?.courseManager !== "boolean")
    return NextResponse.json({ error: "courseManager must be true or false." }, { status: 400 });
  const [user] = await db
    .update(users)
    .set({ courseManager: body.courseManager, updatedAt: new Date() })
    .where(and(eq(users.id, id), eq(users.role, "course")))
    .returning();
  if (!user) return NextResponse.json({ error: "Course login not found." }, { status: 404 });
  return NextResponse.json({ user: { id: user.id, courseManager: user.courseManager } });
}
