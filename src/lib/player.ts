/**
 * How to show a stream's playerUrl. No imports, so client components can use it.
 *
 *   - .m3u8         → our HLS player
 *   - YouTube links → the YouTube embed URL
 *   - anything else (DaCast iframe.dacast.com/..., other players) → an iframe
 */
export type Player = { kind: "hls"; src: string } | { kind: "iframe"; src: string };

export function playerFor(url: string | null | undefined): Player | null {
  if (!url) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.pathname.endsWith(".m3u8")) return { kind: "hls", src: u.toString() };

  const host = u.hostname.replace(/^www\.|^m\./, "");
  let youtubeId: string | null = null;
  if (host === "youtu.be") youtubeId = u.pathname.slice(1);
  else if (host === "youtube.com" && u.pathname === "/watch") youtubeId = u.searchParams.get("v");
  else if (host === "youtube.com" && /^\/(live|embed)\//.test(u.pathname)) youtubeId = u.pathname.split("/")[2] ?? null;
  if (youtubeId && /^[\w-]{6,}$/.test(youtubeId)) {
    return { kind: "iframe", src: `https://www.youtube.com/embed/${youtubeId}?autoplay=1&mute=1` };
  }
  return { kind: "iframe", src: u.toString() };
}

/** Validates a playerUrl from a form: null for blank, an error string, or the URL. */
export function parsePlayerUrl(raw: unknown): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null || (typeof raw === "string" && !raw.trim())) return { ok: true, value: null };
  if (typeof raw !== "string") return { ok: false, error: "Player URL must be text." };
  const value = raw.trim();
  if (!/^https:\/\//.test(value) || !playerFor(value)) return { ok: false, error: "Player URL must be an https link." };
  return { ok: true, value };
}
