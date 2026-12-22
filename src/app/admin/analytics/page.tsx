import { Suspense } from "react";
import Link from "next/link";
import { and, asc, count, eq, isNotNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { courses, streamOverlays, streams, users } from "@/lib/db/schema";
import { clickTotalsByStream } from "@/lib/analytics";
import { fetchPublicStats } from "@/lib/dacast-stats";
import { forecloudConfigured, forecloudFetch } from "@/lib/forecloud";
import { describeStreamStatus, parseStreamStatus } from "@/lib/stream-status";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const DAY_MS = 86_400_000;

/** Staff overview: every course's logins and streams, what's on air now, and totals. */
export default async function AdminAnalyticsPage() {
  const since30 = daysAgo(30);
  const [courseList, userList, streamList, [overlayCounts], [linked]] = await Promise.all([
    db.select().from(courses).orderBy(asc(courses.name)),
    db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
        courseId: users.courseId,
        emailVerified: users.emailVerified,
        lastLoginAt: users.lastLoginAt,
        courseManager: users.courseManager,
      })
      .from(users)
      .orderBy(asc(users.name)),
    db.select().from(streams).orderBy(asc(streams.name)),
    db
      .select({
        onAir: count(streamOverlays.id),
      })
      .from(streamOverlays)
      .where(eq(streamOverlays.enabled, true)),
    db
      .select({ n: count(streamOverlays.id) })
      .from(streamOverlays)
      .where(and(eq(streamOverlays.enabled, true), isNotNull(streamOverlays.linkUrl))),
  ]);
  const clicks = await clickTotalsByStream(streamList.map((s) => s.id), since30);
  const totalClicks = [...clicks.values()].reduce((a, b) => a + b, 0);
  const courseUsers = userList.filter((u) => u.role === "course");
  const recent = courseUsers.filter((u) => u.lastLoginAt && u.lastLoginAt >= since30).length;
  const unassigned = streamList.filter((s) => !s.courseId);

  return (
    <div className="max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Analytics</h1>
        <p className="text-muted-foreground">Every course at a glance. Open a stream&apos;s analytics for its daily numbers.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Total label="Courses" value={courseList.length} />
        <Total
          label="Course logins"
          value={courseUsers.length}
          note={`${recent} signed in within 30 days · ${courseUsers.filter((u) => !u.emailVerified).length} invited`}
        />
        <Total
          label="Streams"
          value={streamList.filter((s) => s.isActive).length}
          note={`active of ${streamList.length} · ${streamList.filter((s) => s.forecloudSlug).length} on ForeCloud`}
        />
        <Total label="Graphics on air" value={overlayCounts?.onAir ?? 0} note={`${linked?.n ?? 0} with a link`} />
        <Total label="Graphic clicks" value={totalClicks} note="last 30 days" />
      </div>
      <Suspense fallback={null}>
        <LifetimePlays />
      </Suspense>

      {courseList.map((c) => {
        const cs = streamList.filter((s) => s.courseId === c.id);
        const cu = courseUsers.filter((u) => u.courseId === c.id);
        return (
          <Card key={c.id}>
            <CardHeader>
              <CardTitle>
                <Link href={`/admin/courses/${c.id}`} className="hover:underline">{c.name}</Link>
              </CardTitle>
              <CardDescription>
                {[c.location, c.timezone].filter(Boolean).join(" · ")} · {cu.length} login{cu.length === 1 ? "" : "s"} ·{" "}
                {cs.length} stream{cs.length === 1 ? "" : "s"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <StreamsTable list={cs} clicks={clicks} />
              {cu.length === 0 ? (
                <p className="text-sm text-muted-foreground">No logins.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Login</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Last sign-in</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {cu.map((u) => (
                      <TableRow key={u.id}>
                        <TableCell>
                          <span className="font-medium">{u.name}</span>{" "}
                          <span className="text-muted-foreground">{u.email}</span>
                        </TableCell>
                        <TableCell>
                          <Badge variant={u.emailVerified ? "default" : "secondary"}>{u.emailVerified ? "Active" : "Invited"}</Badge>
                          {u.courseManager && <Badge variant="outline" className="ml-1">Manager</Badge>}
                        </TableCell>
                        <TableCell className="text-sm">{u.lastLoginAt ? when(u.lastLoginAt, c.timezone) : <span className="text-muted-foreground">Not since tracking began</span>}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        );
      })}

      {unassigned.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Unassigned streams</CardTitle>
          </CardHeader>
          <CardContent>
            <StreamsTable list={unassigned} clicks={clicks} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Total({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="text-2xl font-semibold tabular-nums">{value.toLocaleString("en-US")}</p>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </CardContent>
    </Card>
  );
}

function StreamsTable({ list, clicks }: { list: (typeof streams.$inferSelect)[]; clicks: Map<string, number> }) {
  if (list.length === 0) return <p className="text-sm text-muted-foreground">No streams.</p>;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Stream</TableHead>
          <TableHead>ForeCloud now</TableHead>
          <TableHead>DaCast</TableHead>
          <TableHead className="text-right">Clicks (30 d)</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {list.map((s) => (
          <TableRow key={s.id}>
            <TableCell>
              <Link href={`/dashboard/streams/${s.id}/analytics`} className="font-medium hover:underline">{s.name}</Link>
              {!s.isActive && <Badge variant="outline" className="ml-2">Inactive</Badge>}
            </TableCell>
            <TableCell>
              {s.forecloudSlug ? (
                <Suspense fallback={<span className="text-sm text-muted-foreground">Checking…</span>}>
                  <ForecloudMode slug={s.forecloudSlug} />
                </Suspense>
              ) : (
                <span className="text-sm text-muted-foreground">Not on ForeCloud</span>
              )}
            </TableCell>
            <TableCell className="text-sm">
              {s.dacastContentId ? <span className="font-mono text-xs">{s.dacastContentId.slice(0, 8)}…</span> : <span className="text-muted-foreground">Not set</span>}
            </TableCell>
            <TableCell className="text-right tabular-nums">{(clicks.get(s.id) ?? 0).toLocaleString("en-US")}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** The camera's current mode, read from ForeCloud's /status on the server. */
async function ForecloudMode({ slug }: { slug: string }) {
  if (!forecloudConfigured()) return <span className="text-sm text-muted-foreground">ForeCloud not configured</span>;
  const status = await forecloudFetch(slug, "/status")
    .then(async (res) => (res.ok ? parseStreamStatus(await res.json()) : null))
    .catch(() => null);
  if (!status) return <Badge variant="secondary">Unavailable</Badge>;
  const view = describeStreamStatus({ kind: "current", status });
  return (
    <span className="text-sm">
      <Badge variant={view.tone === "live" ? "default" : "secondary"}>{view.label}</Badge>{" "}
      <span className="font-mono text-xs text-muted-foreground">{status.mode}</span>
    </span>
  );
}

async function LifetimePlays() {
  const key = process.env.DACAST_API_KEY;
  if (!key) return <p className="text-sm text-muted-foreground">DaCast isn&apos;t configured here, so plays aren&apos;t shown.</p>;
  const s = await fetchPublicStats(key).catch(() => null);
  if (!s) return <p className="text-sm text-muted-foreground">DaCast didn&apos;t answer, so lifetime plays aren&apos;t shown.</p>;
  return (
    <p className="text-sm text-muted-foreground">
      Lifetime DaCast plays, all channels: <span className="font-semibold text-foreground">{s.plays.toLocaleString("en-US")}</span>
      {s.since && ` since ${s.since}`}.
    </p>
  );
}

function daysAgo(n: number): Date {
  return new Date(Date.now() - n * DAY_MS);
}

function when(d: Date, timeZone: string): string {
  return d.toLocaleString("en-US", { timeZone, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}
