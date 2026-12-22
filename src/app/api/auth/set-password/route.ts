import { NextResponse } from "next/server";
import { hash } from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { consumePasswordToken } from "@/lib/password-tokens";

/**
 * Finishes an invite or a password reset: the one-time link's token plus a new
 * password. Setting it also marks the email verified, since only the inbox
 * owner could have the link.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as
    | { email?: unknown; token?: unknown; password?: unknown }
    | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const token = typeof body?.token === "string" ? body.token : "";
  const password = typeof body?.password === "string" ? body.password : "";

  if (!email || !token) {
    return NextResponse.json({ error: "This link is incomplete. Use the link from your email." }, { status: 400 });
  }
  if (password.length < 8) {
    return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
  }

  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (!user || !(await consumePasswordToken(email, token))) {
    return NextResponse.json(
      { error: "This link has expired or was already used. Ask for a new one." },
      { status: 400 },
    );
  }

  await db
    .update(users)
    .set({ passwordHash: await hash(password, 12), emailVerified: new Date(), updatedAt: new Date() })
    .where(eq(users.id, user.id));
  return NextResponse.json({ ok: true });
}
