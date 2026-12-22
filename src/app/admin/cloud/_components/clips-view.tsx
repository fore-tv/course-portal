"use client";

import { Gauge, HardDriveUpload, Hand, Send } from "lucide-react";
import { formatBytes, formatDuration, median } from "@/lib/cloud/format";
import { IN_FLIGHT } from "@/lib/cloud/labels";
import type { ClipView } from "@/lib/cloud/types";
import { ClipGrid } from "./clip-grid";
import { Shimmer } from "./shimmer";
import { Unreachable } from "./unreachable";
import { useCloud } from "./use-cloud";

export function ClipsView({
  timeZone,
  tunnelCommand,
  demo,
}: {
  timeZone: string;
  tunnelCommand: string;
  demo: boolean;
}) {
  const { result, reload } = useCloud<ClipView[]>(
    "/api/admin/cloud/clips",
    // Fast while anything is mid-pipeline, so a new clip visibly lands.
    (r) => (r?.ok && r.data.some((c) => IN_FLIGHT.includes(c.status)) ? 5_000 : 30_000),
    demo,
  );

  if (!result) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Shimmer key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Shimmer key={i} className="aspect-[4/3] rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }
  if (!result.ok) {
    return <Unreachable error={result.error} tunnelCommand={tunnelCommand} demo={demo} onRetry={reload} />;
  }

  const clips = result.data;
  const delivered = clips.filter((c) => c.status === "delivered");
  const finished = clips.filter((c) => !IN_FLIGHT.includes(c.status));
  const turnaround = median(
    delivered.flatMap((c) =>
      c.deliveredAt && c.submittedAt
        ? [(Date.parse(c.deliveredAt) - Date.parse(c.submittedAt)) / 1000]
        : [],
    ),
  );
  const bytes = clips.reduce((sum, c) => sum + (c.clipBytes ?? 0), 0);

  const stats = [
    {
      icon: Gauge,
      label: "Form → inbox",
      value: turnaround != null ? formatDuration(turnaround) : "—",
      note: "median, submission to email",
    },
    {
      icon: Send,
      label: "Delivered",
      value: `${delivered.length}`,
      note: `of ${finished.length} finished request${finished.length === 1 ? "" : "s"}`,
    },
    {
      icon: Hand,
      label: "Human steps",
      value: "0",
      note: "per delivered clip — was a manual scrub & trim",
    },
    {
      icon: HardDriveUpload,
      label: "Video delivered",
      value: formatBytes(bytes),
      note: "H.264, sized for phones",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="rounded-2xl border border-border bg-card p-4 shadow-sm">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Icon className="h-3.5 w-3.5" /> {s.label}
              </p>
              <p className="mt-1 text-3xl font-extrabold tabular-nums tracking-tight">{s.value}</p>
              <p className="text-xs text-muted-foreground">{s.note}</p>
            </div>
          );
        })}
      </div>

      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-bold">Clips</h2>
        <p className="text-xs text-muted-foreground">Newest first · latest {clips.length} requests</p>
      </div>

      <ClipGrid clips={clips} timeZone={timeZone} />
    </div>
  );
}
