import { cn } from "@/lib/utils";
import { statusMeta, toneClasses, toneDot } from "@/lib/cloud/labels";
import type { ClipStatus } from "@/lib/cloud/types";

export function StatusBadge({
  status,
  overlay,
  className,
}: {
  status: ClipStatus;
  /** Sitting on top of video — needs its own backdrop. */
  overlay?: boolean;
  className?: string;
}) {
  const meta = statusMeta[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset",
        overlay
          ? "bg-black/55 text-white ring-white/15 backdrop-blur-md"
          : toneClasses[meta.tone],
        className,
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          toneDot[meta.tone],
          (status === "processing" || status === "pending") && "animate-pulse",
        )}
      />
      {meta.label}
    </span>
  );
}

export function LiveDot({ className }: { className?: string }) {
  return (
    <span className={cn("relative flex h-2 w-2", className)}>
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
    </span>
  );
}
