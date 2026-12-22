"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { describeStreamStatus, parseStreamStatus, type StreamStatusState } from "@/lib/stream-status";

const POLL_MS = 15_000;
const REQUEST_TIMEOUT_MS = 10_000;

/** What's on air right now, from ForeCloud. Renders nothing for streams not on ForeCloud. */
export function StreamStatus({ streamId, connected }: { streamId: string; connected: boolean }) {
  return connected ? <ConnectedStreamStatus key={streamId} streamId={streamId} /> : null;
}

function ConnectedStreamStatus({ streamId }: { streamId: string }) {
  const [state, setState] = useState<StreamStatusState>({ kind: "checking" });

  useEffect(() => {
    let alive = true;
    let nextPoll: ReturnType<typeof setTimeout>;
    let inFlight: AbortController | undefined;
    const poll = async () => {
      if (inFlight) return;
      const controller = new AbortController();
      inFlight = controller;
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try {
        const res = await fetch(`/api/streams/${encodeURIComponent(streamId)}/forecloud/status`, {
          cache: "no-store", signal: controller.signal,
        });
        if (!res.ok) throw new Error(String(res.status));
        const status = parseStreamStatus(await res.json());
        if (!status) throw new Error("Invalid stream status");
        if (alive) setState({ kind: "current", status });
      } catch {
        if (alive) setState({ kind: "unavailable" });
      } finally {
        clearTimeout(timeout);
        inFlight = undefined;
        if (alive) nextPoll = setTimeout(poll, POLL_MS);
      }
    };
    const refreshOnReturn = () => {
      if (document.visibilityState !== "visible") return;
      // A background tab may have suspended polling for a long time.
      setState({ kind: "checking" });
      clearTimeout(nextPoll);
      void poll();
    };
    void poll();
    document.addEventListener("visibilitychange", refreshOnReturn);
    return () => {
      alive = false;
      clearTimeout(nextPoll);
      inFlight?.abort();
      document.removeEventListener("visibilitychange", refreshOnReturn);
    };
  }, [streamId]);

  const view = describeStreamStatus(state);

  return (
    <div className="flex items-center gap-3" role="status">
      <span
        className={cn(
          "inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium",
          view.tone === "live" && "bg-red-600 text-white",
          view.tone === "warn" && "bg-amber-100 text-amber-900",
          view.tone === "idle" && "bg-muted text-muted-foreground",
        )}
      >
        <span
          className={cn(
            "h-2 w-2 rounded-full",
            view.tone === "live" && "animate-pulse bg-white",
            view.tone === "warn" && "bg-amber-500",
            view.tone === "idle" && "bg-muted-foreground/60",
          )}
        />
        {view.label}
      </span>
      {view.detail && <span className="text-sm text-muted-foreground">{view.detail}</span>}
    </div>
  );
}
