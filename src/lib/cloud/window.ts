/**
 * Preview of the window foretv-clips will cut for a manual request.
 *
 * A mirror of resolveClipWindow in foretv-clips/src/clips/window.ts, using the
 * production values from deploy/.env.production.template. It exists so
 * "Clip this" can say what will happen before anything is created — the
 * pipeline itself is the authority, and the clip detail page shows the window
 * it actually resolved.
 *
 * The one behaviour worth knowing: a manual request's submission time is
 * "now", so a swing more than 30 minutes ago is low-confidence and gets
 * ±5 minutes instead of ±2.
 */

const PRE_ROLL_S = 120;
const POST_ROLL_S = 120;
const CONFIDENCE_WINDOW_S = 1800;
const LOW_CONFIDENCE_EXTRA_S = 180;
const MAX_DURATION_S = 600;
/** process.ts waits this long after the window ends for footage to flush. */
export const FLUSH_MARGIN_S = 45;
/** Observed: ~3.5 minutes to transcode 4 minutes of 4K on the 2 vCPU box. */
const TRANSCODE_S_PER_CLIP_S = 3.5 * 60 / 240;

export interface PreviewWindow {
  start: number;
  end: number;
  durationS: number;
  lowConfidence: boolean;
  /** Seconds until the worker will accept the footage as on disk. */
  waitS: number;
  /** Rough guess at time-to-ready, for the UI only. */
  etaS: number;
}

export function previewWindow(swingAt: number, now = Date.now()): PreviewWindow {
  const delta = now - swingAt;
  const high =
    (delta >= 0 && delta <= CONFIDENCE_WINDOW_S * 1000) ||
    (delta < 0 && delta > -120_000);

  const pre = PRE_ROLL_S + (high ? 0 : LOW_CONFIDENCE_EXTRA_S);
  const post = POST_ROLL_S + (high ? 0 : LOW_CONFIDENCE_EXTRA_S);
  const start = swingAt - pre * 1000;
  const end = Math.min(swingAt + post * 1000, start + MAX_DURATION_S * 1000);
  const durationS = Math.round((end - start) / 1000);
  const waitS = Math.max(0, Math.ceil((end + FLUSH_MARGIN_S * 1000 - now) / 1000));

  return {
    start,
    end,
    durationS,
    lowConfidence: !high,
    waitS,
    etaS: waitS + Math.round(durationS * TRANSCODE_S_PER_CLIP_S) + 30,
  };
}

/** Same rule as foretv-clips hasCoverage: ONE continuous span must cover it. */
export function isCovered(
  ranges: { start: string; end: string }[],
  start: number,
  end: number,
) {
  return ranges.some(
    (r) => Date.parse(r.start) <= start && Date.parse(r.end) >= end,
  );
}
