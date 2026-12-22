"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Course = { id: string; name: string; location: string | null; timezone: string };

export function CourseFormDialog({ course, trigger }: { course?: Course; trigger: React.ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [timezone, setTimezone] = useState("America/New_York");
  const [pending, startTransition] = useTransition();

  function openDialog() {
    setName(course?.name ?? "");
    setLocation(course?.location ?? "");
    setTimezone(course?.timezone ?? "America/New_York");
    setOpen(true);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await fetch(course ? `/api/admin/courses/${course.id}` : "/api/admin/courses", {
        method: course ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, location, timezone }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return void toast.error(data.error ?? "Failed to save");
      toast.success(course ? "Course updated." : "Course added.");
      setOpen(false);
      if (!course && data.course?.id) router.push(`/admin/courses/${data.course.id}`);
      else router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <span onClick={openDialog}>{trigger}</span>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{course ? "Edit course" : "Add course"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="course-name">Course name</Label>
            <Input id="course-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Pinelands Golf Club" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="course-location">Location</Label>
            <Input id="course-location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Winslow, NJ" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="course-tz">Time zone</Label>
            <Input id="course-tz" value={timezone} onChange={(e) => setTimezone(e.target.value)} placeholder="America/New_York" required />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : course ? "Update" : "Add"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
