import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { courses } from "@/lib/db/schema";
import { getStreamFor, getViewer } from "@/lib/access";
import { ANALYTICS_RANGES, lastDays, parseRange } from "@/lib/analytics-days";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { ClicksSection, UptimeSection, ViewersSection } from "@/components/analytics/stream-analytics";

/** One stream's numbers: DaCast plays, graphic clicks, ForeCloud on-air time. */
export default async function StreamAnalyticsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ days?: string | string[] }>;
}) {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  const { id } = await params;
  const stream = await getStreamFor(viewer, id);
  if (!stream) notFound();

  const [course] = stream.courseId
    ? await db.select({ name: courses.name, timezone: courses.timezone }).from(courses).where(eq(courses.id, stream.courseId))
    : [];
  const timeZone = course?.timezone ?? "America/New_York";
  const range = parseRange((await searchParams).days);
  const days = lastDays(range, timeZone);
  const loading = <p className="text-sm text-muted-foreground">Loading…</p>;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="space-y-2">
        <Link href={`/dashboard/streams/${stream.id}`} className="text-sm text-muted-foreground hover:text-foreground">
          ← {stream.name}
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">{course?.name ?? "Unassigned"}</p>
            <h1 className="text-2xl font-bold tracking-tight">Analytics</h1>
          </div>
          <nav aria-label="Date range" className="flex gap-1 rounded-lg border p-1">
            {ANALYTICS_RANGES.map((n) => (
              <Link
                key={n}
                href={`?days=${n}`}
                aria-current={n === range ? "page" : undefined}
                className={cn(
                  "rounded-md px-3 py-1 text-sm",
                  n === range ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
                )}
              >
                {n} days
              </Link>
            ))}
          </nav>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Viewers</CardTitle>
          <CardDescription>From DaCast, the player viewers watch on.</CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense fallback={loading}>
            <ViewersSection stream={stream} days={days} isAdmin={viewer.role === "admin"} />
          </Suspense>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Graphic clicks</CardTitle>
          <CardDescription>Clicks on graphics that have a link. Days in {timeZone}.</CardDescription>
        </CardHeader>
        <CardContent>
          <ClicksSection streamId={stream.id} days={days} timeZone={timeZone} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>On air</CardTitle>
          <CardDescription>From ForeCloud: how much of your open hours the live picture was on air.</CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense fallback={loading}>
            <UptimeSection stream={stream} days={days} />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  );
}
