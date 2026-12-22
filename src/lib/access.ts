import "server-only";
import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { courses, streams, users, type Stream, type UserRole } from "@/lib/db/schema";

/**
 * Who may see what. Every page and API route that touches a course's data goes
 * through here, so the rule lives in one place:
 *
 *   - admins see every course and stream;
 *   - a course user sees only streams whose courseId is their own;
 *   - a course manager (a course user with courseManager) can also manage
 *     their own course's logins and its streams' hours, and nothing else.
 *
 * The role and course are read from the database on every call, not from the
 * session token, so removing a user or moving them to another course takes
 * effect on their next request instead of when their 30-day token expires.
 */

export type Viewer = {
  id: string;
  name: string | null;
  email: string | null;
  role: UserRole;
  courseId: string | null;
  courseManager: boolean;
};

export async function getViewer(): Promise<Viewer | null> {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  const [row] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      courseId: users.courseId,
      courseManager: users.courseManager,
    })
    .from(users)
    .where(eq(users.id, id));
  return row ?? null;
}

export async function getAdmin(): Promise<Viewer | null> {
  const viewer = await getViewer();
  return viewer?.role === "admin" ? viewer : null;
}

/** Admins, or a manager of this very course. */
export function canManageCourse(viewer: Viewer, courseId: string | null): boolean {
  if (viewer.role === "admin") return true;
  return Boolean(viewer.role === "course" && viewer.courseManager && viewer.courseId && courseId === viewer.courseId);
}

export function canSeeStream(viewer: Viewer, stream: Pick<Stream, "courseId">): boolean {
  if (viewer.role === "admin") return true;
  return Boolean(viewer.courseId && stream.courseId === viewer.courseId);
}

/**
 * The stream, if this viewer may see it. Null both when it doesn't exist and
 * when it belongs to another course, so a course user can't probe for ids.
 */
export async function getStreamFor(viewer: Viewer, streamId: string): Promise<Stream | null> {
  const [stream] = await db.select().from(streams).where(eq(streams.id, streamId));
  if (!stream || !canSeeStream(viewer, stream)) return null;
  // Inactive streams stay visible to admins only.
  if (!stream.isActive && viewer.role !== "admin") return null;
  return stream;
}

export async function getViewerCourse(viewer: Viewer) {
  if (!viewer.courseId) return null;
  const [course] = await db.select().from(courses).where(eq(courses.id, viewer.courseId));
  return course ?? null;
}
