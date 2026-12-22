import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { streamOverlays } from "@/lib/db/schema";
import { getStreamFor, getViewer } from "@/lib/access";
import { refreshOverlays } from "@/lib/forecloud";
import { parseOverlayInput } from "@/lib/overlays";

type Params = { params: Promise<{ id: string; overlayId: string }> };

// The overlay must belong to the stream in the URL, and the stream to the
// viewer's course (or the viewer is an admin).
const match = (id: string, overlayId: string) =>
  and(eq(streamOverlays.id, overlayId), eq(streamOverlays.streamId, id));

export async function PATCH(req: Request, { params }: Params) {
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id, overlayId } = await params;
  const stream = await getStreamFor(viewer, id);
  if (!stream) return NextResponse.json({ error: "Stream not found." }, { status: 404 });

  const parsed = parseOverlayInput(await req.json().catch(() => null), "update");
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const [row] = await db
      .update(streamOverlays)
      .set({ ...parsed.value, updatedAt: new Date() })
      .where(match(id, overlayId))
      .returning();
    if (!row) return NextResponse.json({ error: "Overlay not found." }, { status: 404 });
    return NextResponse.json({ overlay: row, refresh: await refreshOverlays(stream.forecloudSlug) });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id, overlayId } = await params;
  const stream = await getStreamFor(viewer, id);
  if (!stream) return NextResponse.json({ error: "Stream not found." }, { status: 404 });

  const [row] = await db.delete(streamOverlays).where(match(id, overlayId)).returning();
  if (!row) return NextResponse.json({ error: "Overlay not found." }, { status: 404 });
  // The image stays in Blob storage: deleting it could break a stream that
  // hasn't refreshed yet, and it costs next to nothing.
  return NextResponse.json({ ok: true, refresh: await refreshOverlays(stream.forecloudSlug) });
}
