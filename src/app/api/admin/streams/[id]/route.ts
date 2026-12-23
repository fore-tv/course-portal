import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { streams } from "@/lib/db/schema";
import { getAdmin } from "@/lib/access";
import { withDefaultPlayer } from "@/lib/default-player";
import { parseStreamInput, streamWriteError } from "@/lib/streams";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  if (!(await getAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;
  const parsed = parseStreamInput(await req.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    const [stream] = await db.update(streams).set(await withDefaultPlayer(parsed.value)).where(eq(streams.id, id)).returning();
    if (!stream) return NextResponse.json({ error: "Stream not found." }, { status: 404 });
    return NextResponse.json({ stream });
  } catch (e) {
    return streamWriteError(e);
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  if (!(await getAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;
  await db.delete(streams).where(eq(streams.id, id));
  return NextResponse.json({ ok: true });
}
