/**
 * A ForeCloud camera's hours and on/off override (GET/PUT /schedule on the
 * camera, proxied by /api/streams/[id]/forecloud/schedule). No imports, so
 * the client form validates with the same rules the server enforces.
 *
 *   mode "auto": on air during openTime-closeTime (in `timezone`), off outside
 *   mode "on":   on air now regardless of hours (until set back to auto)
 *   mode "off":  off air now regardless of hours
 */
export const SCHEDULE_MODES = ["auto", "on", "off"] as const;
export type ScheduleMode = (typeof SCHEDULE_MODES)[number];

export type Schedule = {
  openTime: string;
  closeTime: string;
  timezone: string;
  mode: ScheduleMode;
  source: "env" | "override";
  updatedAt: string | null;
};

export type ScheduleUpdate = { openTime?: string; closeTime?: string; mode?: ScheduleMode };

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isHHMM(v: unknown): v is string {
  return typeof v === "string" && HHMM.test(v);
}

/** ForeCloud's answer, checked. Null if it isn't the agreed shape. */
export function parseSchedule(body: unknown): Schedule | null {
  const b = body as Record<string, unknown> | null;
  if (!b || typeof b !== "object") return null;
  if (!isHHMM(b.openTime) || !isHHMM(b.closeTime) || typeof b.timezone !== "string") return null;
  if (!SCHEDULE_MODES.includes(b.mode as ScheduleMode)) return null;
  if (b.source !== "env" && b.source !== "override") return null;
  return {
    openTime: b.openTime,
    closeTime: b.closeTime,
    timezone: b.timezone,
    mode: b.mode as ScheduleMode,
    source: b.source,
    updatedAt: typeof b.updatedAt === "string" ? b.updatedAt : null,
  };
}

/**
 * Validates a change from the portal. Hours are sent as a pair so "open
 * before close" can always be checked here (ForeCloud's day doesn't wrap
 * past midnight); the mode can be sent on its own.
 */
export function parseScheduleUpdate(body: unknown): { ok: true; value: ScheduleUpdate } | { ok: false; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, error: "Expected a JSON object." };
  const b = body as Record<string, unknown>;
  const unknownKey = Object.keys(b).find((k) => !["openTime", "closeTime", "mode"].includes(k));
  if (unknownKey) return { ok: false, error: `Unknown field "${unknownKey}".` };
  const out: ScheduleUpdate = {};
  if (b.openTime !== undefined || b.closeTime !== undefined) {
    if (!isHHMM(b.openTime) || !isHHMM(b.closeTime))
      return { ok: false, error: "Opening and closing times are both required, as HH:MM (24-hour)." };
    if (b.openTime >= b.closeTime) return { ok: false, error: "Opening time must be before closing time." };
    out.openTime = b.openTime;
    out.closeTime = b.closeTime;
  }
  if (b.mode !== undefined) {
    if (!SCHEDULE_MODES.includes(b.mode as ScheduleMode)) return { ok: false, error: "Mode must be auto, on or off." };
    out.mode = b.mode as ScheduleMode;
  }
  if (Object.keys(out).length === 0) return { ok: false, error: "Nothing to change." };
  return { ok: true, value: out };
}
