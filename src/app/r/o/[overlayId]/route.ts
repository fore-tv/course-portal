import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { overlayClicks, streamOverlays, streams } from "@/lib/db/schema";
import { cleanSrc, createClickLimiter, referrerHost } from "@/lib/overlay-clicks";

/**
 * A click on a stream graphic: count it, then send the viewer to the
 * graphic's link. Public, no auth. Records only the overlay, the time,
 * `?src=` and the referring site's host: no IP, no cookie, no user agent.
 */
export const dynamic = "force-dynamic";

const allow = createClickLimiter();
const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(req: Request, { params }: { params: Promise<{ overlayId: string }> }) {
  const { overlayId } = await params;
  const [row] = await db
    .select({ streamId: streamOverlays.streamId, linkUrl: streamOverlays.linkUrl })
    .from(streamOverlays)
    .innerJoin(streams, eq(streams.id, streamOverlays.streamId))
    .where(and(eq(streamOverlays.id, overlayId), eq(streams.isActive, true)));
  if (!row?.linkUrl) return NextResponse.json({ error: "Not found." }, { status: 404, headers: NO_STORE });

  if (allow(overlayId)) {
    try {
      await db.insert(overlayClicks).values({
        overlayId,
        streamId: row.streamId,
        src: cleanSrc(new URL(req.url).searchParams.get("src")),
        referrerHost: referrerHost(req.headers.get("referer")),
      });
    } catch (e) {
      // A lost count must never strand the viewer.
      console.error("overlay click not recorded:", e instanceof Error ? e.message : e);
    }
  }
  return NextResponse.redirect(row.linkUrl, { status: 302, headers: NO_STORE });
}
