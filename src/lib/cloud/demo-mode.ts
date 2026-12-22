import "server-only";
import { cookies } from "next/headers";
import { cloudConfig } from "./config";

/**
 * Demo mode masks golfer names and emails everywhere in forebox cloud.
 *
 *   CLOUD_DEMO_MODE=on      default. Masked; the header toggle can unmask.
 *   CLOUD_DEMO_MODE=off     unmasked by default; the toggle can mask.
 *   CLOUD_DEMO_MODE=locked  always masked, toggle disabled. Use this for the
 *                           screen share so nothing can unmask mid-demo.
 *
 * The toggle stores its choice in a cookie, so it survives navigation.
 */

export const DEMO_COOKIE = "cloud_demo";

export async function getDemoMode(): Promise<{ on: boolean; locked: boolean }> {
  const env = cloudConfig.demoMode;
  if (env === "locked") return { on: true, locked: true };

  const cookie = (await cookies()).get(DEMO_COOKIE)?.value;
  if (cookie === "on") return { on: true, locked: false };
  if (cookie === "off") return { on: false, locked: false };
  return { on: env !== "off", locked: false };
}
