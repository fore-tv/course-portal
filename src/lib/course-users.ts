import "server-only";
import { and, eq, type SQL } from "drizzle-orm";
import { users } from "@/lib/db/schema";
import type { Viewer } from "@/lib/access";

/**
 * Which logins this viewer may resend an invite to or remove: any user for an
 * admin; for a course manager, only course-role users of their own course.
 * Returns the WHERE clause to scope the query by, or null if they may manage
 * no logins at all. Scoping the query itself (not checking afterwards) means
 * a login on another course simply isn't found: 404, nothing changed.
 */
export function manageableUser(viewer: Viewer, userId: string): SQL | null {
  if (viewer.role === "admin") return eq(users.id, userId);
  if (viewer.role !== "course" || !viewer.courseManager || !viewer.courseId) return null;
  return and(eq(users.id, userId), eq(users.courseId, viewer.courseId), eq(users.role, "course"))!;
}
