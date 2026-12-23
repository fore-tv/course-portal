import "server-only";
import { forecloudPlayerUrl } from "@/lib/forecloud";
import type { StreamInput } from "@/lib/streams";

/** With the player URL left blank, a ForeCloud camera plays its own ForeCloud video, if it has any. */
export async function withDefaultPlayer(input: StreamInput): Promise<StreamInput> {
  if (input.playerUrl || !input.forecloudSlug) return input;
  return { ...input, playerUrl: await forecloudPlayerUrl(input.forecloudSlug) };
}
