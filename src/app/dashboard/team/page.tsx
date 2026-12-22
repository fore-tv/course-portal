import { notFound, redirect } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { canManageCourse, getViewer, getViewerCourse } from "@/lib/access";
import { CourseUsers } from "@/components/courses/course-users";

/** A course manager's own course logins: invite staff, resend invites, remove them. */
export default async function TeamPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  // Admins manage logins from Admin → Courses.
  if (viewer.role === "admin") redirect("/admin/courses");
  const course = await getViewerCourse(viewer);
  if (!course || !canManageCourse(viewer, course.id)) notFound();

  const list = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      emailVerified: users.emailVerified,
      courseManager: users.courseManager,
      lastLoginAt: users.lastLoginAt,
    })
    .from(users)
    .where(and(eq(users.courseId, course.id), eq(users.role, "course")))
    .orderBy(asc(users.name));

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <p className="text-sm text-muted-foreground">{course.name}</p>
        <h1 className="text-2xl font-bold tracking-tight">Team</h1>
        <p className="text-muted-foreground">
          Invite your staff to watch the stream and manage its graphics. Ask ForeTV to make someone a manager.
        </p>
      </div>
      <CourseUsers
        courseId={course.id}
        viewerId={viewer.id}
        timeZone={course.timezone}
        initial={list.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          active: Boolean(u.emailVerified),
          courseManager: u.courseManager,
          lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
        }))}
      />
    </div>
  );
}
