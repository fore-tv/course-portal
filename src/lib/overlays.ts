import { overlayPositionEnum, type OverlayPosition } from "@/lib/overlay-positions";

export const OVERLAY_POSITION_LABELS: Record<OverlayPosition, string> = {
  "top-left": "Top left",
  "top-center": "Top center",
  "top-right": "Top right",
  center: "Center",
  "bottom-left": "Bottom left",
  "bottom-center": "Bottom center",
  "bottom-right": "Bottom right",
};

export type OverlayInput = {
  name: string;
  imageUrl: string;
  position: OverlayPosition;
  widthPct: number;
  opacity: number;
  enabled: boolean;
  sortOrder: number;
  linkUrl: string | null;
};

export const LINK_URL_MAX = 2048;

/**
 * A graphic's click-through link: blank means none, otherwise an absolute
 * https URL with no user:password part (those make convincing phishing links).
 */
export function parseLinkUrl(raw: unknown): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw === null || (typeof raw === "string" && !raw.trim())) return { ok: true, value: null };
  const bad = { ok: false as const, error: "Link must be an https:// address." };
  if (typeof raw !== "string") return bad;
  const value = raw.trim();
  if (value.length > LINK_URL_MAX) return { ok: false, error: "Link is too long." };
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return bad;
  }
  if (url.protocol !== "https:" || !url.hostname || url.username || url.password) return bad;
  return { ok: true, value: url.toString() };
}

/**
 * Validates a create (all fields but the defaults required) or an update
 * (any subset). ForeCloud re-checks positions and sizes when it reads them,
 * but a bad value should be refused here with a message, not dropped there.
 */
export function parseOverlayInput(
  body: unknown,
  mode: "create" | "update",
): { ok: true; value: Partial<OverlayInput> } | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "Expected a JSON object." };
  const b = body as Record<string, unknown>;
  const out: Partial<OverlayInput> = {};

  if (b.name !== undefined) {
    if (typeof b.name !== "string" || !b.name.trim()) return { ok: false, error: "Name is required." };
    out.name = b.name.trim().slice(0, 120);
  }
  if (b.imageUrl !== undefined) {
    // http only in development, for /api/upload's local fallback.
    const scheme = process.env.NODE_ENV === "production" ? /^https:\/\// : /^https?:\/\//;
    if (typeof b.imageUrl !== "string" || !scheme.test(b.imageUrl))
      return { ok: false, error: "Image must be an uploaded https URL." };
    out.imageUrl = b.imageUrl;
  }
  if (b.position !== undefined) {
    if (!overlayPositionEnum.includes(b.position as OverlayPosition))
      return { ok: false, error: "Unknown position." };
    out.position = b.position as OverlayPosition;
  }
  const int = (key: "widthPct" | "opacity" | "sortOrder", min: number, max: number) => {
    const v = b[key];
    if (v === undefined) return null;
    if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max)
      return `${key} must be a whole number from ${min} to ${max}.`;
    out[key] = v;
    return null;
  };
  const err = int("widthPct", 1, 100) ?? int("opacity", 0, 100) ?? int("sortOrder", -1000, 1000);
  if (err) return { ok: false, error: err };
  if (b.enabled !== undefined) {
    if (typeof b.enabled !== "boolean") return { ok: false, error: "enabled must be true or false." };
    out.enabled = b.enabled;
  }

  if (b.linkUrl !== undefined) {
    const link = parseLinkUrl(b.linkUrl);
    if (!link.ok) return link;
    out.linkUrl = link.value;
  }

  if (mode === "create" && (!out.name || !out.imageUrl))
    return { ok: false, error: "Name and image are required." };
  return { ok: true, value: out };
}
