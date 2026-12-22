import Link from "next/link";
import { asc, count } from "drizzle-orm";
import { db } from "@/lib/db";
import { courses, streams, users } from "@/lib/db/schema";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CourseFormDialog } from "./course-form-dialog";

export default async function AdminCoursesPage() {
  const [rows, userCounts, streamCounts] = await Promise.all([
    db.select().from(courses).orderBy(asc(courses.name)),
    db.select({ courseId: users.courseId, n: count() }).from(users).groupBy(users.courseId),
    db.select({ courseId: streams.courseId, n: count() }).from(streams).groupBy(streams.courseId),
  ]);
  const byCourse = (counts: { courseId: string | null; n: number }[]) =>
    new Map(counts.map((c) => [c.courseId, Number(c.n)]));
  const nUsers = byCourse(userCounts);
  const nStreams = byCourse(streamCounts);
  const list = rows.map((c) => ({ ...c, users: nUsers.get(c.id) ?? 0, streams: nStreams.get(c.id) ?? 0 }));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Courses</h1>
          <p className="text-muted-foreground">Client courses, their logins and their streams.</p>
        </div>
        <CourseFormDialog trigger={<Button>Add course</Button>} />
      </div>
      {list.length === 0 ? (
        <p className="py-8 text-center text-muted-foreground">No courses yet. Add one to get started.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Course</TableHead>
              <TableHead>Location</TableHead>
              <TableHead className="text-right">Logins</TableHead>
              <TableHead className="text-right">Streams</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="font-medium">
                  <Link href={`/admin/courses/${c.id}`} className="hover:underline">
                    {c.name}
                  </Link>
                </TableCell>
                <TableCell>{c.location ?? "—"}</TableCell>
                <TableCell className="text-right">{c.users}</TableCell>
                <TableCell className="text-right">{c.streams}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
