import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/cloud/auth";
import { loadClips } from "@/lib/cloud/data";
import { getDemoMode } from "@/lib/cloud/demo-mode";

export const dynamic = "force-dynamic";

/**
 * The Clips grid. Masked here, on the server, when demo mode is on.
 *
 * Pages fetch this from the client rather than loading it during server
 * render on purpose: in development, React serialises every value a server
 * component awaits into the RSC payload as debug info — which would ship the
 * raw, unmasked /clip-requests rows to the browser regardless of demo mode.
 */
export async function GET() {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const demo = await getDemoMode();
  return NextResponse.json(await loadClips(demo.on), {
    headers: { "cache-control": "no-store" },
  });
}
