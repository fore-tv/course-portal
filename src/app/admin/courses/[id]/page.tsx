import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { ExternalLink } from "lucide-react";
import { db } from "@/lib/db";
import { courses, streams, users } from "@/lib/db/schema";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CourseFormDialog } from "../course-form-dialog";
import { StreamFormDialog } from "../../streams/stream-form-dialog";
import { CourseUsers } from "@/components/courses/course-users";
import { getAdmin } from "@/lib/access";
import { DeleteCourseButton } from "./delete-course-button";

export default async function AdminCoursePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const admin = await getAdmin();
  const [course] = await db.select().from(courses).where(eq(courses.id, id));
  if (!course) notFound();

  const [courseStreams, courseUsers] = await Promise.all([
    db.select().from(streams).where(eq(streams.courseId, id)).orderBy(asc(streams.name)),
    db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        emailVerified: users.emailVerified,
        courseManager: users.courseManager,
        lastLoginAt: users.lastLoginAt,
      })
      .from(users)
      .where(eq(users.courseId, id))
      .orderBy(asc(users.name)),
  ]);

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <Link href="/admin/courses" className="text-sm text-muted-foreground hover:text-foreground">
          ← Courses
        </Link>
        <div className="mt-1 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{course.name}</h1>
            <p className="text-muted-foreground">
              {[course.location, course.timezone].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div className="flex gap-2">
            <CourseFormDialog course={course} trigger={<Button variant="outline">Edit</Button>} />
            <DeleteCourseButton id={course.id} name={course.name} />
          </div>
        </div>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>Streams</CardTitle>
          <StreamFormDialog
            courses={[{ id: course.id, name: course.name }]}
            defaultCourseId={course.id}
            trigger={<Button size="sm">Add stream</Button>}
          />
        </CardHeader>
        <CardContent className="space-y-2">
          {courseStreams.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No streams yet. Add one here, or assign an existing one on the{" "}
              <Link href="/admin/streams" className="text-primary hover:underline">Streams</Link> page.
            </p>
          ) : (
            courseStreams.map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded-lg border p-3">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{s.name}</span>
                  {s.forecloudSlug && <Badge variant="secondary">ForeCloud: {s.forecloudSlug}</Badge>}
                  {!s.isActive && <Badge variant="outline">Inactive</Badge>}
                </div>
                <Button variant="ghost" size="sm" asChild>
                  <Link href={`/dashboard/streams/${s.id}`}>
                    Course view <ExternalLink className="ml-1 h-3 w-3" />
                  </Link>
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <CourseUsers
        courseId={course.id}
        canSetManager
        viewerId={admin?.id}
        timeZone={course.timezone}
        initial={courseUsers.map((u) => ({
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
