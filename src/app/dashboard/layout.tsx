import { redirect } from "next/navigation";
import { getViewer, getViewerCourse } from "@/lib/access";
import { DashboardNav } from "@/components/dashboard/dashboard-nav";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  const course = await getViewerCourse(viewer);

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <DashboardNav
        isAdmin={viewer.role === "admin"}
        isCourseManager={viewer.role === "course" && viewer.courseManager}
        courseName={course?.name ?? null}
      />
      <div className="flex flex-1 flex-col">
        <DashboardHeader user={viewer} />
        <main className="flex-1 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
