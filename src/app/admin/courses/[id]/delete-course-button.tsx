"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function DeleteCourseButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  async function remove() {
    if (!confirm(`Delete ${name}? Its logins are removed. Its streams are kept but unassigned.`)) return;
    const res = await fetch(`/api/admin/courses/${id}`, { method: "DELETE" });
    if (!res.ok) return void toast.error("Failed to delete");
    toast.success("Course deleted.");
    router.push("/admin/courses");
  }
  return (
    <Button variant="outline" className="text-destructive hover:text-destructive" onClick={remove}>
      Delete
    </Button>
  );
}
