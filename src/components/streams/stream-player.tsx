"use client";

import { VideoOff } from "lucide-react";
import { HlsPlayer } from "@/app/admin/cloud/_components/hls-player";
import { playerFor } from "@/lib/player";

/** The stream as viewers see it: DaCast/YouTube in an iframe, or HLS. */
export function StreamPlayer({ url, title }: { url: string | null; title: string }) {
  const player = playerFor(url);
  if (!player) {
    return (
      <div className="flex aspect-video flex-col items-center justify-center gap-2 rounded-xl bg-zinc-950 p-6 text-center">
        <VideoOff className="h-9 w-9 text-white/40" />
        <p className="text-sm font-semibold text-white/85">No player set up yet</p>
        <p className="max-w-xs text-xs text-white/50">ForeTV will add the viewer link for this stream.</p>
      </div>
    );
  }
  if (player.kind === "hls") return <HlsPlayer src={player.src} enabled />;
  return (
    <div className="aspect-video overflow-hidden rounded-xl bg-zinc-950">
      <iframe
        src={player.src}
        title={title}
        className="h-full w-full"
        allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  );
}
