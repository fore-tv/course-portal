"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { formatBytes, formatTime } from "@/lib/cloud/format";
import { IN_FLIGHT } from "@/lib/cloud/labels";
import type { ClipView, EventView } from "@/lib/cloud/types";
import { ClipDetail } from "./clip-detail";
import { Shimmer } from "./shimmer";
import { StatusBadge } from "./status-badge";
import { Unreachable } from "./unreachable";
import { useCloud } from "./use-cloud";

type Detail = { clip: ClipView; events: EventView[]; eventsAvailable: boolean };

export function ClipDetailView({
  id,
  timeZone,
  tunnelCommand,
  demo,
}: {
  id: string;
  timeZone: string;
  tunnelCommand: string;
  demo: boolean;
}) {
  const { result, reload } = useCloud<Detail>(
    `/api/admin/cloud/clips/${encodeURIComponent(id)}`,
    // While the pipeline is working, refresh fast enough to watch it.
    (r) => (r?.ok && IN_FLIGHT.includes(r.data.clip.status) ? 3_000 : 60_000),
    demo,
  );

  const back = (
    <Link
      href="/admin/cloud/clips"
      className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="h-4 w-4" /> All clips
    </Link>
  );

  if (!result) {
    return (
      <div className="space-y-5">
        {back}
        <Shimmer className="h-9 w-64" />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <Shimmer className="aspect-video rounded-2xl" />
          <Shimmer className="h-96 rounded-2xl" />
        </div>
      </div>
    );
  }
  if (!result.ok) {
    return (
      <div className="space-y-5">
        {back}
        <Unreachable error={result.error} tunnelCommand={tunnelCommand} demo={demo} onRetry={reload} />
      </div>
    );
  }

  const { clip, events, eventsAvailable } = result.data;
  const swing = clip.swingAt ?? clip.windowStart;

  return (
    <div className="space-y-5">
      {back}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-extrabold tracking-tight">{clip.golfer}</h2>
            <StatusBadge status={clip.status} />
            {clip.manual && (
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
                Manual request
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {swing
              ? `Swing at ${formatTime(swing, timeZone, { date: true, zone: true })}`
              : "Swing time unknown"}
            {clip.email && <> · {clip.email}</>}
          </p>
        </div>
        <dl className="flex gap-6 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">Size</dt>
            <dd className="font-semibold tabular-nums">{formatBytes(clip.clipBytes)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Attempts</dt>
            <dd className="font-semibold tabular-nums">{clip.attempts || "—"}</dd>
          </div>
          {clip.deliveredAt && (
            <div>
              <dt className="text-xs text-muted-foreground">Delivered</dt>
              <dd className="font-semibold tabular-nums">
                {formatTime(clip.deliveredAt, timeZone, { seconds: true })}
              </dd>
            </div>
          )}
        </dl>
      </div>

      {clip.issue && !IN_FLIGHT.includes(clip.status) && clip.status !== "delivered" && (
        <p className="rounded-xl bg-orange-500/10 px-4 py-3 text-sm text-orange-800 dark:text-orange-300">
          {clip.issue}
        </p>
      )}

      <ClipDetail clip={clip} events={events} eventsAvailable={eventsAvailable} timeZone={timeZone} />
    </div>
  );
}
