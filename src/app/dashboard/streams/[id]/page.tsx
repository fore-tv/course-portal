import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BarChart3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { courses, streamOverlays } from "@/lib/db/schema";
import { canManageCourse, getStreamFor, getViewer } from "@/lib/access";
import { forecloudConfigured } from "@/lib/forecloud";
import { StreamPlayer } from "@/components/streams/stream-player";
import { StreamStatus } from "@/components/streams/stream-status";
import { OverlaysEditor } from "@/components/streams/overlays-editor";
import { ScheduleControls } from "@/components/streams/schedule-controls";

/**
 * A course's stream: watch it, see whether it's on air, and manage the
 * graphics drawn on it. Admins can open any course's stream page too.
 */
export default async function StreamPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  const { id } = await params;
  const stream = await getStreamFor(viewer, id);
  if (!stream) notFound();

  const [course] = stream.courseId
    ? await db.select({ name: courses.name }).from(courses).where(eq(courses.id, stream.courseId))
    : [];
  const overlays = await db
    .select()
    .from(streamOverlays)
    .where(eq(streamOverlays.streamId, stream.id))
    .orderBy(asc(streamOverlays.sortOrder), asc(streamOverlays.createdAt));
  const connected = Boolean(stream.forecloudSlug) && forecloudConfigured();

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">{course?.name ?? "Unassigned"}</p>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight">{stream.name}</h1>
          <Button variant="outline" size="sm" asChild>
            <Link href={`/dashboard/streams/${stream.id}/analytics`}>
              <BarChart3 className="mr-2 h-4 w-4" />
              Analytics
            </Link>
          </Button>
        </div>
        <StreamStatus streamId={stream.id} connected={connected} />
      </div>

      <section className="space-y-2">
        <h2 className="font-semibold">Watch</h2>
        <StreamPlayer url={stream.playerUrl} title={stream.name} />
      </section>

      {connected && (
        <section className="space-y-3">
          <div>
            <h2 className="font-semibold">Hours</h2>
            <p className="text-sm text-muted-foreground">
              When the stream is on air, in the course’s time zone.
            </p>
          </div>
          <ScheduleControls streamId={stream.id} canEdit={canManageCourse(viewer, stream.courseId)} />
        </section>
      )}

      <section className="space-y-3">
        <div>
          <h2 className="font-semibold">Graphics</h2>
          <p className="text-sm text-muted-foreground">
            Logos and sponsor graphics drawn on your stream. Upload one, place it, then turn on “On air”.
          </p>
        </div>
        <OverlaysEditor
          streamId={stream.id}
          connected={connected}
          initial={overlays.map((o) => ({
            id: o.id,
            name: o.name,
            imageUrl: o.imageUrl,
            position: o.position,
            widthPct: o.widthPct,
            opacity: o.opacity,
            enabled: o.enabled,
            sortOrder: o.sortOrder,
            linkUrl: o.linkUrl,
          }))}
        />
      </section>
    </div>
  );
}
