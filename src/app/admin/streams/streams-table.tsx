"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, Pencil, Trash2 } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StreamFormDialog, type AdminStream, type CourseOption } from "./stream-form-dialog";

export function StreamsTable({
  streams,
  courses,
}: {
  streams: (AdminStream & { courseName: string | null })[];
  courses: CourseOption[];
}) {
  const router = useRouter();

  async function handleDelete(s: AdminStream) {
    if (!confirm(`Delete ${s.name}? Its graphics are deleted too.`)) return;
    await fetch(`/api/admin/streams/${s.id}`, { method: "DELETE" });
    router.refresh();
  }

  if (streams.length === 0) {
    return <p className="py-8 text-center text-muted-foreground">No streams yet. Add one to get started.</p>;
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Stream</TableHead>
          <TableHead>Course</TableHead>
          <TableHead>ForeCloud</TableHead>
          <TableHead>Active</TableHead>
          <TableHead className="w-[140px]">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {streams.map((s) => (
          <TableRow key={s.id}>
            <TableCell className="font-medium">{s.name}</TableCell>
            <TableCell>
              {s.courseId ? (
                <Link href={`/admin/courses/${s.courseId}`} className="hover:underline">
                  {s.courseName}
                </Link>
              ) : (
                <span className="text-muted-foreground">Unassigned</span>
              )}
            </TableCell>
            <TableCell className="font-mono text-sm">{s.forecloudSlug ?? "—"}</TableCell>
            <TableCell>
              <Badge variant={s.isActive ? "default" : "secondary"}>{s.isActive ? "Active" : "Inactive"}</Badge>
            </TableCell>
            <TableCell>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="icon" asChild title="Course view: player, status, graphics">
                  <Link href={`/dashboard/streams/${s.id}`}>
                    <ExternalLink className="h-4 w-4" />
                  </Link>
                </Button>
                <StreamFormDialog
                  stream={s}
                  courses={courses}
                  trigger={
                    <Button variant="ghost" size="icon" title="Edit">
                      <Pencil className="h-4 w-4" />
                    </Button>
                  }
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-destructive hover:text-destructive"
                  title="Delete"
                  onClick={() => handleDelete(s)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
