import "server-only";
import { issuePasswordLink } from "@/lib/password-tokens";
import { sendInviteEmail } from "@/lib/email";

export type InviteResult = {
  url: string;
  /** sent, logged (local development without email), or failed (link still works). */
  email: "sent" | "logged" | "failed";
  error?: string;
};

export async function sendInvite(email: string, courseName: string): Promise<InviteResult> {
  const url = await issuePasswordLink("invite", email);
  try {
    return { url, email: await sendInviteEmail(email, courseName, url) };
  } catch (e) {
    console.error("Invite email failed:", e);
    return { url, email: "failed", error: (e as Error).message };
  }
}
