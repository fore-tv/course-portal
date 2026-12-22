import { Cloud } from "lucide-react";
import { getDemoMode } from "@/lib/cloud/demo-mode";
import { CloudTabs, DemoToggle } from "./_components/cloud-nav";

export const dynamic = "force-dynamic";

export default async function CloudLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const demo = await getDemoMode();

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="relative overflow-hidden rounded-2xl bg-[#10291a] text-white shadow-lg">
        {/* Fairway-stripe texture + glow. Decorative only. */}
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "repeating-linear-gradient(115deg, #fff 0 28px, transparent 28px 56px)",
          }}
        />
        <div
          aria-hidden
          className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-emerald-400/25 blur-3xl"
        />
        <div className="relative flex flex-col gap-5 p-6 md:flex-row md:items-end md:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-300 to-emerald-600 shadow-inner">
              <Cloud className="h-6 w-6 text-[#10291a]" strokeWidth={2.5} />
            </div>
            <div>
              <p className="font-accent text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300">
                Forebox Cloud
              </p>
              <h1 className="text-2xl font-extrabold tracking-tight">
                Camera to golfer&apos;s inbox, automatically
              </h1>
              <p className="mt-0.5 text-sm text-white/65">
                Live course feed, a rolling 24-hour DVR, and every clip the
                pipeline has cut.
              </p>
            </div>
          </div>
          <div className="flex flex-col items-start gap-3 md:items-end">
            <DemoToggle on={demo.on} locked={demo.locked} />
            <CloudTabs />
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}
