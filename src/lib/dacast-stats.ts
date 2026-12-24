// Lifetime livestream numbers from DaCast, for the public counter on www.fore.tv.
//
// https://docs.dacast.com/docs/analytics maps hits to plays and visitors
// to impressions. Keep the legacy public "viewers" field for compatibility.

const API = "https://developer.dacast.com/v2";

// First day worth asking about. fore.tv's first stream was April 2026; asking
// from earlier costs nothing and returns empty buckets.
export const STATS_START = "2026-01-01";

// Channels used for testing. They have no real views, and they must not count
// toward anything shown publicly.
const TEST_CHANNEL = /\btest(ing)?\b/i;

export type DacastChannel = { id: string | number; title?: string; online?: boolean };
export type DacastRow = { datetime?: string; hits?: number; visitors?: number };

export type PublicStats = {
  plays: number;
  viewers: number;
  channels: number;
  since: string | null; // YYYY-MM of the first bucket with any plays
  updatedAt: string;
};

export function isTestChannel(c: DacastChannel): boolean {
  return TEST_CHANNEL.test(c.title ?? "");
}

function rowsOf(body: unknown): DacastRow[] {
  if (Array.isArray(body)) return body as DacastRow[];
  const data = (body as { data?: unknown } | null)?.data;
  return Array.isArray(data) ? (data as DacastRow[]) : [];
}

function count(n: unknown): number {
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

// Pure: turns per-channel analytics into the public totals.
export function summarize(
  perChannel: { channel: DacastChannel; body: unknown }[],
  now: Date = new Date(),
): PublicStats {
  let plays = 0;
  let viewers = 0;
  let channels = 0;
  let since: string | null = null;
  for (const { channel, body } of perChannel) {
    if (isTestChannel(channel)) continue;
    let channelPlays = 0;
    for (const row of rowsOf(body)) {
      const hits = count(row.hits);
      channelPlays += hits;
      viewers += count(row.visitors);
      const month = row.datetime?.slice(0, 7);
      if (hits > 0 && month && /^\d{4}-\d{2}$/.test(month) && (!since || month < since)) since = month;
    }
    plays += channelPlays;
    if (channelPlays > 0) channels += 1;
  }
  return { plays, viewers, channels, since, updatedAt: now.toISOString() };
}

// Dacast can exclude a date-only enddate. Include the entire last UTC day.
function exclusiveEnd(day: string): string {
  const end = new Date(day + "T00:00:00Z");
  end.setUTCDate(end.getUTCDate() + 1);
  return end.toISOString().slice(0, 10);
}

// Fetches everything from DaCast. Throws if the channel list can't be read, so
// the caller can keep serving the last good numbers instead of a zero.
export async function fetchPublicStats(apiKey: string, now: Date = new Date()): Promise<PublicStats> {
  const headers = { "X-Api-Key": apiKey, "X-Format": "default", Accept: "application/json" };
  const list = await fetch(`${API}/channel`, { headers, cache: "no-store" });
  if (!list.ok) throw new Error(`DaCast channel list failed: ${list.status}`);
  const channels = rowsOf(await list.json()) as unknown as DacastChannel[];

  const enddate = exclusiveEnd(now.toISOString().slice(0, 10));
  const perChannel = await Promise.all(
    channels.filter((c) => !isTestChannel(c)).map(async (channel) => {
      const url = new URL(`${API}/analytics/channel/${encodeURIComponent(String(channel.id))}/visitorsperperiod`);
      url.searchParams.set("startdate", STATS_START);
      url.searchParams.set("enddate", enddate);
      const res = await fetch(url, { headers, cache: "no-store" });
      // One channel failing would make the total drop; fail the whole refresh instead.
      if (!res.ok) throw new Error(`DaCast analytics failed for channel ${channel.id}: ${res.status}`);
      return { channel, body: await res.json() };
    }),
  );
  return summarize(perChannel, now);
}

// --- One channel's plays per day, for a stream's Analytics page. ---

/**
 * The DaCast channel id in a DaCast iframe player URL
 * (https://iframe.dacast.com/live/<account>/<channel>), or null. Same rule as
 * the prefill in drizzle/course-portal/0002_roadmap.sql.
 */
export function dacastIdFromPlayerUrl(url: string | null | undefined): string | null {
  const m = url?.match(/^https:\/\/iframe\.dacast\.com\/live\/[A-Za-z0-9-]+\/([A-Za-z0-9-]+)/);
  return m?.[1] ?? null;
}

/** Validates the admin form's DaCast channel id: blank for none. */
export function parseDacastContentId(raw: unknown): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null || (typeof raw === "string" && !raw.trim())) return { ok: true, value: null };
  if (typeof raw !== "string") return { ok: false, error: "DaCast channel id must be text." };
  const v = raw.trim();
  // Accept a pasted iframe URL too.
  const fromUrl = dacastIdFromPlayerUrl(v);
  if (fromUrl) return { ok: true, value: fromUrl };
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(v)) return { ok: false, error: "DaCast channel id is letters, digits and dashes." };
  return { ok: true, value: v };
}

export type DailyPlays = { date: string; plays: number; visitors: number };

/**
 * DaCast's rows mapped onto exactly the requested days (YYYY-MM-DD), zeros
 * where it has none. Rows outside the range are ignored. DaCast answers
 * short ranges per day; its `datetime` starts with the date.
 */
export function dailyPlays(body: unknown, days: string[]): DailyPlays[] {
  const byDate = new Map(days.map((d) => [d, { date: d, plays: 0, visitors: 0 }]));
  for (const row of rowsOf(body)) {
    const day = byDate.get(row.datetime?.slice(0, 10) ?? "");
    if (!day) continue;
    day.plays += count(row.hits);
    day.visitors += count(row.visitors);
  }
  return days.map((d) => byDate.get(d)!);
}

const DAILY_TTL_MS = 10 * 60_000;
const dailyCache = new Map<string, { at: number; value: DailyPlays[] }>();

/** One channel's plays per day over `days`. Cached ten minutes per server instance. Throws on failure. */
export async function fetchChannelDaily(apiKey: string, contentId: string, days: string[]): Promise<DailyPlays[]> {
  if (days.length === 0) return [];
  const key = `${contentId}:${days[0]}:${days.at(-1)}`;
  const hit = dailyCache.get(key);
  if (hit && Date.now() - hit.at < DAILY_TTL_MS) return hit.value;

  const url = new URL(`${API}/analytics/channel/${encodeURIComponent(contentId)}/visitorsperperiod`);
  url.searchParams.set("startdate", days[0]!);
  url.searchParams.set("enddate", exclusiveEnd(days.at(-1)!));
  const res = await fetch(url, {
    headers: { "X-Api-Key": apiKey, "X-Format": "default", Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`DaCast analytics answered ${res.status} for channel ${contentId}`);
  const value = dailyPlays(await res.json(), days);
  if (dailyCache.size > 500) dailyCache.clear();
  dailyCache.set(key, { at: Date.now(), value });
  return value;
}
