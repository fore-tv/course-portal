import { redirect } from "next/navigation";
import { getViewer, getViewerCourse } from "@/lib/access";
import { AccountForm } from "./account-form";

export default async function AccountPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  const course = await getViewerCourse(viewer);
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Account</h1>
        <p className="text-muted-foreground">
          {viewer.email}
          {course ? ` · ${course.name}` : viewer.role === "admin" ? " · ForeTV admin" : ""}
        </p>
      </div>
      <AccountForm initialName={viewer.name ?? ""} />
    </div>
  );
}
