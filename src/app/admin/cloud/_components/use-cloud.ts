"use client";

import { useCallback, useEffect, useState } from "react";
import type { CloudResult } from "@/lib/cloud/types";

/**
 * Fetch one of the /api/admin/cloud routes and keep it fresh.
 *
 * `refreshMs` sees the latest result, so a view can poll fast while a clip is
 * mid-pipeline and slowly otherwise. `key` forces an immediate refetch — the
 * demo-mode flag goes here so toggling it re-masks without a reload.
 */
export function useCloud<T>(
  url: string,
  refreshMs: (result: CloudResult<T> | null) => number,
  key?: unknown,
) {
  const [result, setResult] = useState<CloudResult<T> | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch(url, { cache: "no-store" })
      .then((res) => res.json() as Promise<CloudResult<T>>)
      .then(
        (json) => {
          if (!cancelled) setResult(json);
        },
        () => {
          if (!cancelled) {
            setResult({
              ok: false,
              error: { kind: "unreachable", message: "The dashboard server didn't answer." },
            });
          }
        },
      );
    // A slow response from a previous poll must not overwrite a newer one.
    return () => {
      cancelled = true;
    };
  }, [url, key, tick]);

  const interval = refreshMs(result);
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") setTick((t) => t + 1);
    }, interval);
    return () => clearInterval(id);
  }, [interval]);

  const reload = useCallback(() => setTick((t) => t + 1), []);

  return { result, reload };
}
