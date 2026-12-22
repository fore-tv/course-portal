"use client";

import { useEffect, useRef, useState } from "react";
import {
  CircleSlash,
  Flag,
  Hand,
  Info,
  Loader2,
  ServerCrash,
  TriangleAlert,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  formatDuration,
  formatElapsed,
  formatTime,
} from "@/lib/cloud/format";
import { eventMeta, IN_FLIGHT, toneDot, windowSourceLabel } from "@/lib/cloud/labels";
import type { ClipView, EventView } from "@/lib/cloud/types";

/** clip_events went live in production on this date; older requests have none. */
const EVENTS_SINCE = "Oct 6, 2026";

export function ClipDetail({
  clip,
  events,
  eventsAvailable,
  timeZone,
}: {
  clip: ClipView;
  events: EventView[];
  eventsAvailable: boolean;
  timeZone: string;
}) {
  const [measured, setMeasured] = useState<number | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  // The server-rendered <video> starts loading before hydration, so
  // loadedmetadata can fire before React is listening. Catch that case.
  useEffect(() => {
    const v = videoRef.current;
    if (v && v.readyState >= 1 && Number.isFinite(v.duration)) setMeasured(v.duration);
  }, [clip.clipUrl]);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-6">
        <div className="overflow-hidden rounded-2xl border border-border bg-zinc-950 shadow-sm">
          {clip.clipUrl ? (
            <video
              ref={videoRef}
              key={clip.clipUrl}
              src={clip.clipUrl}
              controls
              playsInline
              preload="metadata"
              className="aspect-video w-full bg-black"
              onLoadedMetadata={(e) => setMeasured(e.currentTarget.duration)}
            />
          ) : (
            <NoClip clip={clip} />
          )}
        </div>

        <WindowDiagram
          clip={clip}
          measured={measured ?? clip.durationSeconds}
          timeZone={timeZone}
        />
      </div>

      <EventTimeline
        clip={clip}
        events={events}
        eventsAvailable={eventsAvailable}
        timeZone={timeZone}
      />
    </div>
  );
}

function NoClip({ clip }: { clip: ClipView }) {
  const inFlight = IN_FLIGHT.includes(clip.status);
  const { icon: Icon, title, body } = clip.clipOnServerDisk
    ? {
        icon: ServerCrash,
        title: "Cut, but never uploaded",
        body: "The worker had no storage configured, so the file stayed on the server.",
      }
    : inFlight
      ? {
          icon: Loader2,
          title: clip.status === "processing" ? "Cutting the clip…" : "Queued",
          body: "This page updates on its own — the clip appears here the moment it's uploaded.",
        }
      : clip.status === "no_footage"
        ? {
            icon: CircleSlash,
            title: "No footage for this window",
            body: "The DVR had no continuous recording covering it, so nothing was cut — and nothing was sent.",
          }
        : clip.status === "needs_review"
          ? {
              icon: Hand,
              title: "Needs a human",
              body: "The pipeline couldn't tell which footage to cut, so it stopped instead of guessing.",
            }
          : {
              icon: TriangleAlert,
              title: "No clip was produced",
              body: clip.issue ?? "The pipeline gave up on this request.",
            };

  return (
    <div className="flex aspect-video flex-col items-center justify-center gap-2 bg-[radial-gradient(ellipse_at_center,_#1f2a22_0%,_#09090b_75%)] p-8 text-center">
      <Icon className={cn("h-10 w-10 text-white/40", inFlight && "animate-spin")} />
      <p className="text-base font-semibold text-white/90">{title}</p>
      <p className="max-w-sm text-sm text-white/55">{body}</p>
    </div>
  );
}

/**
 * The request's window vs. the clip that came back. The pipeline records the
 * window it asked for; the clip's real length is read from the file itself.
 */
function WindowDiagram({
  clip,
  measured,
  timeZone,
}: {
  clip: ClipView;
  measured: number | null;
  timeZone: string;
}) {
  if (!clip.windowStart || !clip.windowEnd) {
    return (
      <div className="rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground shadow-sm">
        <h2 className="mb-1 text-base font-bold text-foreground">Swing window</h2>
        {IN_FLIGHT.includes(clip.status)
          ? "The pipeline hasn't chosen a footage window yet."
          : "No footage window was resolved for this request."}
      </div>
    );
  }

  const ws = Date.parse(clip.windowStart);
  const we = Date.parse(clip.windowEnd);
  const requested = (we - ws) / 1000;
  const swing = clip.swingAt ? Date.parse(clip.swingAt) : null;
  const submitted = clip.submittedAt ? Date.parse(clip.submittedAt) : null;
  const clipEnd = measured != null ? ws + measured * 1000 : null;

  // Axis: the window with breathing room, stretched to include the
  // submission if it happened shortly after (it usually does).
  const showSubmitted = submitted != null && submitted > ws - 600_000 && submitted < we + 600_000;
  const lo = Math.min(ws, swing ?? ws, showSubmitted ? submitted! : ws);
  const hi = Math.max(we, clipEnd ?? we, showSubmitted ? submitted! : we);
  const pad = (hi - lo) * 0.08;
  const a = lo - pad;
  const b = hi + pad;
  const pct = (t: number) => `${(((t - a) / (b - a)) * 100).toFixed(2)}%`;
  const width = (s: number, e: number) => `${(((e - s) / (b - a)) * 100).toFixed(2)}%`;

  const diff = measured != null ? measured - requested : null;

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-bold">Swing window vs. delivered clip</h2>
        {clip.windowSource && (
          <p className="text-xs text-muted-foreground">{windowSourceLabel[clip.windowSource]}</p>
        )}
      </div>

      <div className="relative pt-9">
        {/* Markers */}
        {swing != null && (
          <Marker left={pct(swing)} tone="amber" icon={<Flag className="h-3 w-3" />}>
            Stated swing {formatTime(swing, timeZone)}
          </Marker>
        )}
        {showSubmitted && (
          <Marker left={pct(submitted!)} tone="sky">
            Form {formatTime(submitted!, timeZone, { seconds: true })}
          </Marker>
        )}

        <div className="space-y-2.5">
          <Row label="Requested" value={formatDuration(requested)}>
            <div
              className="absolute inset-y-0 rounded-md border-2 border-dashed border-amber-500/70 bg-amber-400/15"
              style={{ left: pct(ws), width: width(ws, we) }}
            />
          </Row>
          <Row
            label="Delivered"
            value={measured != null ? `${measured.toFixed(1)}s` : clip.clipUrl ? "measuring…" : "—"}
          >
            {clipEnd != null && (
              <div
                className="absolute inset-y-0 rounded-md bg-gradient-to-r from-emerald-500 to-emerald-600 shadow-sm"
                style={{ left: pct(ws), width: width(ws, clipEnd) }}
              />
            )}
          </Row>
        </div>

        <div className="mt-2 flex justify-between pl-24 text-[11px] tabular-nums text-muted-foreground">
          <span>{formatTime(ws, timeZone, { seconds: true })}</span>
          <span>{formatTime(we, timeZone, { seconds: true })}</span>
        </div>
      </div>

      {diff != null && (
        <p className="mt-4 flex items-start gap-2 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Delivered clip is{" "}
            <strong className="text-foreground">
              {Math.abs(diff) < 0.05 ? "exactly" : `${diff > 0 ? "+" : "−"}${Math.abs(diff).toFixed(1)}s`}
            </strong>{" "}
            {Math.abs(diff) < 0.05 ? "the length requested" : "vs. the request"}, measured from the
            file.{" "}
            {Math.abs(diff) <= 10
              ? "The DVR snaps to the nearest keyframe, so a clip can start a few seconds early — it gains lead-in, never loses the shot."
              : "That's more than keyframe alignment explains — worth checking the recording around this window."}
          </span>
        </p>
      )}
    </div>
  );
}

function Row({
  label,
  value,
  children,
}: {
  label: string;
  value: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="w-21 shrink-0">
        <p className="text-xs font-semibold">{label}</p>
        <p className="text-[11px] tabular-nums text-muted-foreground">{value}</p>
      </div>
      <div className="relative h-7 flex-1 rounded-md bg-muted/60">{children}</div>
    </div>
  );
}

function Marker({
  left,
  tone,
  icon,
  children,
}: {
  left: string;
  tone: "amber" | "sky";
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  // Markers sit in the track area, which starts after the 6rem label column.
  return (
    <div className="pointer-events-none absolute inset-y-0 left-24 right-0">
      <div className="absolute inset-y-0" style={{ left }}>
        <div
          className={cn(
            "absolute top-0 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold",
            tone === "amber"
              ? "bg-amber-500 text-white"
              : "bg-sky-500 text-white",
          )}
        >
          {icon}
          {children}
        </div>
        <div
          className={cn(
            "absolute bottom-0 top-6 w-0.5 -translate-x-1/2",
            tone === "amber" ? "bg-amber-500" : "bg-sky-500",
          )}
        />
      </div>
    </div>
  );
}

type Step = {
  key: string;
  at: string | null;
  label: string;
  tone: string;
  summary?: string;
  facts?: EventView["facts"];
  raw?: Record<string, unknown> | null;
  derived?: boolean;
};

function EventTimeline({
  clip,
  events,
  eventsAvailable,
  timeZone,
}: {
  clip: ClipView;
  events: EventView[];
  eventsAvailable: boolean;
  timeZone: string;
}) {
  const origin = clip.submittedAt ? Date.parse(clip.submittedAt) : null;
  const steps: Step[] = [];

  if (clip.submittedAt) {
    steps.push({
      key: "submitted",
      at: clip.submittedAt,
      label: clip.manual ? "Requested from forebox cloud" : "Golfer submits the form",
      tone: "zinc",
      summary: clip.manual ? undefined : "Watch Your Shot form on HubSpot.",
    });
  }

  if (events.length > 0) {
    for (const [i, e] of events.entries()) {
      steps.push({
        key: `${e.type}-${i}`,
        at: e.at,
        label: eventMeta[e.type]?.label ?? e.type,
        tone: eventMeta[e.type]?.tone ?? "zinc",
        summary: e.summary,
        facts: e.facts,
        raw: e.raw,
      });
    }
  } else {
    // Before clip_events existed: rebuild the milestones the row still holds.
    if (clip.windowStart && clip.windowEnd) {
      steps.push({
        key: "window",
        at: null,
        label: eventMeta.window_resolved.label,
        tone: eventMeta.window_resolved.tone,
        facts: [
          {
            label: "Window",
            value: `${formatTime(clip.windowStart, timeZone, { seconds: true })} – ${formatTime(clip.windowEnd, timeZone, { seconds: true })}`,
          },
        ],
        derived: true,
      });
    }
    if (clip.clipUrl || clip.clipOnServerDisk) {
      steps.push({ key: "clip", at: null, label: eventMeta.clip_ready.label, tone: "green", derived: true });
    }
    if (clip.deliveredAt) {
      steps.push({
        key: "delivered",
        at: clip.deliveredAt,
        label: eventMeta.email_sent.label,
        tone: "green",
        derived: true,
      });
    }
  }

  const inFlight = IN_FLIGHT.includes(clip.status);
  const readyAt = events.findLast((e) => e.type === "clip_ready")?.at;
  const end = clip.deliveredAt
    ? Date.parse(clip.deliveredAt)
    : readyAt
      ? Date.parse(readyAt)
      : null;
  const total = origin != null && end != null ? (end - origin) / 1000 : null;

  return (
    <aside className="space-y-4">
      {total != null && total > 0 && (
        <div className="rounded-2xl bg-[#10291a] p-5 text-white shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
            {clip.deliveredAt ? "Form → golfer's inbox" : "Form → clip ready"}
          </p>
          <p className="mt-1 text-4xl font-extrabold tabular-nums tracking-tight">
            {formatDuration(total)}
          </p>
          <p className="mt-1 text-sm text-white/65">
            Zero humans in the loop — no scrubbing, trimming or emailing by hand.
          </p>
        </div>
      )}

      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <h2 className="mb-4 text-base font-bold">What happened</h2>

        {!eventsAvailable || events.length === 0 ? (
          <p className="mb-4 flex items-start gap-2 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {inFlight
              ? "Waiting for the pipeline's first step…"
              : `Step-by-step logging started ${EVENTS_SINCE}. This request predates it, so only its key milestones are shown.`}
          </p>
        ) : null}

        <ol className="relative">
          {steps.map((s, i) => (
            <li key={s.key} className="relative flex gap-3 pb-5 last:pb-0">
              {(i < steps.length - 1 || inFlight) && (
                <span className="absolute left-[5px] top-4 h-full w-px bg-border" />
              )}
              <span
                className={cn(
                  "relative mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full ring-4 ring-card",
                  toneDot[s.tone],
                )}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold">{s.label}</p>
                  {s.at && origin != null && s.key !== "submitted" && (
                    <span className="shrink-0 font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      {formatElapsed(Date.parse(s.at) - origin)}
                    </span>
                  )}
                </div>
                {s.at && (
                  <p className="text-xs tabular-nums text-muted-foreground">
                    {formatTime(s.at, timeZone, { seconds: true, date: true })}
                  </p>
                )}
                {s.summary && <p className="mt-1 text-sm text-muted-foreground">{s.summary}</p>}
                {s.facts && s.facts.length > 0 && (
                  <dl className="mt-1.5 flex flex-wrap gap-1.5">
                    {s.facts.map((f) => (
                      <div key={f.label} className="rounded-md bg-muted px-2 py-0.5 text-[11px]">
                        <dt className="inline text-muted-foreground">{f.label}: </dt>
                        <dd className="inline font-medium">{f.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {s.raw && (
                  <details className="mt-1.5 text-[11px]">
                    <summary className="cursor-pointer text-muted-foreground">detail</summary>
                    <pre className="mt-1 overflow-x-auto rounded-md bg-muted p-2">
                      {JSON.stringify(s.raw, null, 2)}
                    </pre>
                  </details>
                )}
              </div>
            </li>
          ))}
          {inFlight && (
            <li className="relative flex gap-3">
              <Loader2 className="mt-0.5 h-[11px] w-[11px] shrink-0 animate-spin text-sky-500" />
              <p className="text-sm text-muted-foreground">
                {clip.status === "processing" ? "Cutting and uploading…" : "Queued for the worker…"}
              </p>
            </li>
          )}
        </ol>
      </div>
    </aside>
  );
}
