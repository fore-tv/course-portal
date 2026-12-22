"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { Radio, Clapperboard, EyeOff, Eye, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { setDemoMode } from "../actions";

const tabs = [
  { href: "/admin/cloud", label: "Live", icon: Radio, exact: true },
  { href: "/admin/cloud/clips", label: "Clips", icon: Clapperboard },
];

export function CloudTabs() {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 rounded-xl bg-white/10 p-1">
      {tabs.map((t) => {
        const active = t.exact ? pathname === t.href : pathname.startsWith(t.href);
        const Icon = t.icon;
        return (
          <Link
            key={t.href}
            href={t.href}
            className={cn(
              "flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors",
              active
                ? "bg-white text-[#163d1c] shadow-sm"
                : "text-white/75 hover:bg-white/10 hover:text-white",
            )}
          >
            <Icon className="h-4 w-4" />
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function DemoToggle({ on, locked }: { on: boolean; locked: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const Icon = locked ? Lock : on ? EyeOff : Eye;

  return (
    <button
      type="button"
      disabled={locked || pending}
      title={
        locked
          ? "Locked on by CLOUD_DEMO_MODE=locked"
          : on
            ? "Golfer names and emails are masked. Click to reveal."
            : "Showing real golfer names and emails. Click to mask."
      }
      onClick={() =>
        startTransition(async () => {
          await setDemoMode(!on);
          router.refresh();
        })
      }
      className={cn(
        "flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset transition-colors disabled:cursor-default",
        on
          ? "bg-amber-300/15 text-amber-200 ring-amber-200/30 hover:bg-amber-300/25"
          : "bg-white/5 text-white/70 ring-white/15 hover:bg-white/10",
        pending && "opacity-60",
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      {on ? "Demo mode · names masked" : "Demo mode off"}
    </button>
  );
}
