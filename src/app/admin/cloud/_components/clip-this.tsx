"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, Clock3, Scissors, TriangleAlert, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDuration, formatTime } from "@/lib/cloud/format";
import { isCovered, previewWindow } from "@/lib/cloud/window";
import { cn } from "@/lib/utils";

const NUDGES = [
  { label: "−1m", ms: -60_000 },
  { label: "−10s", ms: -10_000 },
  { label: "+10s", ms: 10_000 },
  { label: "+1m", ms: 60_000 },
];

export function ClipThisPanel({
  courseSlug,
  courseLabel,
  at,
  onChange,
  onClose,
  ranges,
  lastFootageAt,
  recordingNow,
  timeZone,
  notifyAddress,
  now,
}: {
  courseSlug: string;
  courseLabel: string;
  at: number;
  onChange: (at: number) => void;
  onClose: () => void;
  ranges: { start: string; end: string }[];
  lastFootageAt: string | null;
  recordingNow: boolean;
  timeZone: string;
  /** Display form (already masked in demo mode). Null = clip-only. */
  notifyAddress: string | null;
  now: number;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [notify, setNotify] = useState(false);
  const [pending, startTransition] = useTransition();

  const w = previewWindow(at, now);
  const lastEnd = lastFootageAt ? Date.parse(lastFootageAt) : 0;
  // Footage that hasn't been recorded *yet* is fine — the pipeline defers until
  // it lands. What would fail is a gap inside what's already recorded.
  const recordedPart = isCovered(ranges, w.start, Math.min(w.end, lastEnd));
  const tail = w.end > lastEnd;
  const ok = recordedPart && (!tail || recordingNow);
  const future = at > now;

  function submit() {
    startTransition(async () => {
      const res = await fetch("/api/admin/cloud/clip-this", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ courseSlug, swingAt: new Date(at).toISOString(), notify }),
      }).catch(() => null);
      const data = (await res?.json().catch(() => null)) as
        | { id?: string; error?: string }
        | null;
      if (!res?.ok || !data?.id) {
        toast.error(data?.error ?? "Couldn't reach forebox cloud.");
        return;
      }
      toast.success("Clip requested — watch it move through the pipeline.");
      setConfirming(false);
      router.push(`/admin/cloud/clips/${data.id}`);
    });
  }

  return (
    <div className="rounded-xl border border-amber-500/40 bg-amber-50/60 p-4 dark:bg-amber-500/5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
            Clip this moment
          </p>
          <p className="mt-0.5 text-2xl font-bold tabular-nums tracking-tight">
            {formatTime(at, timeZone, { seconds: true })}
          </p>
          <div className="mt-2 flex gap-1">
            {NUDGES.map((n) => (
              <button
                key={n.label}
                type="button"
                onClick={() => onChange(Math.min(now, at + n.ms))}
                className="rounded-md border border-border bg-card px-2 py-0.5 text-xs font-medium tabular-nums hover:bg-muted"
              >
                {n.label}
              </button>
            ))}
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Footage cut</dt>
          <dd className="font-medium tabular-nums">
            {formatTime(w.start, timeZone, { seconds: true })} –{" "}
            {formatTime(w.end, timeZone, { seconds: true })}
          </dd>
          <dt className="text-muted-foreground">Length</dt>
          <dd className="font-medium">
            {formatDuration(w.durationS)}
            {w.lowConfidence && (
              <span className="ml-1 text-xs text-muted-foreground">(±5 min — over 30 min ago)</span>
            )}
          </dd>
          <dt className="text-muted-foreground">Expect it in</dt>
          <dd className="font-medium">~{formatDuration(w.etaS)}</dd>
        </dl>

        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-1 text-muted-foreground hover:bg-muted"
          aria-label="Clear selection"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-amber-500/20 pt-3">
        <p
          className={cn(
            "flex items-center gap-1.5 text-sm",
            ok ? "text-emerald-700 dark:text-emerald-400" : "text-orange-700 dark:text-orange-400",
          )}
        >
          {future ? (
            <>
              <TriangleAlert className="h-4 w-4" /> That moment hasn&apos;t happened yet.
            </>
          ) : ok ? (
            tail ? (
              <>
                <Clock3 className="h-4 w-4" /> Recording — the pipeline waits {formatDuration(w.waitS)} for the
                tail to land
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" /> Fully recorded on the DVR
              </>
            )
          ) : (
            <>
              <TriangleAlert className="h-4 w-4" /> Not continuously recorded — this would end as “no footage”
            </>
          )}
        </p>
        <Button onClick={() => setConfirming(true)} disabled={!ok || future}>
          <Scissors /> Clip this
        </Button>
      </div>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cut a real clip from {courseLabel}?</DialogTitle>
            <DialogDescription>
              This creates a request on the production pipeline. forebox cloud
              will pull {formatDuration(w.durationS)} of footage around{" "}
              {formatTime(at, timeZone, { seconds: true })}, transcode it and
              upload it — the same path a golfer&apos;s form takes. HubSpot is
              not touched.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="radio"
                checked={!notify}
                onChange={() => setNotify(false)}
                className="accent-[var(--primary)]"
              />
              Clip only — don&apos;t email anyone
            </label>
            <label
              className={cn("flex items-center gap-2", !notifyAddress && "opacity-50")}
            >
              <input
                type="radio"
                checked={notify}
                disabled={!notifyAddress}
                onChange={() => setNotify(true)}
                className="accent-[var(--primary)]"
              />
              {notifyAddress ? `Email it to ${notifyAddress}` : "Email it (CLOUD_CLIP_THIS_EMAIL not set)"}
            </label>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)} disabled={pending}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={pending}>
              <Scissors /> {pending ? "Requesting…" : "Cut the clip"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
