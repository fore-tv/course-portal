import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/cloud/auth";
import { loadClip } from "@/lib/cloud/data";
import { getDemoMode } from "@/lib/cloud/demo-mode";

export const dynamic = "force-dynamic";

/** One clip + its event timeline, masked in demo mode. See ../route.ts. */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await params;
  const demo = await getDemoMode();
  const result = await loadClip(id, demo.on);
  return NextResponse.json(result, {
    status: !result.ok && result.error.kind === "not_found" ? 404 : 200,
    headers: { "cache-control": "no-store" },
  });
}
