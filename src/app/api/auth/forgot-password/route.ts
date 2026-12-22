import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { issuePasswordLink } from "@/lib/password-tokens";
import { sendPasswordResetEmail } from "@/lib/email";

/**
 * Emails a reset link if the address has an account. Always answers the same
 * way, so this can't be used to find out who has an account.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { email?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email) return NextResponse.json({ error: "Enter your email." }, { status: 400 });

  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (user) {
    try {
      await sendPasswordResetEmail(email, await issuePasswordLink("reset", email));
    } catch (e) {
      console.error("Password reset email failed:", e);
    }
  }
  return NextResponse.json({ ok: true });
}
