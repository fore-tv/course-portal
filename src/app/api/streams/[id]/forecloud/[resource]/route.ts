import { NextResponse } from "next/server";
import { canManageCourse, getStreamFor, getViewer } from "@/lib/access";
import { parseSchedule, parseScheduleUpdate } from "@/lib/schedule";
import {
  clampUptimeDays,
  forecloudConfigured,
  forecloudFetch,
  type CourseStatus,
  type ForecloudPath,
} from "@/lib/forecloud";

/**
 * The portal's window onto ForeCloud: `status` (JSON), `snapshot` (camera
 * frame), `overlay` (the graphics layer on air), `uptime?days=N` (live
 * time per day, N ≤ 31) and `schedule` (hours and on/off; PUT changes it,
 * admins and the course's managers only). `uptime` and `schedule` answer 404
 * from ForeCloud images that predate them; that 404 is passed through. Stacking overlay on
 * snapshot is exactly what viewers see. Proxied so the control token stays on
 * the server.
 *
 * Admins get ForeCloud's full status. Course users get only what's on air and
 * the hours: the rest (ffmpeg stderr, input probes, failure details) is ours.
 */
const ROUTES: Record<string, (req: Request) => ForecloudPath> = {
  status: () => "/status",
  snapshot: () => "/snapshot.jpg",
  overlay: () => "/overlay.png",
  schedule: () => "/schedule",
  uptime: (req) => `/uptime?days=${clampUptimeDays(new URL(req.url).searchParams.get("days"))}`,
};

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string; resource: string }> },
) {
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id, resource } = await params;
  if (!Object.hasOwn(ROUTES, resource)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const path = ROUTES[resource]!(req);

  const stream = await getStreamFor(viewer, id);
  if (!stream) return NextResponse.json({ error: "Stream not found." }, { status: 404 });
  if (!stream.forecloudSlug || !forecloudConfigured())
    return NextResponse.json({ error: "This stream isn't connected to ForeCloud." }, { status: 409 });

  try {
    const res = await forecloudFetch(stream.forecloudSlug, path);
    // Pass a 404 through for the newer routes so the page can say "update ForeCloud" instead of "down".
    if (res.status === 404 && resource === "uptime")
      return NextResponse.json({ error: "This ForeCloud camera doesn't report uptime yet." }, { status: 404 });
    if (res.status === 404 && resource === "schedule") return scheduleUnsupported();
    if (!res.ok) return NextResponse.json({ error: `ForeCloud answered ${res.status}` }, { status: 502 });

    if (resource === "schedule") return scheduleResponse(await res.json().catch(() => null));

    if (resource === "status" && viewer.role !== "admin") {
      const full = (await res.json()) as Record<string, unknown>;
      const body: CourseStatus = {
        mode: full.mode as CourseStatus["mode"],
        modeSince: typeof full.modeSince === "string" ? full.modeSince : null,
        healthy: full.healthy === true,
        open: typeof full.open === "boolean" ? full.open : null,
        hours: typeof full.hours === "string" ? full.hours : null,
      };
      return NextResponse.json(body, { headers: { "cache-control": "no-store" } });
    }

    return new Response(res.body, {
      headers: {
        "content-type": res.headers.get("content-type") ?? "application/octet-stream",
        "cache-control": "no-store",
      },
    });
  } catch (e) {
    return NextResponse.json({ error: `ForeCloud unreachable: ${(e as Error).message}` }, { status: 502 });
  }
}

const scheduleUnsupported = () =>
  NextResponse.json({ error: "This ForeCloud camera can't take hours from the portal yet." }, { status: 404 });

/** Only the agreed fields reach the browser, and only if ForeCloud sent the agreed shape. */
function scheduleResponse(body: unknown) {
  const schedule = parseSchedule(body);
  if (!schedule) return NextResponse.json({ error: "ForeCloud sent an unexpected schedule." }, { status: 502 });
  return NextResponse.json(schedule, { headers: { "cache-control": "no-store" } });
}

/**
 * Changes the camera's hours and/or on/off mode: `{openTime?, closeTime?,
 * mode?}`, validated here (HH:MM, open before close, auto|on|off) before
 * ForeCloud sees it. Admins, and managers of the stream's own course; any
 * other viewer of the stream gets 403, a stream they can't see 404.
 */
export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string; resource: string }> },
) {
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id, resource } = await params;
  if (resource !== "schedule") return NextResponse.json({ error: "Not found" }, { status: 404 });

  const stream = await getStreamFor(viewer, id);
  if (!stream) return NextResponse.json({ error: "Stream not found." }, { status: 404 });
  if (!canManageCourse(viewer, stream.courseId))
    return NextResponse.json({ error: "Only course managers can change the hours." }, { status: 403 });
  if (!stream.forecloudSlug || !forecloudConfigured())
    return NextResponse.json({ error: "This stream isn't connected to ForeCloud." }, { status: 409 });

  const parsed = parseScheduleUpdate(await req.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const res = await forecloudFetch(stream.forecloudSlug, "/schedule", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(parsed.value),
    });
    if (res.status === 404) return scheduleUnsupported();
    if (res.status === 400) {
      const body = (await res.json().catch(() => null)) as { error?: unknown } | null;
      const error = typeof body?.error === "string" ? body.error.slice(0, 200) : "ForeCloud refused that change.";
      return NextResponse.json({ error }, { status: 400 });
    }
    if (!res.ok) return NextResponse.json({ error: `ForeCloud answered ${res.status}` }, { status: 502 });
    return scheduleResponse(await res.json().catch(() => null));
  } catch (e) {
    return NextResponse.json({ error: `ForeCloud unreachable: ${(e as Error).message}` }, { status: 502 });
  }
}
