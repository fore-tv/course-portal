import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { streamOverlays } from "@/lib/db/schema";
import { getStreamFor, getViewer } from "@/lib/access";
import { refreshOverlays } from "@/lib/forecloud";
import { parseOverlayInput } from "@/lib/overlays";

type Params = { params: Promise<{ id: string }> };

// Admins, and users of the course that owns the stream.
export async function GET(_req: Request, { params }: Params) {
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const stream = await getStreamFor(viewer, id);
  if (!stream) return NextResponse.json({ error: "Stream not found." }, { status: 404 });
  const rows = await db
    .select()
    .from(streamOverlays)
    .where(eq(streamOverlays.streamId, id))
    .orderBy(asc(streamOverlays.sortOrder), asc(streamOverlays.createdAt));
  return NextResponse.json({ overlays: rows });
}

export async function POST(req: Request, { params }: Params) {
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const stream = await getStreamFor(viewer, id);
  if (!stream) return NextResponse.json({ error: "Stream not found." }, { status: 404 });

  const parsed = parseOverlayInput(await req.json().catch(() => null), "create");
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { name, imageUrl, ...rest } = parsed.value;

  try {
    const [row] = await db
      .insert(streamOverlays)
      .values({ streamId: id, name: name!, imageUrl: imageUrl!, ...rest })
      .returning();
    // A new graphic starts disabled, so this only matters if it was created on.
    const refresh = row.enabled ? await refreshOverlays(stream.forecloudSlug) : null;
    return NextResponse.json({ overlay: row, refresh });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  }
}
