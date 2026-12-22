import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { courses } from "@/lib/db/schema";
import { getAdmin } from "@/lib/access";
import { parseCourseInput } from "@/lib/courses";

export async function POST(req: Request) {
  if (!(await getAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const parsed = parseCourseInput(await req.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const [course] = await db.insert(courses).values(parsed.value).returning();
  return NextResponse.json({ course });
}
