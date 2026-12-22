import "server-only";
import type { CourseConfig } from "./types";

/**
 * Environment for the forebox cloud dashboard. Local-only for now: every URL
 * below defaults to the loopback end of an SSH tunnel to the droplet, where
 * the clips API (8080) and MediaMTX HLS (8888) are bound to 127.0.0.1.
 */

const blank = (v: string | undefined) => (v && v.trim() ? v.trim() : undefined);

export const cloudConfig = {
  apiUrl: blank(process.env.CLIPS_API_URL) ?? "http://localhost:8080",
  opsKey: blank(process.env.CLIPS_OPS_KEY),
  hlsUrl: blank(process.env.CLIPS_HLS_URL) ?? "http://localhost:8888",

  /** Wall-clock zone for every time shown. Matches courses.timezone in prod. */
  timeZone: blank(process.env.CLOUD_TIMEZONE) ?? "America/New_York",

  /** Shown in the "is the tunnel running?" hint. */
  tunnelHost: blank(process.env.CLOUD_TUNNEL_HOST) ?? "user@clips-server.example",

  /**
   * "Clip this" emails only this address, never one typed in the browser.
   * Unset means "Clip this" can only create clip-only requests.
   */
  clipThisEmail: blank(process.env.CLOUD_CLIP_THIS_EMAIL),

  /** on (default) | off | locked — see ./demo-mode.ts */
  demoMode: (blank(process.env.CLOUD_DEMO_MODE) ?? "on").toLowerCase(),
};

/**
 * There is no courses endpoint on the clips API, so which cameras to show is
 * configured here. Slugs must match MediaMTX path names (infra/mediamtx.yml).
 *
 *   CLOUD_COURSES="course-demo:Hole 9,course-two:Hole 3"
 */
export function cloudCourses(): CourseConfig[] {
  const raw = blank(process.env.CLOUD_COURSES) ?? "course-demo:Hole 9";
  return raw
    .split(",")
    .map((entry) => {
      const [slug, ...label] = entry.split(":");
      return { slug: slug.trim(), label: label.join(":").trim() || slug.trim() };
    })
    .filter((c) => /^[a-z0-9-]+$/.test(c.slug));
}

export function tunnelCommand() {
  const port = (url: string, fallback: string) => {
    try {
      return new URL(url).port || fallback;
    } catch {
      return fallback;
    }
  };
  const api = port(cloudConfig.apiUrl, "8080");
  const hls = port(cloudConfig.hlsUrl, "8888");
  return (
    `ssh -N -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 ` +
    `-L ${api}:localhost:8080 -L ${hls}:localhost:8888 ${cloudConfig.tunnelHost}`
  );
}
