import { NextResponse } from "next/server";
import { compare, hash } from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { getViewer } from "@/lib/access";

/**
 * The signed-in user's own account: change their name, or their password
 * (which needs the current one).
 */
export async function PATCH(req: Request) {
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as
    | { name?: unknown; currentPassword?: unknown; newPassword?: unknown }
    | null;
  if (!body) return NextResponse.json({ error: "Expected a JSON object." }, { status: 400 });

  const set: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };

  if (body.name !== undefined) {
    if (typeof body.name !== "string" || !body.name.trim())
      return NextResponse.json({ error: "Name is required." }, { status: 400 });
    set.name = body.name.trim().slice(0, 120);
  }

  if (body.newPassword !== undefined) {
    if (typeof body.newPassword !== "string" || body.newPassword.length < 8)
      return NextResponse.json({ error: "New password must be at least 8 characters." }, { status: 400 });
    const [row] = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, viewer.id));
    const ok =
      typeof body.currentPassword === "string" &&
      Boolean(row?.passwordHash) &&
      (await compare(body.currentPassword, row!.passwordHash!));
    if (!ok) return NextResponse.json({ error: "Current password is incorrect." }, { status: 400 });
    set.passwordHash = await hash(body.newPassword, 12);
  }

  await db.update(users).set(set).where(eq(users.id, viewer.id));
  return NextResponse.json({ ok: true, name: set.name });
}
