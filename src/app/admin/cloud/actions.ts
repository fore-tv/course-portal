"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { isAdmin } from "@/lib/cloud/auth";
import { cloudConfig } from "@/lib/cloud/config";
import { DEMO_COOKIE } from "@/lib/cloud/demo-mode";

export async function setDemoMode(on: boolean) {
  if (!(await isAdmin())) throw new Error("Forbidden");
  if (cloudConfig.demoMode === "locked") return;

  (await cookies()).set(DEMO_COOKIE, on ? "on" : "off", {
    httpOnly: true,
    sameSite: "lax",
    // "/" rather than /admin/cloud: the /api/admin/cloud routes do the
    // masking, so they need to see it too.
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  revalidatePath("/admin/cloud", "layout");
}
