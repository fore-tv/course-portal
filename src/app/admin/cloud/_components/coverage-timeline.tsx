"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { formatTime, zoneOffsetMs } from "@/lib/cloud/format";
import { statusMeta, toneDot } from "@/lib/cloud/labels";
import type { ClipMarker } from "@/lib/cloud/types";

type Range = { start: string; end: string };

const TICK_STEP: Record<number, number> = {
  [3600_000]: 10 * 60_000,
  [6 * 3600_000]: 3600_000,
  [24 * 3600_000]: 3 * 3600_000,
};

export function CoverageTimeline({
  ranges,
  markers,
  start,
  end,
  timeZone,
  selected,
  selection,
  onSelect,
}: {
  ranges: Range[];
  markers: ClipMarker[];
  start: number;
  end: number;
  timeZone: string;
  selected: number | null;
  /** The clip window the selection would produce, shaded on the bar. */
  selection: { start: number; end: number } | null;
  onSelect?: (at: number) => void;
}) {
  const barRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const span = end - start;
  const pct = (t: number) => `${(((t - start) / span) * 100).toFixed(3)}%`;
  const clampPct = (t: number) => pct(Math.min(end, Math.max(start, t)));

  const visible = useMemo(
    () =>
      ranges
        .map((r) => ({ s: Date.parse(r.start), e: Date.parse(r.end) }))
        .filter((r) => r.e > start && r.s < end),
    [ranges, start, end],
  );

  const ticks = useMemo(() => {
    const step = TICK_STEP[span] ?? 3600_000;
    const offset = zoneOffsetMs(start, timeZone);
    const out: number[] = [];
    for (let local = Math.ceil((start + offset) / step) * step; local - offset <= end; local += step) {
      out.push(local - offset);
    }
    return out;
  }, [start, end, span, timeZone]);

  const timeAt = (clientX: number) => {
    const rect = barRef.current!.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return Math.round(start + f * span);
  };
  const recordedAt = (t: number) => visible.some((r) => r.s <= t && r.e >= t);

  return (
    <div className="select-none">
      {/* Clip markers: every request whose swing falls in view. */}
      <div className="relative mb-1 h-4">
        {markers
          .filter((m) => {
            const t = Date.parse(m.at);
            return t >= start && t <= end;
          })
          .map((m) => (
            <Link
              key={m.id}
              href={`/admin/cloud/clips/${m.id}`}
              title={`${statusMeta[m.status].label} · swing ${formatTime(m.at, timeZone, { seconds: true })}`}
              className="absolute top-0.5 -translate-x-1/2"
              style={{ left: pct(Date.parse(m.at)) }}
            >
              <span
                className={cn(
                  "block h-3 w-3 rounded-full border-2 border-card shadow transition-transform hover:scale-125",
                  toneDot[statusMeta[m.status].tone],
                )}
              />
            </Link>
          ))}
      </div>

      <div
        ref={barRef}
        className={cn(
          "relative h-11 overflow-hidden rounded-lg bg-muted/70 ring-1 ring-inset ring-border",
          onSelect && "cursor-crosshair",
        )}
        onMouseMove={(e) => setHover(timeAt(e.clientX))}
        onMouseLeave={() => setHover(null)}
        onClick={(e) => onSelect?.(timeAt(e.clientX))}
      >
        {/* Gaps read as hatched "nothing recorded"; recorded spans sit on top. */}
        <div
          aria-hidden
          className="absolute inset-0 opacity-40"
          style={{
            backgroundImage:
              "repeating-linear-gradient(135deg, transparent 0 6px, color-mix(in srgb, var(--muted-foreground) 25%, transparent) 6px 7px)",
          }}
        />
        {visible.map((r, i) => (
          <div
            key={i}
            className="absolute inset-y-1.5 rounded-[3px] bg-gradient-to-b from-emerald-400 to-emerald-600 shadow-sm"
            style={{
              left: clampPct(r.s),
              width: `max(2px, calc(${clampPct(r.e)} - ${clampPct(r.s)}))`,
            }}
          />
        ))}

        {selection && (
          <div
            className="absolute inset-y-0 bg-amber-300/35 ring-1 ring-inset ring-amber-500/60"
            style={{
              left: clampPct(selection.start),
              width: `calc(${clampPct(selection.end)} - ${clampPct(selection.start)})`,
            }}
          />
        )}
        {selected != null && (
          <div
            className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-amber-500"
            style={{ left: clampPct(selected) }}
          />
        )}

        {hover != null && (
          <div
            className="pointer-events-none absolute inset-y-0 w-px bg-foreground/50"
            style={{ left: pct(hover) }}
          />
        )}

        <div className="absolute inset-y-0 right-0 w-0.5 bg-red-500" />
      </div>

      {/* Axis */}
      <div className="relative mt-1.5 h-4 text-[11px] font-medium text-muted-foreground">
        {ticks.map((t) => {
          const left = (t - start) / span;
          if (left < 0.03 || left > 0.94) return null;
          return (
            <span key={t} className="absolute -translate-x-1/2 tabular-nums" style={{ left: pct(t) }}>
              {formatTime(t, timeZone)}
            </span>
          );
        })}
        <span className="absolute right-0 font-semibold text-red-500">NOW</span>
      </div>

      {/* Fixed height so hovering doesn't shift the layout below. */}
      <p className="mt-1 h-4 text-xs tabular-nums text-muted-foreground">
        {hover != null && (
          <>
            {formatTime(hover, timeZone, { seconds: true })} ·{" "}
            {recordedAt(hover) ? (
              <span className="text-emerald-600 dark:text-emerald-400">recorded</span>
            ) : (
              <span>no footage</span>
            )}
          </>
        )}
      </p>
    </div>
  );
}
