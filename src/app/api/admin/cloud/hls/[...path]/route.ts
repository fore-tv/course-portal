import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/cloud/auth";
import { cloudConfig, cloudCourses } from "@/lib/cloud/config";

export const dynamic = "force-dynamic";

/**
 * Same-origin proxy for MediaMTX's LL-HLS output.
 *
 * The player could hit the tunnel's :8888 directly, but routing it through
 * here keeps the live feed behind admin auth like the rest of the section and
 * means only the Next server needs to know where the tunnel is. Playlists use
 * relative URIs, so segments and parts resolve back through this route.
 *
 * Only configured course paths are forwarded — this is not an open proxy.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { path } = await params;
  const [slug, ...rest] = path;
  const allowed = cloudCourses().some((c) => c.slug === slug);
  const safe = rest.length > 0 && rest.every((p) => /^[\w.-]+$/.test(p) && p !== "..");
  if (!allowed || !safe) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const upstream = new URL(`/${[slug, ...rest].join("/")}`, cloudConfig.hlsUrl);
  // LL-HLS blocking reloads carry _HLS_msn / _HLS_part — pass them through.
  upstream.search = new URL(req.url).search;

  let res: Response;
  try {
    res = await fetch(upstream, {
      cache: "no-store",
      // Blocking playlist reloads legitimately hold for a few part durations.
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return NextResponse.json(
      { error: "HLS unreachable — is port 8888 forwarded?" },
      { status: 502 },
    );
  }

  const headers = new Headers({ "cache-control": "no-store" });
  const type = res.headers.get("content-type");
  if (type) headers.set("content-type", type);
  const length = res.headers.get("content-length");
  if (length) headers.set("content-length", length);

  return new Response(res.body, { status: res.status, headers });
}
