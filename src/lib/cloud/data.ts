import "server-only";
import {
  getClipRequest,
  getFootage,
  getRequestEvents,
  listClipRequests,
  pingClips,
  probeHls,
} from "./client";
import { cloudConfig, cloudCourses } from "./config";
import { formatBytes, formatTime } from "./format";
import { CLIP_THIS_NAME, windowSourceLabel } from "./labels";
import { aliasFor, golferAliases, maskEmail, scrubText } from "./privacy";
import type {
  ClipMarker,
  ClipView,
  CloudResult,
  CourseLive,
  EventView,
  RawClipRequest,
  RawRequestEvents,
  WindowSource,
} from "./types";

/** A recorded range ending this recently means the camera is still pushing. */
const RECORDING_FRESH_MS = 120_000;

/** A list row, or the events route's subset of one padded out with nulls. */
type ClipInput = Omit<RawClipRequest, "submittedAt" | "updatedAt" | "createdAt"> & {
  submittedAt: string | null;
  updatedAt: string | null;
};

function presentClip(
  row: ClipInput,
  aliases: Map<string, string>,
  demo: boolean,
): ClipView {
  const alias = aliasFor(row, aliases);
  const golfer =
    row.golferName === CLIP_THIS_NAME
      ? "Clipped from forebox cloud"
      : demo
        ? alias
        : (row.golferName?.trim() || row.golferEmail || "Unnamed golfer");
  const email = row.golferEmail
    ? demo
      ? maskEmail(row.golferEmail)
      : row.golferEmail
    : null;

  const rawIssue =
    row.status === "delivered" ? row.emailError : (row.lastError ?? row.emailError);
  const issue = rawIssue
    ? demo
      ? scrubText(rawIssue, { name: row.golferName, alias })
      : rawIssue
    : null;

  return {
    id: row.id,
    status: row.status,
    golfer,
    email,
    manual: (row.rawPayload as { source?: string } | null)?.source === "manual",
    submittedAt: row.submittedAt,
    swingAt: row.reportedSwingAt,
    windowStart: row.windowStart,
    windowEnd: row.windowEnd,
    windowSource: row.windowSource,
    clipUrl: row.clipUrl && /^https?:\/\//.test(row.clipUrl) ? row.clipUrl : null,
    clipOnServerDisk: Boolean(row.clipUrl?.startsWith("file://")),
    clipBytes: row.clipBytes,
    durationSeconds: row.clipDurationSeconds ?? null,
    thumbnailUrl:
      row.thumbnailUrl && /^https?:\/\//.test(row.thumbnailUrl) ? row.thumbnailUrl : null,
    courseSlug: row.courseSlug ?? null,
    deliveredAt: row.deliveredAt,
    attempts: row.attempts,
    issue,
    updatedAt: row.updatedAt,
  };
}

/** For a request older than the list's 50-row window: the events route only. */
function presentPartial(
  req: RawRequestEvents["request"],
  aliases: Map<string, string>,
  demo: boolean,
): ClipView {
  return presentClip(
    {
      ...req,
      courseId: null,
      golferName: null,
      shirtColor: null,
      submittedAt: null,
      reportedSwingAt: null,
      windowSource: null,
      windowStart: null,
      windowEnd: null,
      clipBytes: null,
      attempts: 0,
      rawPayload: null,
      updatedAt: null,
    },
    aliases,
    demo,
  );
}

const str = (v: unknown) => (typeof v === "string" ? v : null);

function eventFacts(
  event: RawRequestEvents["events"][number],
  scrub: (s: string) => string,
  demo: boolean,
): EventView["facts"] {
  const d = event.detail ?? {};
  const tz = cloudConfig.timeZone;
  const facts: EventView["facts"] = [];
  const span = (start: unknown, end: unknown) => {
    const s = str(start);
    const e = str(end);
    if (s && e) {
      facts.push({
        label: "Window",
        value: `${formatTime(s, tz, { seconds: true })} – ${formatTime(e, tz, { seconds: true })}`,
      });
    }
  };

  switch (event.type) {
    case "received":
      if (str(d.swingTimeRaw)) {
        facts.push({ label: "Golfer wrote", value: `“${scrub(str(d.swingTimeRaw)!)}”` });
      }
      if (!demo && str(d.shirtColor)) {
        facts.push({ label: "Shirt", value: str(d.shirtColor)! });
      }
      break;
    case "window_resolved":
      span(d.start, d.end);
      if (str(d.source) && str(d.source)! in windowSourceLabel) {
        facts.push({
          label: "Basis",
          value: windowSourceLabel[str(d.source) as WindowSource],
        });
      }
      break;
    case "no_footage": {
      const w = (d.window ?? {}) as Record<string, unknown>;
      span(w.start, w.end);
      if (Array.isArray(d.recordedRanges)) {
        facts.push({ label: "Recorded spans", value: String(d.recordedRanges.length) });
      }
      break;
    }
    case "clip_ready":
      if (typeof d.bytes === "number") {
        facts.push({ label: "Size", value: formatBytes(d.bytes) });
      }
      break;
    case "email_sent":
      if (str(d.subject)) facts.push({ label: "Subject", value: scrub(str(d.subject)!) });
      break;
    case "retrying":
    case "failed":
    case "email_failed":
      if (str(d.error)) facts.push({ label: "Error", value: scrub(str(d.error)!) });
      break;
  }
  return facts;
}

export async function loadClips(
  demo: boolean,
): Promise<CloudResult<ClipView[]>> {
  const res = await listClipRequests();
  if (!res.ok) return res;
  const aliases = golferAliases(res.data);
  return { ok: true, data: res.data.map((r) => presentClip(r, aliases, demo)) };
}

export async function loadClip(
  id: string,
  demo: boolean,
): Promise<
  CloudResult<{ clip: ClipView; events: EventView[]; eventsAvailable: boolean }>
> {
  // The single-row route is a proposed addition; until it exists (or for a
  // request it doesn't know) this falls back to finding the row in the list.
  const [single, list, history] = await Promise.all([
    getClipRequest(id),
    listClipRequests(),
    getRequestEvents(id),
  ]);
  if (!list.ok && list.error.kind !== "not_found") return list;

  const rows = list.ok ? list.data : [];
  const aliases = golferAliases(rows);
  const row = (single.ok ? single.data : null) ?? rows.find((r) => r.id === id);

  let clip: ClipView;
  if (row) clip = presentClip(row, aliases, demo);
  else if (history.ok) clip = presentPartial(history.data.request, aliases, demo);
  else return { ok: false, error: { kind: "not_found", message: "No such clip request." } };

  const person = {
    name: row?.golferName ?? null,
    alias: aliasFor(row ?? { golferEmail: clip.email, golferName: null }, aliases),
  };
  const scrub = (s: string) => (demo ? scrubText(s, person) : s);

  const events: EventView[] = history.ok
    ? history.data.events.map((e) => ({
        at: e.at,
        type: e.type,
        // The pipeline's summary ends with the raw source enum; the Basis
        // fact already says it in words.
        summary: scrub(e.summary).replace(
          / \((?:reported_swing_\w+|submission_time_fallback)\)/,
          "",
        ),
        facts: eventFacts(e, scrub, demo),
        raw: demo ? null : e.detail,
      }))
    : [];

  return { ok: true, data: { clip, events, eventsAvailable: history.ok } };
}

export async function loadLive(): Promise<
  CloudResult<{ courses: CourseLive[]; markers: ClipMarker[]; checkedAt: string }>
> {
  const ping = await pingClips();
  if (!ping.ok) return ping;

  const courses = cloudCourses();
  const now = Date.now();

  const [perCourse, list] = await Promise.all([
    Promise.all(
      courses.map(async (course): Promise<CourseLive> => {
        const [footage, hls] = await Promise.all([
          getFootage(course.slug),
          probeHls(course.slug),
        ]);
        const ranges = footage.ok
          ? footage.data.ranges.map((r) => ({ start: r.start, end: r.end }))
          : [];
        const lastEnd = ranges.reduce<number | null>(
          (max, r) => Math.max(max ?? 0, Date.parse(r.end)),
          null,
        );
        const recording = lastEnd != null && now - lastEnd < RECORDING_FRESH_MS;

        return {
          ...course,
          state: hls === "live" ? "live" : recording ? "recording" : "offline",
          hls,
          ranges,
          lastFootageAt: lastEnd ? new Date(lastEnd).toISOString() : null,
          footageError: footage.ok ? null : footage.error.message,
        };
      }),
    ),
    listClipRequests(),
  ]);

  // Today's list carries courseId but not the slug, so a request can only be
  // placed on a camera's timeline when there is one camera — or once the
  // proposed courseSlug field lands.
  const markers: ClipMarker[] = list.ok
    ? list.data.flatMap((r) => {
        const at = r.reportedSwingAt ?? r.windowStart;
        const placeable = courses.length === 1 || Boolean(r.courseSlug);
        return placeable && at && now - Date.parse(at) < 24 * 3600_000
          ? [{ id: r.id, at, status: r.status, courseSlug: r.courseSlug ?? null }]
          : [];
      })
    : [];

  return {
    ok: true,
    data: { courses: perCourse, markers, checkedAt: new Date(now).toISOString() },
  };
}
