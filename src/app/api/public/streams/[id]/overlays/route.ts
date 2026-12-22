import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { streamOverlays, streams } from "@/lib/db/schema";
import { clickBase, toPublicOverlays } from "@/lib/overlay-clicks";

/**
 * Public, no auth: the graphics on air on a stream, for www.fore.tv's player
 * to draw clickable hotspots over the video. Same data ForeCloud burns into
 * the picture (enabled graphics, in draw order) plus a click link for the
 * ones that have one. Nothing private: no link targets (those are behind
 * /r/o/<id>), no disabled graphics, no course details.
 *
 * Contract (www.fore.tv builds against this exact shape):
 *   200 {"streamId": string, "overlays": [{"id","name","imageUrl","position",
 *        "widthPct","opacity","clickUrl": string | null}]}
 *   404 unknown or inactive stream
 */
export const dynamic = "force-dynamic";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};
// Graphics change rarely and a minute's lag is fine; the CDN absorbs the traffic.
const CACHED = { ...CORS, "Cache-Control": "public, max-age=60, s-maxage=60, stale-while-revalidate=300" };

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [stream] = await db
    .select({ id: streams.id })
    .from(streams)
    .where(and(eq(streams.id, id), eq(streams.isActive, true)));
  if (!stream) {
    return NextResponse.json(
      { error: "Stream not found." },
      { status: 404, headers: { ...CORS, "Cache-Control": "public, max-age=60, s-maxage=60" } },
    );
  }
  const rows = await db
    .select({
      id: streamOverlays.id,
      name: streamOverlays.name,
      imageUrl: streamOverlays.imageUrl,
      position: streamOverlays.position,
      widthPct: streamOverlays.widthPct,
      opacity: streamOverlays.opacity,
      linkUrl: streamOverlays.linkUrl,
    })
    .from(streamOverlays)
    .where(and(eq(streamOverlays.streamId, stream.id), eq(streamOverlays.enabled, true)))
    .orderBy(asc(streamOverlays.sortOrder), asc(streamOverlays.createdAt));
  return NextResponse.json(toPublicOverlays(stream.id, rows, clickBase(req.url)), { headers: CACHED });
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: { ...CORS, "Access-Control-Max-Age": "86400" } });
}
