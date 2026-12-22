import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { courses } from "@/lib/db/schema";
import { getAdmin } from "@/lib/access";
import { parseCourseInput } from "@/lib/courses";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  if (!(await getAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;
  const parsed = parseCourseInput(await req.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const [course] = await db.update(courses).set(parsed.value).where(eq(courses.id, id)).returning();
  if (!course) return NextResponse.json({ error: "Course not found." }, { status: 404 });
  return NextResponse.json({ course });
}

/**
 * Deletes the course and its logins (users cascade). Its streams are kept but
 * unassigned, so the camera and its graphics survive a mistake here.
 */
export async function DELETE(_req: Request, { params }: Params) {
  if (!(await getAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;
  const [course] = await db.delete(courses).where(eq(courses.id, id)).returning();
  if (!course) return NextResponse.json({ error: "Course not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
