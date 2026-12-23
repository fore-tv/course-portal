"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type AdminStream = {
  id: string;
  name: string;
  description: string | null;
  courseId: string | null;
  playerUrl: string | null;
  forecloudSlug: string | null;
  dacastContentId: string | null;
  isActive: boolean;
};
export type CourseOption = { id: string; name: string };

export function StreamFormDialog({
  stream,
  courses,
  defaultCourseId = "",
  trigger,
}: {
  stream?: AdminStream;
  courses: CourseOption[];
  /** Preselected when adding a stream. */
  defaultCourseId?: string;
  trigger: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [courseId, setCourseId] = useState("");
  const [playerUrl, setPlayerUrl] = useState("");
  const [forecloudSlug, setForecloudSlug] = useState("");
  const [dacastContentId, setDacastContentId] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [pending, startTransition] = useTransition();

  function openDialog() {
    setName(stream?.name ?? "");
    setDescription(stream?.description ?? "");
    setCourseId(stream ? (stream.courseId ?? "") : defaultCourseId);
    setPlayerUrl(stream?.playerUrl ?? "");
    setForecloudSlug(stream?.forecloudSlug ?? "");
    setDacastContentId(stream?.dacastContentId ?? "");
    setIsActive(stream?.isActive ?? true);
    setOpen(true);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      try {
        const res = await fetch(stream ? `/api/admin/streams/${stream.id}` : "/api/admin/streams", {
          method: stream ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, description, courseId, playerUrl, forecloudSlug, dacastContentId, isActive }),
        });
        const data = await res.json();
        if (!res.ok) return void toast.error(data.error ?? "Failed to save");
        toast.success(stream ? "Stream updated." : "Stream added.");
        setOpen(false);
        router.refresh();
      } catch {
        toast.error("Something went wrong.");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <span onClick={openDialog}>{trigger}</span>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{stream ? "Edit stream" : "Add stream"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="courseId">Course</Label>
            <select
              id="courseId"
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
            >
              <option value="">Unassigned (only admins see it)</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="name">Stream name</Label>
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Hole 9" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Input id="description" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="forecloudSlug">ForeCloud camera</Label>
            <Input
              id="forecloudSlug"
              placeholder="e.g. pinelands (blank if not on ForeCloud)"
              pattern="[a-z0-9-]+"
              title="Lowercase letters, digits and dashes: the camera's COURSE_SLUG"
              value={forecloudSlug}
              onChange={(e) => setForecloudSlug(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="playerUrl">Player URL</Label>
            <Input
              id="playerUrl"
              type="url"
              placeholder="https://iframe.dacast.com/live/…"
              value={playerUrl}
              onChange={(e) => setPlayerUrl(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">What the course watches: a DaCast or YouTube link, or an HLS .m3u8. Leave blank to use the ForeCloud
              camera&apos;s own video, if it has any.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="dacastContentId">DaCast channel id</Label>
            <Input
              id="dacastContentId"
              placeholder="Blank: taken from a DaCast player URL"
              value={dacastContentId}
              onChange={(e) => setDacastContentId(e.target.value)}
              aria-describedby="dacastContentId-hint"
            />
            <p id="dacastContentId-hint" className="text-xs text-muted-foreground">
              For plays on Analytics. The last part of iframe.dacast.com/live/…/&lt;id&gt;; a pasted iframe URL works too.
              Needed when the player URL is an HLS .m3u8.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="isActive"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-border"
            />
            <Label htmlFor="isActive">Active (inactive streams are hidden from the course)</Label>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : stream ? "Update" : "Add"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
