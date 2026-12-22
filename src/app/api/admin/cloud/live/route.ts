import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/cloud/auth";
import { loadLive } from "@/lib/cloud/data";

export const dynamic = "force-dynamic";

/** Polled by the Live screen. Footage ranges + live probe per course. */
export async function GET() {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json(await loadLive(), {
    headers: { "cache-control": "no-store" },
  });
}
