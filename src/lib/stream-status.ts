import type { CourseStatus } from "@/lib/forecloud";

export type StreamStatusState =
  | { kind: "checking" }
  | { kind: "unavailable" }
  | { kind: "current"; status: CourseStatus };

type View = { label: string; detail?: string; tone: "live" | "warn" | "idle" };

export function parseStreamStatus(value: unknown): CourseStatus | null {
  if (!value || typeof value !== "object") return null;
  const { mode, healthy, open, hours, modeSince } = value as Record<string, unknown>;
  if ((mode !== "program" && mode !== "slate" && mode !== "off") || typeof healthy !== "boolean") {
    return null;
  }
  return {
    mode,
    healthy,
    open: typeof open === "boolean" ? open : null,
    hours: typeof hours === "string" ? hours : null,
    modeSince: typeof modeSince === "string" ? modeSince : null,
  };
}

export function describeStreamStatus(state: StreamStatusState): View {
  if (state.kind === "checking") return { label: "Checking…", tone: "idle" };
  if (state.kind === "unavailable") return { label: "Status unavailable", tone: "idle" };

  const s = state.status;
  const hours = s.hours && s.hours !== "always" ? s.hours.replace(/ \S+\/\S+$/, "").replace("-", "–") : null;
  if (s.mode === "off" && s.open !== true) {
    return { label: "Off air", detail: s.open === false && hours ? `Outside streaming hours (${hours})` : undefined, tone: "idle" };
  }
  if (s.mode === "off") return { label: "Starting up", tone: "warn" };
  if (!s.healthy) return { label: "Stream interrupted", tone: "warn" };
  if (s.mode === "slate") {
    return { label: "Camera reconnecting", detail: "Viewers see the “right back” screen until the camera returns.", tone: "warn" };
  }
  return { label: "Live", tone: "live" };
}
