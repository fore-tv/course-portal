"use client";

import { useId, useState } from "react";
import { shortDate } from "@/lib/analytics-days";

export type Bar = {
  /** YYYY-MM-DD */
  date: string;
  /** Null: no data for that day (drawn as a gap, not a zero). */
  value: number | null;
  /** Extra tooltip / table text, e.g. "3.2 h live of 9 h open". */
  detail?: string;
};

const H = 140;
const PAD_LEFT = 36;
const PAD_BOTTOM = 22;
const PAD_TOP = 8;

/**
 * One series of daily values as thin bars on a recessive axis. Single hue
 * (the theme's primary), so no legend; hover or focus a bar for its value;
 * "Show table" gives the same numbers as text for screen readers and print.
 */
export function BarChart({
  label,
  bars,
  unit = "count",
  max: fixedMax,
  height = H,
}: {
  /** What the chart shows; also its accessible name. */
  label: string;
  bars: Bar[];
  /** How values read. A string, not a function, so server components can pass it. */
  unit?: "count" | "percent";
  /** Fixed top of the scale (e.g. 100 for percentages). */
  max?: number;
  height?: number;
}) {
  const id = useId();
  const format = unit === "percent" ? (v: number) => `${Math.round(v * 10) / 10}%` : (v: number) => Math.round(v).toLocaleString("en-US");
  const [active, setActive] = useState<number | null>(null);
  const values = bars.map((b) => b.value ?? 0);
  const max = fixedMax ?? niceMax(Math.max(0, ...values));
  const width = 640;
  const plotW = width - PAD_LEFT;
  const plotH = height - PAD_BOTTOM - PAD_TOP;
  const slot = plotW / Math.max(1, bars.length);
  const barW = Math.max(2, Math.min(28, slot - 2));
  const y = (v: number) => PAD_TOP + plotH - (max > 0 ? (v / max) * plotH : 0);
  const labelEvery = Math.ceil(bars.length / 7);
  const total = values.reduce((a, b) => a + b, 0);
  const hovered = active !== null ? bars[active] : null;

  return (
    <figure className="space-y-1">
      <div className="relative">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full overflow-visible"
          role="img"
          aria-labelledby={`${id}-title`}
        >
          <title id={`${id}-title`}>{label}</title>
          {[0, max / 2, max].map((t) => (
            <g key={t}>
              <line x1={PAD_LEFT} x2={width} y1={y(t)} y2={y(t)} className="stroke-border" strokeWidth={1} />
              <text x={PAD_LEFT - 6} y={y(t) + 4} textAnchor="end" className="fill-muted-foreground text-[11px]">
                {format(t)}
              </text>
            </g>
          ))}
          {bars.map((b, i) => {
            const x = PAD_LEFT + i * slot + (slot - barW) / 2;
            const h = b.value === null ? 0 : Math.max(b.value > 0 ? 2 : 0, y(0) - y(b.value));
            const r = Math.min(4, barW / 2, h);
            return (
              <g key={b.date}>
                {/* Hit target: the whole column, bigger than the bar. */}
                <rect
                  x={PAD_LEFT + i * slot}
                  y={PAD_TOP}
                  width={slot}
                  height={plotH}
                  fill="transparent"
                  tabIndex={0}
                  aria-label={`${shortDate(b.date)}: ${b.value === null ? "no data" : format(b.value)}${b.detail ? `, ${b.detail}` : ""}`}
                  onMouseEnter={() => setActive(i)}
                  onMouseLeave={() => setActive(null)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  className="cursor-default outline-none focus-visible:fill-muted/60"
                />
                {h > 0 && (
                  <path
                    d={roundedTop(x, y(0) - h, barW, h, r)}
                    className={active === i ? "fill-primary" : "fill-primary/80"}
                    pointerEvents="none"
                  />
                )}
                {i % labelEvery === 0 && (
                  <text
                    x={PAD_LEFT + i * slot + slot / 2}
                    y={height - 6}
                    textAnchor="middle"
                    className="fill-muted-foreground text-[11px]"
                  >
                    {shortDate(b.date)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        {hovered && active !== null && (
          <div
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-md border bg-popover px-2 py-1 text-xs shadow"
            style={{ left: `${((PAD_LEFT + active * slot + slot / 2) / width) * 100}%` }}
          >
            <span className="font-medium">{shortDate(hovered.date)}</span>{" "}
            {hovered.value === null ? "no data" : format(hovered.value)}
            {hovered.detail && <span className="block text-muted-foreground">{hovered.detail}</span>}
          </div>
        )}
      </div>
      <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer select-none">Show table</summary>
        <table className="mt-2 w-full max-w-md text-left">
          <caption className="sr-only">{label}</caption>
          <thead>
            <tr>
              <th scope="col" className="py-1 font-medium">Day</th>
              <th scope="col" className="py-1 text-right font-medium">Value</th>
            </tr>
          </thead>
          <tbody>
            {bars.map((b) => (
              <tr key={b.date} className="border-t">
                <td className="py-1">{shortDate(b.date)}</td>
                <td className="py-1 text-right tabular-nums">
                  {b.value === null ? "—" : format(b.value)}
                  {b.detail && <span className="ml-2">({b.detail})</span>}
                </td>
              </tr>
            ))}
          </tbody>
          {fixedMax === undefined && (
            <tfoot>
              <tr className="border-t font-medium">
                <td className="py-1">Total</td>
                <td className="py-1 text-right tabular-nums">{format(total)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </details>
    </figure>
  );
}

/** 1, 2, 5 × 10^n at or above v, so the axis reads in round numbers. */
function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

/** A bar anchored to the baseline with rounded data-end corners. */
function roundedTop(x: number, y: number, w: number, h: number, r: number): string {
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}
