"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Video, User, Users, Shield, Menu, X } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const streamsItem = { href: "/dashboard", label: "Streams", icon: Video, match: "/dashboard/streams" };
const teamItem = { href: "/dashboard/team", label: "Team", icon: Users };
const accountItem = { href: "/dashboard/account", label: "Account", icon: User };

export function DashboardNav({
  isAdmin,
  isCourseManager = false,
  courseName,
}: {
  isAdmin: boolean;
  isCourseManager?: boolean;
  courseName: string | null;
}) {
  const navItems: { href: string; label: string; icon: typeof Video; match?: string }[] = isCourseManager
    ? [streamsItem, teamItem, accountItem]
    : [streamsItem, accountItem];
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const content = (
    <nav className="flex h-full flex-col gap-1 p-4 w-56 border-r border-border bg-card">
      {courseName && (
        <p className="mb-2 truncate px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {courseName}
        </p>
      )}
      {navItems.map((item) => {
        const isActive = pathname === item.href || Boolean(item.match && pathname.startsWith(item.match));
        const Icon = item.icon;
        const el = (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setOpen(false)}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              isActive
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <Icon className="h-5 w-5 shrink-0" />
            {item.label}
          </Link>
        );
        return el;
      })}
      {isAdmin && (
        <div className="mt-4 pt-4 border-t border-border">
          <Link
            href="/admin"
            onClick={() => setOpen(false)}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <Shield className="h-5 w-5 shrink-0" />
            Admin
          </Link>
        </div>
      )}
    </nav>
  );

  return (
    <>
      <div className="hidden md:block">{content}</div>
      <div className="md:hidden fixed top-0 left-0 z-40 w-full bg-card border-b border-border flex items-center justify-between p-2">
        <Link href="/dashboard" className="text-lg font-bold text-primary">
          fore.tv
        </Link>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setOpen((o) => !o)}
          aria-label="Toggle menu"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </Button>
      </div>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/50 md:hidden"
          onClick={() => setOpen(false)}
          aria-hidden
        />
      )}
      {open && (
        <div className="fixed left-0 top-14 z-40 w-56 border-r border-border bg-card md:hidden shadow-lg">
          {content}
        </div>
      )}
      {!open && <div className="h-14 md:hidden" />}
    </>
  );
}
