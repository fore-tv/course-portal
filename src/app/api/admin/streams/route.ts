import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { streams } from "@/lib/db/schema";
import { getAdmin } from "@/lib/access";
import { withDefaultPlayer } from "@/lib/default-player";
import { parseStreamInput, streamWriteError } from "@/lib/streams";

export async function POST(req: Request) {
  if (!(await getAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const parsed = parseStreamInput(await req.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    const [stream] = await db.insert(streams).values(await withDefaultPlayer(parsed.value)).returning();
    return NextResponse.json({ stream });
  } catch (e) {
    return streamWriteError(e);
  }
}
