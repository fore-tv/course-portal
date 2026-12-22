import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { courses, users } from "@/lib/db/schema";
import { getViewer } from "@/lib/access";
import { manageableUser } from "@/lib/course-users";
import { sendInvite } from "@/lib/invites";

/**
 * Sends the user a fresh invite link (the old one stops working). Also the
 * way to get someone back in who can't use "forgot password". Admins: anyone.
 * Course managers: logins of their own course only; any other id is a 404.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  const { id } = await params;
  const scope = viewer && manageableUser(viewer, id);
  if (!scope) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const [row] = await db
    .select({ email: users.email, courseName: courses.name })
    .from(users)
    .leftJoin(courses, eq(courses.id, users.courseId))
    .where(scope);
  if (!row?.email) return NextResponse.json({ error: "User not found." }, { status: 404 });
  return NextResponse.json({ invite: await sendInvite(row.email, row.courseName ?? "Fore.tv") });
}
