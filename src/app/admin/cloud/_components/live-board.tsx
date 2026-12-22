"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CircleDot,
  Clapperboard,
  HardDrive,
  History,
  MousePointerClick,
  TriangleAlert,
  WifiOff,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDuration, formatRelative, formatTime, zoneOffsetMs } from "@/lib/cloud/format";
import { previewWindow } from "@/lib/cloud/window";
import type { ClipMarker, CourseLive } from "@/lib/cloud/types";
import { HlsPlayer } from "./hls-player";
import { CoverageTimeline } from "./coverage-timeline";
import { ClipThisPanel } from "./clip-this";
import { LiveDot } from "./status-badge";
import { Unreachable } from "./unreachable";
import { useCloud } from "./use-cloud";
import { Shimmer } from "./shimmer";

type LiveData = { courses: CourseLive[]; markers: ClipMarker[]; checkedAt: string };

const POLL_MS = 15_000;
const SPANS = [
  { label: "1h", ms: 3600_000 },
  { label: "6h", ms: 6 * 3600_000 },
  { label: "24h", ms: 24 * 3600_000 },
];

export function LiveBoard({
  timeZone,
  tunnelCommand,
  demo,
  notifyAddress,
}: {
  timeZone: string;
  tunnelCommand: string;
  demo: boolean;
  notifyAddress: string | null;
}) {
  const { result, reload } = useCloud<LiveData>("/api/admin/cloud/live", () => POLL_MS);

  if (!result) return <LiveSkeleton />;
  if (!result.ok) {
    return (
      <Unreachable error={result.error} tunnelCommand={tunnelCommand} demo={demo} onRetry={reload} />
    );
  }

  return (
    <div className="space-y-6">
      {result.data.courses.map((course) => (
        <CourseCard
          key={course.slug}
          course={course}
          markers={result.data.markers}
          checkedAt={Date.parse(result.data.checkedAt)}
          timeZone={timeZone}
          notifyAddress={notifyAddress}
        />
      ))}
    </div>
  );
}

function LiveSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div className="grid lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex aspect-video items-center justify-center bg-zinc-950">
          <p className="animate-pulse text-sm text-white/50">Connecting to forebox cloud…</p>
        </div>
        <div className="space-y-3 p-5">
          <Shimmer className="h-4 w-24" />
          <Shimmer className="h-8 w-32" />
          <Shimmer className="h-10 w-full" />
          <div className="grid grid-cols-2 gap-3">
            {[0, 1, 2, 3].map((i) => (
              <Shimmer key={i} className="h-16" />
            ))}
          </div>
        </div>
      </div>
      <div className="border-t border-border p-5">
        <Shimmer className="h-11 w-full" />
      </div>
    </div>
  );
}

/** Starts from the server's clock so the first client render matches SSR. */
function useNow(everyMs: number, initial: number) {
  const [now, setNow] = useState(initial);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

function Clock({ timeZone, initial }: { timeZone: string; initial: number }) {
  const now = useNow(1000, initial);
  return (
    <span suppressHydrationWarning className="tabular-nums">
      {formatTime(now, timeZone, { seconds: true, zone: true })}
    </span>
  );
}

/** Seconds recorded since local midnight at the course. */
function recordedToday(ranges: { start: string; end: string }[], timeZone: string, now: number) {
  const offset = zoneOffsetMs(now, timeZone);
  const midnight = Math.floor((now + offset) / 86400_000) * 86400_000 - offset;
  let ms = 0;
  for (const r of ranges) {
    const s = Math.max(Date.parse(r.start), midnight);
    const e = Math.min(Date.parse(r.end), now);
    if (e > s) ms += e - s;
  }
  return ms / 1000;
}

function CourseCard({
  course,
  markers,
  checkedAt,
  timeZone,
  notifyAddress,
}: {
  course: CourseLive;
  markers: ClipMarker[];
  checkedAt: number;
  timeZone: string;
  notifyAddress: string | null;
}) {
  const now = useNow(5000, checkedAt);
  const mine = markers.filter((m) => !m.courseSlug || m.courseSlug === course.slug);
  const [spanMs, setSpanMs] = useState(SPANS[1].ms);
  const [selected, setSelected] = useState<number | null>(null);

  const live = course.state === "live";
  const recordingNow =
    course.lastFootageAt != null && now - Date.parse(course.lastFootageAt) < 120_000;
  const clipsToday = mine.filter(
    (m) =>
      new Intl.DateTimeFormat("en-CA", { timeZone }).format(Date.parse(m.at)) ===
      new Intl.DateTimeFormat("en-CA", { timeZone }).format(now),
  ).length;
  const selection = selected != null ? previewWindow(selected, now) : null;

  const status = {
    live: {
      label: "Live",
      tone: "text-emerald-600 dark:text-emerald-400",
      body: recordingNow
        ? "The camera is pushing to forebox cloud and every second is going into the DVR."
        : "The feed is live, but the DVR hasn't indexed new footage in the last two minutes.",
    },
    recording: {
      label: "Recording",
      tone: "text-emerald-600 dark:text-emerald-400",
      body:
        course.hls === "unreachable"
          ? "Footage is landing in the DVR. Live preview needs port 8888 in the tunnel."
          : "Footage is landing in the DVR. The live preview is warming up.",
    },
    offline: {
      label: "Offline",
      tone: "text-muted-foreground",
      body: course.lastFootageAt
        ? `Last footage ${formatRelative(course.lastFootageAt, now)}. The course camera streams during playing hours.`
        : "No footage in the last 24 hours. The course camera streams during playing hours.",
    },
  }[course.state];

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_320px]">
        <HlsPlayer
          src={`/api/admin/cloud/hls/${course.slug}/index.m3u8`}
          enabled={course.hls === "live"}
          className="rounded-none lg:rounded-l-none"
        >
          <div className="flex items-start justify-between p-4">
            <div className="flex items-center gap-2">
              {live ? (
                <span className="flex items-center gap-1.5 rounded-md bg-red-600 px-2 py-0.5 text-xs font-bold tracking-wider text-white shadow">
                  <LiveDot className="[&>span]:bg-white" /> LIVE
                </span>
              ) : (
                <span className="flex items-center gap-1.5 rounded-md bg-zinc-700/80 px-2 py-0.5 text-xs font-bold tracking-wider text-white">
                  <WifiOff className="h-3 w-3" /> {course.state === "recording" ? "REC" : "OFFLINE"}
                </span>
              )}
              <span className="rounded-md bg-black/45 px-2 py-0.5 text-xs font-semibold text-white backdrop-blur">
                {course.label}
              </span>
            </div>
            <span className="rounded-md bg-black/45 px-2 py-0.5 text-xs font-medium text-white/90 backdrop-blur">
              <Clock timeZone={timeZone} initial={checkedAt} />
            </span>
          </div>
        </HlsPlayer>

        <aside className="flex flex-col gap-5 border-t border-border p-5 lg:border-l lg:border-t-0">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Camera status
            </p>
            <p className={cn("mt-1 flex items-center gap-2 text-2xl font-bold", status.tone)}>
              {course.state !== "offline" ? (
                <LiveDot className={live ? "" : "[&>span]:bg-emerald-500"} />
              ) : (
                <CircleDot className="h-5 w-5" />
              )}
              {status.label}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">{status.body}</p>
          </div>

          <dl className="grid grid-cols-2 gap-3">
            <Stat icon={History} label="Recorded today" value={formatDuration(recordedToday(course.ranges, timeZone, now))} />
            <Stat
              icon={HardDrive}
              label="Last footage"
              value={course.lastFootageAt ? (recordingNow ? "Now" : formatRelative(course.lastFootageAt, now)) : "—"}
            />
            <Stat icon={Clapperboard} label="Clips today" value={String(clipsToday)} />
            <Stat icon={History} label="DVR window" value="24 hours" />
          </dl>

          {course.footageError && (
            <p className="flex items-start gap-2 rounded-lg bg-orange-500/10 p-2.5 text-xs text-orange-700 dark:text-orange-300">
              <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              DVR index unavailable: {course.footageError}
            </p>
          )}
        </aside>
      </div>

      <div className="space-y-4 border-t border-border p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold">DVR coverage</h2>
            <p className="text-xs text-muted-foreground">
              <span className="mr-3 inline-flex items-center gap-1">
                <span className="h-2 w-3 rounded-sm bg-emerald-500" /> recorded
              </span>
              <span className="mr-3 inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-card" /> clip request
              </span>
              {course.ranges.length > 0 && (
                <span className="inline-flex items-center gap-1">
                  <MousePointerClick className="h-3 w-3" /> click footage to clip it
                </span>
              )}
            </p>
          </div>
          <div className="flex gap-1 rounded-lg bg-muted p-1">
            {SPANS.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => setSpanMs(s.ms)}
                className={cn(
                  "rounded-md px-3 py-1 text-xs font-semibold transition-colors",
                  spanMs === s.ms ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {course.ranges.length === 0 && !course.footageError ? (
          <div className="flex items-center gap-3 rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
            <History className="h-5 w-5" />
            The DVR is empty — nothing has been recorded for {course.label} in the last 24 hours.
          </div>
        ) : (
          <CoverageTimeline
            ranges={course.ranges}
            markers={mine}
            start={now - spanMs}
            end={now}
            timeZone={timeZone}
            selected={selected}
            selection={selection}
            onSelect={(t) => setSelected(Math.min(t, now))}
          />
        )}

        {selected != null && (
          <ClipThisPanel
            courseSlug={course.slug}
            courseLabel={course.label}
            at={selected}
            onChange={setSelected}
            onClose={() => setSelected(null)}
            ranges={course.ranges}
            lastFootageAt={course.lastFootageAt}
            recordingNow={recordingNow}
            timeZone={timeZone}
            notifyAddress={notifyAddress}
            now={now}
          />
        )}

        <p className="text-xs text-muted-foreground">
          Every request lands on this timeline.{" "}
          <Link href="/admin/cloud/clips" className="font-medium text-primary hover:underline">
            See all clips →
          </Link>
        </p>
      </div>
    </section>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof History;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-lg bg-muted/50 p-3">
      <dt className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        <Icon className="h-3 w-3" /> {label}
      </dt>
      <dd className="mt-0.5 text-lg font-bold tabular-nums">{value}</dd>
    </div>
  );
}
