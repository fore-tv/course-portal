// Where a stream graphic sits in the frame. ForeCloud (forecloud/src/overlay/
// sources.ts) reads these same values; change both together. No imports, so
// client components can use it without bundling the database schema.
export const overlayPositionEnum = [
  "top-left",
  "top-center",
  "top-right",
  "center",
  "bottom-left",
  "bottom-center",
  "bottom-right",
] as const;
export type OverlayPosition = (typeof overlayPositionEnum)[number];
