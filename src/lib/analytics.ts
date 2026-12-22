import "server-only";
import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { overlayClicks, streamOverlays } from "@/lib/db/schema";

export type OverlayClickSeries = { overlayId: string; name: string; total: number; byDay: number[] };

/**
 * Clicks per graphic per day over `days` (YYYY-MM-DD in `timeZone`, oldest
 * first). Every graphic on the stream gets a row, clicked or not; graphics
 * that were deleted take their clicks with them (cascade).
 */
export async function overlayClicksByDay(streamId: string, days: string[], timeZone: string): Promise<OverlayClickSeries[]> {
  const day = sql<string>`to_char(${overlayClicks.createdAt} at time zone ${timeZone}, 'YYYY-MM-DD')`;
  // A day early in UTC, so the first local day is whole in any time zone; trimmed to `days` below.
  const since = new Date(`${days[0]}T00:00:00Z`);
  since.setUTCDate(since.getUTCDate() - 1);
  const [overlays, counts] = await Promise.all([
    db
      .select({ id: streamOverlays.id, name: streamOverlays.name })
      .from(streamOverlays)
      .where(eq(streamOverlays.streamId, streamId))
      .orderBy(streamOverlays.sortOrder, streamOverlays.createdAt),
    db
      .select({ overlayId: overlayClicks.overlayId, day, n: sql<number>`count(*)::int` })
      .from(overlayClicks)
      .where(and(eq(overlayClicks.streamId, streamId), gte(overlayClicks.createdAt, since)))
      // By position: the time zone is a bind parameter, and Postgres won't
      // match two separately bound copies of the same expression.
      .groupBy(overlayClicks.overlayId, sql`2`),
  ]);
  const index = new Map(days.map((d, i) => [d, i]));
  const series = new Map<string, OverlayClickSeries>(
    overlays.map((o) => [o.id, { overlayId: o.id, name: o.name, total: 0, byDay: days.map(() => 0) }]),
  );
  for (const c of counts) {
    const s = series.get(c.overlayId);
    const i = index.get(c.day);
    if (!s || i === undefined) continue;
    s.byDay[i] += Number(c.n);
    s.total += Number(c.n);
  }
  return [...series.values()];
}

/** Clicks per stream since `since`, for the admin overview. */
export async function clickTotalsByStream(streamIds: string[], since: Date): Promise<Map<string, number>> {
  if (streamIds.length === 0) return new Map();
  const rows = await db
    .select({ streamId: overlayClicks.streamId, n: sql<number>`count(*)::int` })
    .from(overlayClicks)
    .where(and(inArray(overlayClicks.streamId, streamIds), gte(overlayClicks.createdAt, since)))
    .groupBy(overlayClicks.streamId);
  return new Map(rows.map((r) => [r.streamId, Number(r.n)]));
}
