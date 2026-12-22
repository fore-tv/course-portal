"use client";

import { useEffect, useRef, useState } from "react";
import type Hls from "hls.js";
import { Loader2, Maximize2, MonitorX, VideoOff } from "lucide-react";
import { cn } from "@/lib/utils";

type PlayerState = "connecting" | "playing" | "buffering" | "unsupported" | "error";

/**
 * LL-HLS player for a MediaMTX path.
 *
 * The production camera streams H.265. Safari and Chrome on macOS (with
 * hardware decode) can play that through hls.js; anything that can't gets a
 * clear "this browser can't decode the feed" slate instead of a black box.
 */
export function HlsPlayer({
  src,
  enabled,
  className,
  children,
}: {
  src: string;
  /** False when the camera is known to be offline — don't even try. */
  enabled: boolean;
  className?: string;
  /** Overlays (badges, clock) rendered above the video. */
  children?: React.ReactNode;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<PlayerState>("connecting");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const video = videoRef.current;
    if (!enabled || !video) return;

    let hls: Hls | undefined;
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    setState("connecting");

    const retrySoon = () => {
      retryTimer = setTimeout(() => setAttempt((n) => n + 1), 5_000);
    };
    const playNative = () => {
      video.src = src;
      video.play().catch(() => {});
    };

    (async () => {
      const { default: HlsLib } = await import("hls.js");
      if (cancelled) return;

      if (!HlsLib.isSupported()) {
        if (video.canPlayType("application/vnd.apple.mpegurl")) playNative();
        else setState("unsupported");
        return;
      }

      hls = new HlsLib({
        lowLatencyMode: true,
        backBufferLength: 30,
        maxLiveSyncPlaybackRate: 1.5,
      });
      hls.on(HlsLib.Events.ERROR, (_event, data) => {
        const codec =
          data.details === HlsLib.ErrorDetails.MANIFEST_INCOMPATIBLE_CODECS_ERROR ||
          data.details === HlsLib.ErrorDetails.BUFFER_INCOMPATIBLE_CODECS_ERROR ||
          data.details === HlsLib.ErrorDetails.BUFFER_ADD_CODEC_ERROR;
        if (codec) {
          hls?.destroy();
          // Safari's native HLS stack decodes HEVC even where MSE won't.
          if (video.canPlayType("application/vnd.apple.mpegurl")) playNative();
          else setState("unsupported");
          return;
        }
        if (!data.fatal) return;
        if (data.type === HlsLib.ErrorTypes.MEDIA_ERROR) {
          hls?.recoverMediaError();
          return;
        }
        // Network: the publisher dropped or the tunnel blipped. Keep trying.
        hls?.destroy();
        setState("error");
        retrySoon();
      });
      hls.on(HlsLib.Events.MANIFEST_PARSED, () => {
        video.play().catch(() => {});
      });
      hls.loadSource(src);
      hls.attachMedia(video);
    })();

    return () => {
      cancelled = true;
      clearTimeout(retryTimer);
      hls?.destroy();
      video.removeAttribute("src");
      video.load();
    };
  }, [src, enabled, attempt]);

  return (
    <div
      className={cn(
        "group relative aspect-video overflow-hidden rounded-xl bg-zinc-950",
        className,
      )}
    >
      <video
        ref={videoRef}
        muted
        playsInline
        autoPlay
        className={cn(
          "h-full w-full object-cover transition-opacity duration-500",
          enabled && state === "playing" ? "opacity-100" : "opacity-0",
        )}
        onPlaying={() => setState("playing")}
        onWaiting={() => setState((s) => (s === "playing" ? "buffering" : s))}
      />

      {/* Slates */}
      {!enabled ? (
        <Slate icon={VideoOff} title="Camera offline" body="No live signal from the course right now." />
      ) : state === "unsupported" ? (
        <Slate
          icon={MonitorX}
          title="This browser can't decode the feed"
          body="The camera streams H.265 video. Open this page in Safari, or Chrome on a Mac."
        />
      ) : state === "error" ? (
        <Slate icon={Loader2} spin title="Reconnecting to the feed…" />
      ) : state === "connecting" ? (
        <Slate icon={Loader2} spin title="Connecting to the camera…" />
      ) : null}

      {state === "buffering" && (
        <div className="absolute inset-0 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-white/70" />
        </div>
      )}

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/30" />
      <div className="absolute inset-0">{children}</div>

      {enabled && state === "playing" && (
        <button
          type="button"
          onClick={() => videoRef.current?.requestFullscreen?.()}
          className="absolute bottom-3 right-3 rounded-lg bg-black/50 p-2 text-white opacity-0 backdrop-blur transition-opacity hover:bg-black/70 group-hover:opacity-100"
          aria-label="Fullscreen"
        >
          <Maximize2 className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

function Slate({
  icon: Icon,
  title,
  body,
  spin,
}: {
  icon: typeof VideoOff;
  title: string;
  body?: string;
  spin?: boolean;
}) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[radial-gradient(ellipse_at_center,_#1f2a22_0%,_#09090b_70%)] p-6 text-center">
      <Icon className={cn("h-9 w-9 text-white/40", spin && "animate-spin")} />
      <p className="text-sm font-semibold text-white/85">{title}</p>
      {body && <p className="max-w-xs text-xs text-white/50">{body}</p>}
    </div>
  );
}
