import "server-only";

/**
 * Server-side client for the ForeCloud droplet (forecloud/deploy): each
 * camera's status server, behind Caddy at FORECLOUD_URL/cam/<slug>/.
 *
 * Server-only on purpose: the control token can read every camera's picture
 * and change what's on air, so it must never reach a client component. The
 * browser gets images and status through /api/streams/[id]/forecloud, which
 * checks the viewer may see that stream.
 *
 * Env (from `forecloud.sh portal` on the droplet):
 *   FORECLOUD_URL=https://<droplet>.sslip.io
 *   FORECLOUD_CONTROL_TOKEN=...
 */

const TIMEOUT_MS = 8_000;

/** The part of ForeCloud's /status a course user is shown (see /api/streams/[id]/forecloud). */
export type CourseStatus = {
  mode: "program" | "slate" | "off";
  modeSince: string | null;
  healthy: boolean;
  /** Inside the course's hours. */
  open: boolean | null;
  /** e.g. "07:00-18:00 America/New_York", or "always". */
  hours: string | null;
};

export function forecloudConfigured(): boolean {
  return Boolean(process.env.FORECLOUD_URL && process.env.FORECLOUD_CONTROL_TOKEN);
}

export type ForecloudPath =
  | "/status"
  | "/snapshot.jpg"
  | "/overlay.png"
  | "/overlays/refresh"
  | "/schedule"
  | `/uptime?days=${number}`;

/** One of the camera's status-server routes. Throws on network failure. */
export async function forecloudFetch(
  slug: string,
  path: ForecloudPath,
  init: RequestInit = {},
): Promise<Response> {
  const base = process.env.FORECLOUD_URL?.replace(/\/+$/, "");
  const token = process.env.FORECLOUD_CONTROL_TOKEN;
  if (!base || !token) throw new Error("ForeCloud is not configured (FORECLOUD_URL, FORECLOUD_CONTROL_TOKEN)");
  return fetch(`${base}/cam/${encodeURIComponent(slug)}${path}`, {
    ...init,
    headers: { ...init.headers, authorization: `Bearer ${token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

/**
 * The camera's own ForeCloud video (its private HLS output), if it has one.
 * Lets an admin add a stream by camera name alone. Null when ForeCloud isn't
 * configured, doesn't answer, or this camera only goes out elsewhere (DaCast).
 */
export async function forecloudPlayerUrl(slug: string): Promise<string | null> {
  const base = process.env.FORECLOUD_URL?.replace(/\/+$/, "");
  if (!base) return null;
  const url = `${base}/${encodeURIComponent(slug)}-out/index.m3u8`;
  try {
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
    return res.ok && (await res.text()).startsWith("#EXTM3U") ? url : null;
  } catch {
    return null;
  }
}

export type RefreshResult =
  /** Not connected: saved, and ForeCloud picks it up on its next poll if it reads this stream. */
  | { state: "not-connected" }
  /** On air now. */
  | { state: "on-air" }
  /** Saved, but ForeCloud didn't confirm; it retries on its own poll (5 min). */
  | { state: "pending"; error: string };

/**
 * Asks ForeCloud to put the stream's current overlays on air now instead of
 * at its next poll. Best effort: the database write already happened, so a
 * failure here only delays the change.
 */
export async function refreshOverlays(slug: string | null): Promise<RefreshResult> {
  if (!slug || !forecloudConfigured()) return { state: "not-connected" };
  try {
    const res = await forecloudFetch(slug, "/overlays/refresh", { method: "POST" });
    if (res.ok) return { state: "on-air" };
    const body = (await res.json().catch(() => null)) as { lastRefreshError?: string } | null;
    return { state: "pending", error: body?.lastRefreshError ?? `ForeCloud answered ${res.status}` };
  } catch (e) {
    return { state: "pending", error: (e as Error).message };
  }
}

// --- Uptime: how much of each day the course was live (GET /uptime?days=N). ---

export const UPTIME_MAX_DAYS = 31;

export type UptimeDay = { date: string; programSeconds: number; slateSeconds: number; offSeconds: number };
export type Uptime = { timezone: string; days: UptimeDay[] };

const secs = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);

/** ForeCloud's /uptime answer, checked. Null if it isn't the agreed shape. */
export function parseUptime(body: unknown): Uptime | null {
  const b = body as { timezone?: unknown; days?: unknown } | null;
  if (!b || typeof b.timezone !== "string" || !Array.isArray(b.days)) return null;
  const days: UptimeDay[] = [];
  for (const d of b.days as Record<string, unknown>[]) {
    if (!d || typeof d.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return null;
    days.push({
      date: d.date,
      programSeconds: secs(d.programSeconds),
      slateSeconds: secs(d.slateSeconds),
      offSeconds: secs(d.offSeconds),
    });
  }
  return { timezone: b.timezone, days };
}

/**
 * Live share of open hours: program / (program + slate). Off (outside hours,
 * or switched off) doesn't count against it. Null for a day with no open hours.
 */
export function livePct(d: Pick<UptimeDay, "programSeconds" | "slateSeconds">): number | null {
  const open = d.programSeconds + d.slateSeconds;
  return open > 0 ? Math.round((d.programSeconds / open) * 1000) / 10 : null;
}

export type UptimeResult =
  | { state: "ok"; uptime: Uptime }
  | { state: "not-connected" }
  /** ForeCloud answered 404: an image from before /uptime existed. */
  | { state: "unsupported" }
  | { state: "error"; error: string };

export function clampUptimeDays(raw: unknown, fallback = 14): number {
  const n = typeof raw === "string" ? Number(raw) : typeof raw === "number" ? raw : NaN;
  return Number.isInteger(n) ? Math.min(UPTIME_MAX_DAYS, Math.max(1, n)) : fallback;
}

export async function fetchUptime(slug: string | null, days: number): Promise<UptimeResult> {
  if (!slug || !forecloudConfigured()) return { state: "not-connected" };
  try {
    const res = await forecloudFetch(slug, `/uptime?days=${clampUptimeDays(days)}`);
    if (res.status === 404) return { state: "unsupported" };
    if (!res.ok) return { state: "error", error: `ForeCloud answered ${res.status}` };
    const uptime = parseUptime(await res.json().catch(() => null));
    return uptime ? { state: "ok", uptime } : { state: "error", error: "ForeCloud sent an unexpected uptime format" };
  } catch (e) {
    return { state: "error", error: (e as Error).message };
  }
}
