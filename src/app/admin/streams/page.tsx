import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { courses, streams } from "@/lib/db/schema";
import { StreamsTable } from "./streams-table";
import { StreamFormDialog } from "./stream-form-dialog";
import { Button } from "@/components/ui/button";

export default async function AdminStreamsPage() {
  const [list, courseList] = await Promise.all([
    db
      .select({
        id: streams.id,
        name: streams.name,
        description: streams.description,
        courseId: streams.courseId,
        courseName: courses.name,
        playerUrl: streams.playerUrl,
        forecloudSlug: streams.forecloudSlug,
        dacastContentId: streams.dacastContentId,
        isActive: streams.isActive,
      })
      .from(streams)
      .leftJoin(courses, eq(courses.id, streams.courseId))
      .orderBy(asc(courses.name), asc(streams.name)),
    db.select({ id: courses.id, name: courses.name }).from(courses).orderBy(asc(courses.name)),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Streams</h1>
          <p className="text-muted-foreground">Each camera feed, the course it belongs to and where viewers watch it.</p>
        </div>
        <StreamFormDialog courses={courseList} trigger={<Button>Add stream</Button>} />
      </div>
      <StreamsTable streams={list} courses={courseList} />
    </div>
  );
}
