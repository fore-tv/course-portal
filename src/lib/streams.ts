import { NextResponse } from "next/server";
import { isUniqueViolation } from "@/lib/db/errors";
import { parsePlayerUrl } from "@/lib/player";
import { dacastIdFromPlayerUrl, parseDacastContentId } from "@/lib/dacast-stats";

/** Validates the admin stream form (create and edit send every field). */
export type StreamInput = {
  name: string;
  description: string | null;
  courseId: string | null;
  playerUrl: string | null;
  forecloudSlug: string | null;
  dacastContentId: string | null;
  isActive: boolean;
};

export function parseStreamInput(body: unknown): { ok: true; value: StreamInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "Expected a JSON object." };
  const b = body as Record<string, unknown>;
  const name = typeof b.name === "string" ? b.name.trim().slice(0, 120) : "";
  if (!name) return { ok: false, error: "Stream name is required." };
  const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

  const player = parsePlayerUrl(b.playerUrl);
  if (!player.ok) return player;

  const forecloudSlug = text(b.forecloudSlug);
  if (forecloudSlug !== null && !/^[a-z0-9-]+$/.test(forecloudSlug))
    return { ok: false, error: "ForeCloud camera must be lowercase letters, digits and dashes." };

  const dacast = parseDacastContentId(b.dacastContentId);
  if (!dacast.ok) return dacast;

  return {
    ok: true,
    value: {
      name,
      description: text(b.description)?.slice(0, 500) ?? null,
      courseId: text(b.courseId),
      playerUrl: player.value,
      forecloudSlug,
      // Blank: take it from a DaCast iframe player URL, if that's what this is.
      dacastContentId: dacast.value ?? dacastIdFromPlayerUrl(player.value),
      isActive: b.isActive !== false,
    },
  };
}

/** The response for a failed stream insert/update. */
export function streamWriteError(e: unknown) {
  if (isUniqueViolation(e))
    return NextResponse.json({ error: "Another stream is already connected to that ForeCloud camera." }, { status: 409 });
  // 23503: foreign key, i.e. the course was deleted meanwhile.
  const code = (e as { code?: string; cause?: { code?: string } })?.code ?? (e as { cause?: { code?: string } })?.cause?.code;
  if (code === "23503") return NextResponse.json({ error: "That course no longer exists." }, { status: 400 });
  console.error(e);
  return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
}
