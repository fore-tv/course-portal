"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CircleSlash,
  FileVideo,
  Hand,
  Loader2,
  ServerCrash,
  TriangleAlert,
  Video,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  formatBytes,
  formatDuration,
  formatRelative,
  formatTime,
} from "@/lib/cloud/format";
import { IN_FLIGHT, PROBLEM } from "@/lib/cloud/labels";
import type { ClipStatus, ClipView } from "@/lib/cloud/types";
import { StatusBadge } from "./status-badge";

const FILTERS: { key: string; label: string; match: (s: ClipStatus) => boolean }[] = [
  { key: "all", label: "All", match: () => true },
  { key: "delivered", label: "Delivered", match: (s) => s === "delivered" || s === "ready" },
  { key: "active", label: "In progress", match: (s) => IN_FLIGHT.includes(s) },
  { key: "issues", label: "Needs attention", match: (s) => PROBLEM.includes(s) },
];

export function ClipGrid({ clips, timeZone }: { clips: ClipView[]; timeZone: string }) {
  const [filter, setFilter] = useState("all");
  const active = FILTERS.find((f) => f.key === filter)!;
  const shown = clips.filter((c) => active.match(c.status));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1">
        {FILTERS.map((f) => {
          const count = clips.filter((c) => f.match(c.status)).length;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors",
                filter === f.key
                  ? "bg-foreground text-background"
                  : "bg-card text-muted-foreground ring-1 ring-inset ring-border hover:text-foreground",
              )}
            >
              {f.label}
              <span className="ml-1.5 tabular-nums opacity-60">{count}</span>
            </button>
          );
        })}
      </div>

      {shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card/60 p-12 text-center text-sm text-muted-foreground">
          {clips.length === 0
            ? "No clip requests yet. They appear here the moment a golfer submits the form."
            : "Nothing in this view."}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((clip) => (
            <ClipCard key={clip.id} clip={clip} timeZone={timeZone} />
          ))}
        </div>
      )}
    </div>
  );
}

function ClipCard({ clip, timeZone }: { clip: ClipView; timeZone: string }) {
  const turnaround =
    clip.deliveredAt && clip.submittedAt
      ? (Date.parse(clip.deliveredAt) - Date.parse(clip.submittedAt)) / 1000
      : null;
  const swing = clip.swingAt ?? clip.windowStart;

  return (
    <Link
      href={`/admin/cloud/clips/${clip.id}`}
      className="group overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="relative aspect-video bg-zinc-950">
        {clip.thumbnailUrl ? (
          <StillThumb src={clip.thumbnailUrl} durationS={clip.durationSeconds} />
        ) : clip.clipUrl ? (
          <Thumb url={clip.clipUrl} />
        ) : (
          <Placeholder clip={clip} />
        )}
        <div className="absolute left-3 top-3 flex gap-1.5">
          <StatusBadge status={clip.status} overlay />
        </div>
        {clip.manual && (
          <span className="absolute right-3 top-3 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-semibold text-white/85 backdrop-blur">
            Manual
          </span>
        )}
      </div>

      <div className="space-y-2 p-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="truncate font-semibold">{clip.golfer}</p>
          {swing && (
            <p className="shrink-0 text-xs tabular-nums text-muted-foreground">
              Swing {formatTime(swing, timeZone, { date: true })}
            </p>
          )}
        </div>
        {clip.email && <p className="truncate text-xs text-muted-foreground">{clip.email}</p>}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border pt-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <FileVideo className="h-3.5 w-3.5" /> {formatBytes(clip.clipBytes)}
          </span>
          {clip.deliveredAt ? (
            <span suppressHydrationWarning>
              Delivered {formatRelative(clip.deliveredAt)}
              {turnaround != null && turnaround > 0 && (
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  {" "}· {formatDuration(turnaround)} after submit
                </span>
              )}
            </span>
          ) : clip.submittedAt ? (
            <span suppressHydrationWarning>Requested {formatRelative(clip.submittedAt)}</span>
          ) : null}
        </div>
      </div>
    </Link>
  );
}

/**
 * The pipeline doesn't make thumbnails (yet), so the clip itself is the
 * thumbnail: metadata-only until it scrolls into view, a frame from 1s in,
 * and a muted preview on hover.
 */
function Thumb({ url }: { url: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [inView, setInView] = useState(false);
  const [duration, setDuration] = useState<number | null>(null);
  const [painted, setPainted] = useState(false);
  const [failed, setFailed] = useState(false);
  const poster = (d: number) => Math.min(1, d / 4);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  if (failed) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-white/50">
        <CircleSlash className="h-7 w-7" />
        <p className="text-xs">Clip link no longer available</p>
      </div>
    );
  }

  return (
    <>
      <video
        ref={ref}
        src={inView ? url : undefined}
        preload="metadata"
        muted
        playsInline
        loop
        className={cn(
          "h-full w-full object-cover transition-opacity duration-300",
          painted ? "opacity-100" : "opacity-0",
        )}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          setDuration(d);
          // An explicit seek makes every browser decode and paint a frame,
          // which preload="metadata" alone doesn't guarantee.
          if (Number.isFinite(d)) e.currentTarget.currentTime = poster(d);
        }}
        onSeeked={() => setPainted(true)}
        onError={() => setFailed(true)}
        onMouseEnter={(e) => e.currentTarget.play().catch(() => {})}
        onMouseLeave={(e) => {
          const v = e.currentTarget;
          v.pause();
          if (Number.isFinite(v.duration)) v.currentTime = poster(v.duration);
        }}
      />
      {duration != null && Number.isFinite(duration) && (
        <span className="absolute bottom-2 right-2 rounded bg-black/70 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white">
          {formatDuration(duration)}
        </span>
      )}
      <Video className="pointer-events-none absolute bottom-2 left-2 h-4 w-4 text-white/60 opacity-0 transition-opacity group-hover:opacity-100" />
    </>
  );
}

/** Once the pipeline makes thumbnails: a cheap still instead of a video. */
function StillThumb({ src, durationS }: { src: string; durationS: number | null }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- R2 URL, not optimisable */}
      <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
      {durationS != null && (
        <span className="absolute bottom-2 right-2 rounded bg-black/70 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white">
          {formatDuration(durationS)}
        </span>
      )}
    </>
  );
}

function Placeholder({ clip }: { clip: ClipView }) {
  const { icon: Icon, text, spin } = clip.clipOnServerDisk
    ? { icon: ServerCrash, text: "Cut, but kept on the server — storage wasn't configured", spin: false }
    : clip.status === "processing"
      ? { icon: Loader2, text: "Cutting the clip…", spin: true }
      : clip.status === "pending"
        ? { icon: Loader2, text: "Queued — waiting for footage to land", spin: true }
        : clip.status === "no_footage"
          ? { icon: CircleSlash, text: "The DVR had no footage for this window", spin: false }
          : clip.status === "needs_review"
            ? { icon: Hand, text: "Couldn't tell which footage to cut", spin: false }
            : { icon: TriangleAlert, text: "No clip was produced", spin: false };

  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[radial-gradient(ellipse_at_center,_#1f2a22_0%,_#09090b_75%)] px-6 text-center">
      <Icon className={cn("h-7 w-7 text-white/40", spin && "animate-spin")} />
      <p className="text-xs text-white/60">{text}</p>
    </div>
  );
}
