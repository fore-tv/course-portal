import type { OverlayPosition } from "@/lib/overlay-positions";

/**
 * Where ForeCloud draws a graphic, as percentages of the frame. Mirrors
 * placedGraphics in forecloud/src/overlay/compose.ts; change both together:
 *
 *   - the image is scaled to fit inside a box widthPct of the frame wide and
 *     40% of it tall, keeping its aspect ratio (sharp fit "inside", which
 *     also enlarges);
 *   - it sits against a 36/1920 margin on the sides its position names, or
 *     is centered on the others;
 *   - it is pulled back inside the frame if it would spill over an edge.
 *
 * No imports beyond types, so the client preview can use it.
 */
const FRAME_W = 1920;
const FRAME_H = 1080;

export type Placement = { leftPct: number; topPct: number; widthPct: number; heightPct: number };

export function placeGraphic(
  position: OverlayPosition,
  widthPct: number,
  naturalWidth: number,
  naturalHeight: number,
  frame: { width: number; height: number } = { width: FRAME_W, height: FRAME_H },
): Placement {
  const margin = Math.round(36 * (frame.width / 1920));
  const boxW = Math.max(1, Math.round((frame.width * widthPct) / 100));
  const boxH = Math.round(frame.height * 0.4);
  const scale = Math.min(boxW / Math.max(1, naturalWidth), boxH / Math.max(1, naturalHeight));
  const w = Math.max(1, Math.round(naturalWidth * scale));
  const h = Math.max(1, Math.round(naturalHeight * scale));
  const across = position.endsWith("left")
    ? margin
    : position.endsWith("right")
      ? frame.width - w - margin
      : Math.round((frame.width - w) / 2);
  const down = position.startsWith("top")
    ? margin
    : position.startsWith("bottom")
      ? frame.height - h - margin
      : Math.round((frame.height - h) / 2);
  const clamp = (v: number, size: number, max: number) => Math.min(Math.max(0, v), max - size);
  return {
    leftPct: (clamp(across, w, frame.width) / frame.width) * 100,
    topPct: (clamp(down, h, frame.height) / frame.height) * 100,
    widthPct: (w / frame.width) * 100,
    heightPct: (h / frame.height) * 100,
  };
}
