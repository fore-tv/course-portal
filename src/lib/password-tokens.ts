import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/lib/db";
import { verificationTokens } from "@/lib/db/schema";

/**
 * One-time links that let someone set a password: an invite (an admin added
 * them to a course) or a reset (they forgot it). Nobody signs up on their own.
 *
 * Stored in NextAuth's verification_tokens table. Only a SHA-256 of the token
 * is stored, so a database read can't be turned into a working link. The
 * identifier is "<kind>:<email>"; issuing a new link replaces older ones of
 * the same kind.
 */

export type TokenKind = "invite" | "reset";

const LIFETIME_MS: Record<TokenKind, number> = {
  invite: 7 * 24 * 60 * 60 * 1000,
  reset: 60 * 60 * 1000,
};

const digest = (token: string) => createHash("sha256").update(token).digest("hex");
const identifier = (kind: TokenKind, email: string) => `${kind}:${email.trim().toLowerCase()}`;

/**
 * Where links point. NEXTAUTH_URL in production (the real domain). On a Vercel
 * preview, the branch's own preview address, which Vercel provides.
 */
function baseUrl(): string {
  const url = process.env.NEXTAUTH_URL ?? process.env.AUTH_URL;
  if (url) return url.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_BRANCH_URL ?? process.env.VERCEL_URL;
  if (vercel) return `https://${vercel}`;
  if (process.env.NODE_ENV === "production") throw new Error("NEXTAUTH_URL must be set in production");
  return "http://localhost:3000";
}

/** Issues a fresh link and returns its URL. */
export async function issuePasswordLink(kind: TokenKind, email: string): Promise<string> {
  const id = identifier(kind, email);
  const token = randomBytes(32).toString("base64url");
  await db.delete(verificationTokens).where(eq(verificationTokens.identifier, id));
  await db.insert(verificationTokens).values({
    identifier: id,
    token: digest(token),
    expires: new Date(Date.now() + LIFETIME_MS[kind]),
  });
  const url = new URL("/set-password", baseUrl());
  url.searchParams.set("token", token);
  url.searchParams.set("email", email.trim().toLowerCase());
  if (kind === "reset") url.searchParams.set("reset", "1");
  return url.toString();
}

/**
 * Uses up a link: true if the token matched an unexpired invite or reset for
 * this email (and it's deleted, so it can't be used twice).
 */
export async function consumePasswordToken(email: string, token: string): Promise<boolean> {
  const hashed = digest(token);
  for (const kind of ["invite", "reset"] as const) {
    const id = identifier(kind, email);
    const [row] = await db
      .delete(verificationTokens)
      .where(
        and(
          eq(verificationTokens.identifier, id),
          eq(verificationTokens.token, hashed),
          gt(verificationTokens.expires, new Date()),
        ),
      )
      .returning();
    if (row) return true;
  }
  return false;
}
