import { NextResponse } from "next/server";
import { fetchPublicStats, type PublicStats } from "@/lib/dacast-stats";

// Public, no auth: lifetime livestream plays for the counter on www.fore.tv.
// Only totals leave this route; the DaCast key stays on the server.
//
// Not prerendered (a DaCast hiccup during a deploy must not fail the build).
// Vercel's CDN caches the answer for five minutes via Cache-Control instead.
export const dynamic = "force-dynamic";

const PUBLIC_HEADERS = {
  // Same answer for everyone and nothing private in it.
  "Access-Control-Allow-Origin": "*",
  "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=60",
};

// Last good answer in this server instance, served if DaCast fails.
let lastGood: PublicStats | null = null;

export async function GET() {
  const apiKey = process.env.DACAST_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "Stats are not configured." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  try {
    lastGood = await fetchPublicStats(apiKey);
    return NextResponse.json(lastGood, { headers: PUBLIC_HEADERS });
  } catch (err) {
    console.error("public stats:", err instanceof Error ? err.message : err);
    if (lastGood) {
      return NextResponse.json(lastGood, {
        headers: { ...PUBLIC_HEADERS, "Cache-Control": "public, max-age=0, s-maxage=60" },
      });
    }
    // The counter on the site falls back to its saved number.
    return NextResponse.json({ error: "Stats are unavailable." }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
