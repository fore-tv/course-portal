/**
 * Shapes for the forebox cloud dashboard.
 *
 * `Raw*` types mirror what the foretv-clips ops API actually returns (see
 * foretv-clips/src/server.ts). That service owns its own Postgres; nothing
 * here touches it except through those HTTP routes.
 *
 * `*View` types are what the browser receives: stripped of fields it has no
 * use for (raw HubSpot payloads, email bodies, CRM ids) and masked when demo
 * mode is on. Masking happens on the server so unmasked data never reaches a
 * screen-shared browser.
 */

export const clipStatuses = [
  "pending",
  "processing",
  "ready",
  "delivered",
  "no_footage",
  "failed",
  "needs_review",
] as const;
export type ClipStatus = (typeof clipStatuses)[number];

export type ClipEventType =
  | "received"
  | "window_resolved"
  | "deferred"
  | "no_footage"
  | "clip_ready"
  | "email_sent"
  | "email_failed"
  | "retrying"
  | "failed"
  | "needs_review";

export type WindowSource =
  | "reported_swing_high_confidence"
  | "reported_swing_low_confidence"
  | "submission_time_fallback";

/** A full `clip_requests` row, as `GET /clip-requests` serialises it. */
export interface RawClipRequest {
  id: string;
  courseId: string | null;
  status: ClipStatus;
  golferName: string | null;
  golferEmail: string | null;
  shirtColor: string | null;
  submittedAt: string;
  reportedSwingAt: string | null;
  windowSource: WindowSource | null;
  windowStart: string | null;
  windowEnd: string | null;
  clipUrl: string | null;
  clipBytes: number | null;
  deliveredAt: string | null;
  attempts: number;
  lastError: string | null;
  emailError: string | null;
  rawPayload: unknown;
  createdAt: string;
  updatedAt: string;
  // Proposed additions to foretv-clips. Optional so
  // the dashboard works against today's API and improves once they land.
  courseSlug?: string | null;
  thumbnailUrl?: string | null;
  clipDurationSeconds?: number | null;
}

/** `GET /clip-requests/:id/events` — a subset of the row plus its history. */
export interface RawRequestEvents {
  request: {
    id: string;
    status: ClipStatus;
    golferEmail: string | null;
    clipUrl: string | null;
    deliveredAt: string | null;
    emailError: string | null;
    lastError: string | null;
  };
  events: {
    at: string;
    type: ClipEventType;
    summary: string;
    detail: Record<string, unknown> | null;
  }[];
}

/** `GET /courses/:slug/footage` */
export interface RawFootage {
  slug: string;
  ranges: { start: string; durationSeconds: number; end: string }[];
}

export interface ClipView {
  id: string;
  status: ClipStatus;
  /** Display name — an alias like "Golfer A" in demo mode. */
  golfer: string;
  /** Masked in demo mode. */
  email: string | null;
  /** Created through the ops route ("Clip this", curl) rather than the form. */
  manual: boolean;
  /** Null only when the row came from the events route alone. */
  submittedAt: string | null;
  swingAt: string | null;
  windowStart: string | null;
  windowEnd: string | null;
  windowSource: WindowSource | null;
  /** Only set for a URL a browser can actually play. */
  clipUrl: string | null;
  /** The worker cut it but had no storage configured — file:// on the box. */
  clipOnServerDisk: boolean;
  clipBytes: number | null;
  /** From the pipeline when it records it; otherwise read from the file. */
  durationSeconds: number | null;
  thumbnailUrl: string | null;
  courseSlug: string | null;
  deliveredAt: string | null;
  attempts: number;
  issue: string | null;
  updatedAt: string | null;
}

export interface EventView {
  at: string;
  type: ClipEventType;
  summary: string;
  /** Curated, display-ready facts. Never contains PII. */
  facts: { label: string; value: string }[];
  /** The untouched detail blob — omitted entirely in demo mode. */
  raw: Record<string, unknown> | null;
}

export interface CourseConfig {
  slug: string;
  label: string;
}

export type HlsProbe = "live" | "no_stream" | "unreachable";

export interface CourseLive {
  slug: string;
  label: string;
  /** Derived from the HLS probe and how recently footage was recorded. */
  state: "live" | "recording" | "offline";
  hls: HlsProbe;
  ranges: { start: string; end: string }[];
  lastFootageAt: string | null;
  footageError: string | null;
}

export interface ClipMarker {
  id: string;
  at: string;
  status: ClipStatus;
  /** Null until the API reports it; then markers are drawn per camera. */
  courseSlug: string | null;
}

export type CloudFailure = {
  kind: "unconfigured" | "unreachable" | "unauthorized" | "not_found" | "error";
  message: string;
};

export type CloudResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: CloudFailure };
