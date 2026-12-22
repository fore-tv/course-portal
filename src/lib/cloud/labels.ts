import type { ClipEventType, ClipStatus, WindowSource } from "./types";

/** Copy and colour for each pipeline state. Client-safe. */

export const statusMeta: Record<
  ClipStatus,
  { label: string; tone: "green" | "blue" | "amber" | "red" | "zinc" | "orange" }
> = {
  delivered: { label: "Delivered", tone: "green" },
  ready: { label: "Clip ready", tone: "green" },
  processing: { label: "Cutting", tone: "blue" },
  pending: { label: "Queued", tone: "zinc" },
  no_footage: { label: "No footage", tone: "orange" },
  needs_review: { label: "Needs review", tone: "amber" },
  failed: { label: "Failed", tone: "red" },
};

export const toneClasses: Record<string, string> = {
  green:
    "bg-emerald-500/12 text-emerald-700 ring-emerald-600/25 dark:text-emerald-300 dark:ring-emerald-400/30",
  blue: "bg-sky-500/12 text-sky-700 ring-sky-600/25 dark:text-sky-300 dark:ring-sky-400/30",
  amber:
    "bg-amber-400/15 text-amber-800 ring-amber-600/25 dark:text-amber-300 dark:ring-amber-400/30",
  orange:
    "bg-orange-500/12 text-orange-700 ring-orange-600/25 dark:text-orange-300 dark:ring-orange-400/30",
  red: "bg-red-500/12 text-red-700 ring-red-600/25 dark:text-red-300 dark:ring-red-400/30",
  zinc: "bg-zinc-500/12 text-zinc-700 ring-zinc-600/20 dark:text-zinc-300 dark:ring-zinc-400/25",
};

export const toneDot: Record<string, string> = {
  green: "bg-emerald-500",
  blue: "bg-sky-500",
  amber: "bg-amber-500",
  orange: "bg-orange-500",
  red: "bg-red-500",
  zinc: "bg-zinc-400",
};

/** Name "Clip this" requests are created under, so they can be recognised. */
export const CLIP_THIS_NAME = "Forebox Cloud demo";

export const IN_FLIGHT: ClipStatus[] = ["pending", "processing"];
export const PROBLEM: ClipStatus[] = ["no_footage", "failed", "needs_review"];

export const eventMeta: Record<ClipEventType, { label: string; tone: string }> = {
  received: { label: "Request received", tone: "zinc" },
  window_resolved: { label: "Footage window chosen", tone: "blue" },
  deferred: { label: "Waiting for footage to land", tone: "zinc" },
  no_footage: { label: "No footage for that window", tone: "orange" },
  clip_ready: { label: "Clip cut & uploaded", tone: "green" },
  email_sent: { label: "Emailed to golfer", tone: "green" },
  email_failed: { label: "Email failed", tone: "red" },
  retrying: { label: "Retrying", tone: "amber" },
  failed: { label: "Gave up", tone: "red" },
  needs_review: { label: "Needs a human", tone: "amber" },
};

export const windowSourceLabel: Record<WindowSource, string> = {
  reported_swing_high_confidence:
    "Golfer's stated swing time, consistent with when they submitted",
  reported_swing_low_confidence:
    "Golfer's stated swing time, far from submission — window widened",
  submission_time_fallback:
    "Swing time unreadable — anchored on the submission time",
};
