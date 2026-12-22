"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Copy, Mail, ShieldCheck, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { InviteResult } from "@/lib/invites";

export type CourseUser = {
  id: string;
  name: string | null;
  email: string | null;
  active: boolean;
  courseManager: boolean;
  /** ISO time of the last sign-in, if any since tracking began. */
  lastLoginAt: string | null;
};

function reportInvite(invite: InviteResult, email: string, onLink: (url: string) => void) {
  onLink(invite.url);
  if (invite.email === "sent") toast.success(`Invite emailed to ${email}.`);
  else if (invite.email === "logged") toast.info("Email isn't set up here; copy the invite link below.");
  else toast.warning(`The email didn't send (${invite.error}). Copy the invite link below instead.`);
}

/**
 * A course's logins: add someone (emails an invite), resend an invite, remove.
 * Used by admins (Admin → Courses) and by course managers (Team). Only admins
 * get `canSetManager`; the server enforces the same rules.
 */
export function CourseUsers({
  courseId,
  initial,
  canSetManager = false,
  viewerId,
  timeZone = "America/New_York",
}: {
  courseId: string;
  initial: CourseUser[];
  canSetManager?: boolean;
  /** The signed-in user: they can't remove themselves. */
  viewerId?: string;
  timeZone?: string;
}) {
  const [list, setList] = useState(initial);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<{ email: string; url: string } | null>(null);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/courses/${courseId}/users`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return void toast.error(data.error ?? "Failed to add");
      setList((l) => [
        ...l,
        { id: data.user.id, name: data.user.name, email: data.user.email, active: false, courseManager: data.user.courseManager, lastLoginAt: null },
      ]);
      reportInvite(data.invite, data.user.email, (url) => setLink({ email: data.user.email, url }));
      setName("");
      setEmail("");
    } finally {
      setBusy(false);
    }
  }

  async function resend(u: CourseUser) {
    const res = await fetch(`/api/admin/users/${u.id}/invite`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return void toast.error(data.error ?? "Failed to send");
    reportInvite(data.invite, u.email ?? "", (url) => setLink({ email: u.email ?? "", url }));
  }

  async function setManager(u: CourseUser, courseManager: boolean) {
    const res = await fetch(`/api/admin/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ courseManager }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return void toast.error(data.error ?? "Failed to save");
    setList((l) => l.map((x) => (x.id === u.id ? { ...x, courseManager } : x)));
    toast.success(courseManager ? `${u.name ?? u.email} is now a course manager.` : `${u.name ?? u.email} is no longer a course manager.`);
  }

  async function remove(u: CourseUser) {
    if (!confirm(`Remove ${u.name ?? u.email}? They lose access right away.`)) return;
    const res = await fetch(`/api/admin/users/${u.id}`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return void toast.error(data.error ?? "Failed to remove");
    setList((l) => l.filter((x) => x.id !== u.id));
    toast.success("Removed.");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Logins</CardTitle>
        <CardDescription>
          People at this course who can sign in. Each gets an email invite to set their own password.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {list.length === 0 ? (
          <p className="text-sm text-muted-foreground">No logins yet.</p>
        ) : (
          <div className="divide-y rounded-lg border">
            {list.map((u) => (
              <div key={u.id} className="flex items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{u.name}</p>
                  <p className="truncate text-sm text-muted-foreground">{u.email}</p>
                  <p className="text-xs text-muted-foreground">
                    {u.lastLoginAt
                      ? `Last signed in ${new Date(u.lastLoginAt).toLocaleString("en-US", { timeZone, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`
                      : u.active
                        ? "No sign-in recorded yet"
                        : "Hasn't set a password yet"}
                  </p>
                </div>
                {u.courseManager && !canSetManager && <Badge variant="outline">Manager</Badge>}
                {canSetManager && (
                  <label className="flex items-center gap-1.5 text-sm" title="Can invite and remove this course's logins and set stream hours">
                    <input
                      type="checkbox"
                      checked={u.courseManager}
                      onChange={(e) => void setManager(u, e.target.checked)}
                      className="rounded border-border"
                    />
                    <ShieldCheck className="h-4 w-4 text-muted-foreground" aria-hidden />
                    Manager
                  </label>
                )}
                <Badge variant={u.active ? "default" : "secondary"}>{u.active ? "Active" : "Invited"}</Badge>
                <Button variant="ghost" size="icon" title={u.active ? "Send a password link" : "Resend invite"} aria-label={`${u.active ? "Send a password link to" : "Resend invite to"} ${u.name ?? u.email}`} onClick={() => resend(u)}>
                  <Mail className="h-4 w-4" />
                </Button>
                {u.id !== viewerId && (
                  <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" title="Remove" aria-label={`Remove ${u.name ?? u.email}`} onClick={() => remove(u)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}

        {link && (
          <div className="space-y-1 rounded-lg bg-muted p-3">
            <p className="text-sm">
              Invite link for <span className="font-medium">{link.email}</span> (works once, 7 days):
            </p>
            <div className="flex gap-2">
              <Input readOnly value={link.url} className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
              <Button
                variant="outline"
                size="icon"
                title="Copy"
                onClick={() => navigator.clipboard.writeText(link.url).then(() => toast.success("Copied."))}
              >
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        <form onSubmit={add} className="grid gap-3 border-t pt-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div className="space-y-1">
            <Label htmlFor="user-name">Name</Label>
            <Input id="user-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Pat Smith" required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="user-email">Email</Label>
            <Input id="user-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="pat@course.com" required />
          </div>
          <Button type="submit" disabled={busy}>
            {busy ? "Adding…" : "Add & invite"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
