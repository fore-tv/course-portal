import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/cloud/auth";
import { createClipRequest } from "@/lib/cloud/client";
import { cloudConfig, cloudCourses } from "@/lib/cloud/config";
import { CLIP_THIS_NAME } from "@/lib/cloud/labels";

export const dynamic = "force-dynamic";

const DVR_RETENTION_MS = 24 * 3600_000;

/**
 * "Clip this" — create a manual clip request in production via the ops API.
 *
 * The browser chooses only the course, the instant, and whether to email.
 * The address is never client-supplied: it is CLOUD_CLIP_THIS_EMAIL or
 * nothing, so this route cannot be used to mail anyone else. HubSpot sync is
 * always off.
 */
export async function POST(req: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await req.json().catch(() => null)) as {
    courseSlug?: string;
    swingAt?: string;
    notify?: boolean;
  } | null;

  const course = cloudCourses().find((c) => c.slug === body?.courseSlug);
  if (!course) {
    return NextResponse.json({ error: "Unknown course." }, { status: 400 });
  }

  const swing = Date.parse(body?.swingAt ?? "");
  const now = Date.now();
  if (Number.isNaN(swing)) {
    return NextResponse.json({ error: "Pick a time on the timeline." }, { status: 400 });
  }
  if (swing > now + 60_000) {
    return NextResponse.json({ error: "That moment hasn't happened yet." }, { status: 400 });
  }
  if (swing < now - DVR_RETENTION_MS) {
    return NextResponse.json(
      { error: "The DVR only keeps 24 hours of footage." },
      { status: 400 },
    );
  }

  if (body?.notify && !cloudConfig.clipThisEmail) {
    return NextResponse.json(
      { error: "CLOUD_CLIP_THIS_EMAIL is not set." },
      { status: 400 },
    );
  }

  const res = await createClipRequest({
    courseSlug: course.slug,
    swingAt: new Date(swing).toISOString(),
    name: CLIP_THIS_NAME,
    ...(body?.notify && cloudConfig.clipThisEmail
      ? { email: cloudConfig.clipThisEmail }
      : {}),
  });

  if (!res.ok) {
    return NextResponse.json(
      { error: res.error.message },
      { status: res.error.kind === "unreachable" ? 502 : 500 },
    );
  }
  return NextResponse.json({ id: res.data.id }, { status: 201 });
}
