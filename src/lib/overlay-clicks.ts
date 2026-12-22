import type { OverlayPosition } from "@/lib/overlay-positions";

/**
 * Pure helpers for the public overlays feed (/api/public/streams/[id]/overlays)
 * and the click redirect (/r/o/[overlayId]). No database or Next imports, so
 * the rules are testable on their own.
 */

/** The public feed's contract. www.fore.tv's player is built against this exact shape. */
export type PublicOverlay = {
  id: string;
  name: string;
  imageUrl: string;
  position: OverlayPosition;
  widthPct: number;
  opacity: number;
  clickUrl: string | null;
};
export type PublicOverlays = { streamId: string; overlays: PublicOverlay[] };

type OverlayRow = Omit<PublicOverlay, "clickUrl"> & { linkUrl: string | null };

/**
 * Where click links point: this portal, over https. Plain http is kept only
 * for a local dev server, which has no certificate.
 */
export function clickBase(requestUrl: string): string {
  const u = new URL(requestUrl);
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname) || u.hostname.endsWith(".localhost");
  return `${local ? u.protocol : "https:"}//${u.host}`;
}

export function toPublicOverlays(streamId: string, rows: OverlayRow[], base: string): PublicOverlays {
  return {
    streamId,
    overlays: rows.map((o) => ({
      id: o.id,
      name: o.name,
      imageUrl: o.imageUrl,
      position: o.position,
      widthPct: o.widthPct,
      opacity: o.opacity,
      clickUrl: o.linkUrl ? `${base}/r/o/${encodeURIComponent(o.id)}` : null,
    })),
  };
}

/** `?src=` as given by the embedding page: a short slug, or nothing. */
export function cleanSrc(raw: string | null): string | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase().slice(0, 64);
  return /^[a-z0-9][a-z0-9._-]*$/.test(v) ? v : null;
}

/** Only the host of the Referer: never its path or query, which can carry personal data. */
export function referrerHost(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return u.hostname.toLowerCase().slice(0, 253) || null;
  } catch {
    return null;
  }
}

/**
 * A cheap brake on click floods, per server instance: at most `limit` recorded
 * clicks per overlay per window. Over the limit the viewer is still
 * redirected; the click just isn't counted. No IPs or cookies, so this can't
 * dedupe a person; it only stops one script from inflating a sponsor's numbers.
 */
export function createClickLimiter(limit = 60, windowMs = 60_000) {
  const buckets = new Map<string, { start: number; count: number }>();
  return function allow(key: string, now = Date.now()): boolean {
    const b = buckets.get(key);
    if (!b || now - b.start >= windowMs) {
      if (buckets.size > 10_000) buckets.clear();
      buckets.set(key, { start: now, count: 1 });
      return true;
    }
    b.count += 1;
    return b.count <= limit;
  };
}
