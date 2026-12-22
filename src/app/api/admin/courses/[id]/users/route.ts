import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { courses, users } from "@/lib/db/schema";
import { isUniqueViolation } from "@/lib/db/errors";
import { canManageCourse, getViewer } from "@/lib/access";
import { sendInvite } from "@/lib/invites";

/**
 * Adds a login to a course and emails them an invite to set a password.
 * The invite link is also returned, so it can be passed on by hand if the
 * email doesn't arrive.
 *
 * Admins: any course, and may make the new login a course manager. Course
 * managers: their own course only (another course is a 404), never a manager.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  if (!viewer || (viewer.role !== "admin" && !viewer.courseManager))
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;
  if (!canManageCourse(viewer, id)) return NextResponse.json({ error: "Course not found." }, { status: 404 });
  const [course] = await db.select().from(courses).where(eq(courses.id, id));
  if (!course) return NextResponse.json({ error: "Course not found." }, { status: 404 });

  const body = (await req.json().catch(() => null)) as { name?: unknown; email?: unknown; courseManager?: unknown } | null;
  const courseManager = viewer.role === "admin" && body?.courseManager === true;
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 120) : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!name) return NextResponse.json({ error: "Name is required." }, { status: 400 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });

  let user;
  try {
    [user] = await db.insert(users).values({ name, email, role: "course", courseId: course.id, courseManager }).returning();
  } catch (e) {
    if (isUniqueViolation(e))
      return NextResponse.json({ error: "Someone with that email already has an account." }, { status: 409 });
    throw e;
  }

  let invite;
  try {
    invite = await sendInvite(email, course.name);
  } catch (e) {
    // No link means they could never sign in: undo, so adding them again works.
    console.error("Invite link failed:", e);
    await db.delete(users).where(eq(users.id, user.id));
    return NextResponse.json({ error: "Couldn't create the invite link. Nothing was saved." }, { status: 500 });
  }
  return NextResponse.json({
    user: { id: user.id, name: user.name, email: user.email, emailVerified: user.emailVerified, courseManager: user.courseManager },
    invite,
  });
}
