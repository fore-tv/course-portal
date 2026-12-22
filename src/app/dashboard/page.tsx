import Link from "next/link";
import { redirect } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { ChevronRight, Video } from "lucide-react";
import { db } from "@/lib/db";
import { streams } from "@/lib/db/schema";
import { getViewer, getViewerCourse } from "@/lib/access";
import { Card, CardContent } from "@/components/ui/card";

export default async function DashboardPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  // Admins manage everything from /admin; they open a course's view from there.
  if (viewer.role === "admin") redirect("/admin");

  const course = await getViewerCourse(viewer);
  if (!course) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <h1 className="text-xl font-semibold">Your account isn&apos;t linked to a course yet</h1>
        <p className="mt-2 text-muted-foreground">Contact ForeTV and we&apos;ll get you set up.</p>
      </div>
    );
  }

  const list = await db
    .select()
    .from(streams)
    .where(and(eq(streams.courseId, course.id), eq(streams.isActive, true)))
    .orderBy(asc(streams.name));
  // Most courses have one camera: go straight to it.
  if (list.length === 1) redirect(`/dashboard/streams/${list[0]!.id}`);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{course.name}</h1>
        <p className="text-muted-foreground">Your streams</p>
      </div>
      {list.length === 0 ? (
        <p className="py-12 text-center text-muted-foreground">
          No streams yet. ForeTV will add your camera here once it&apos;s set up.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {list.map((s) => (
            <Link key={s.id} href={`/dashboard/streams/${s.id}`}>
              <Card className="transition-colors hover:bg-muted/50">
                <CardContent className="flex items-center gap-3 p-4">
                  <Video className="h-5 w-5 text-primary" />
                  <div className="flex-1">
                    <p className="font-medium">{s.name}</p>
                    {s.description && <p className="text-sm text-muted-foreground">{s.description}</p>}
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
