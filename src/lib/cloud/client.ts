import "server-only";
import { cloudConfig } from "./config";
import type {
  CloudFailure,
  CloudResult,
  HlsProbe,
  RawClipRequest,
  RawFootage,
  RawRequestEvents,
} from "./types";

/**
 * Server-side client for the foretv-clips ops API.
 *
 * Server-only on purpose: the ops key can list every golfer's name and email
 * and can trigger mail, so it must never be bundled into a client component.
 * Everything here is a GET except `createClipRequest`, which only the
 * "Clip this" route calls.
 */

const TIMEOUT_MS = 6_000;

function failure(kind: CloudFailure["kind"], message: string): CloudResult<never> {
  return { ok: false, error: { kind, message } };
}

/** Connection refused / DNS / timeout all mean the same thing locally. */
function isUnreachable(err: unknown) {
  if (!(err instanceof Error)) return false;
  if (err.name === "TimeoutError" || err.name === "AbortError") return true;
  const code = (err.cause as { code?: string } | undefined)?.code;
  return (
    code === "ECONNREFUSED" ||
    code === "ECONNRESET" ||
    code === "ENOTFOUND" ||
    code === "EHOSTUNREACH" ||
    code === "UND_ERR_SOCKET" ||
    code === "UND_ERR_CONNECT_TIMEOUT" ||
    /fetch failed/i.test(err.message)
  );
}

async function clipsFetch<T>(
  path: string,
  init?: { method?: "GET" | "POST"; body?: unknown; timeoutMs?: number },
): Promise<CloudResult<T>> {
  if (!cloudConfig.opsKey) {
    return failure(
      "unconfigured",
      "CLIPS_OPS_KEY is not set. Add it to .env.local — it is OPS_API_KEY from the clips server's environment.",
    );
  }

  let res: Response;
  try {
    res = await fetch(new URL(path, cloudConfig.apiUrl), {
      method: init?.method ?? "GET",
      headers: {
        "x-ops-key": cloudConfig.opsKey,
        ...(init?.body ? { "content-type": "application/json" } : {}),
      },
      body: init?.body ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(init?.timeoutMs ?? TIMEOUT_MS),
    });
  } catch (err) {
    if (isUnreachable(err)) {
      return failure("unreachable", `Nothing answered at ${cloudConfig.apiUrl}.`);
    }
    return failure("error", err instanceof Error ? err.message : String(err));
  }

  if (res.status === 401) {
    return failure("unauthorized", "The clips API rejected CLIPS_OPS_KEY.");
  }
  if (res.status === 404) {
    return failure("not_found", `${path} returned 404.`);
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const detail = (body as { error?: string } | null)?.error ?? res.statusText;
    return failure("error", `${path} returned ${res.status}: ${detail}`);
  }

  try {
    return { ok: true, data: (await res.json()) as T };
  } catch {
    return failure("error", `${path} returned a body that is not JSON.`);
  }
}

/** No key needed — the cheapest "is the tunnel up" check there is. */
export async function pingClips(): Promise<CloudResult<true>> {
  try {
    const res = await fetch(new URL("/health", cloudConfig.apiUrl), {
      cache: "no-store",
      signal: AbortSignal.timeout(3_000),
    });
    if (!res.ok) return failure("error", `/health returned ${res.status}`);
    return { ok: true, data: true };
  } catch (err) {
    return isUnreachable(err)
      ? failure("unreachable", `Nothing answered at ${cloudConfig.apiUrl}.`)
      : failure("error", err instanceof Error ? err.message : String(err));
  }
}

/** The newest 50 requests — the API's fixed limit. */
export async function listClipRequests() {
  const res = await clipsFetch<{ requests: RawClipRequest[] }>("/clip-requests");
  return res.ok ? { ok: true as const, data: res.data.requests } : res;
}

/** Proposed route — 404s on today's API, and callers fall back to the list. */
export async function getClipRequest(id: string) {
  const res = await clipsFetch<{ request: RawClipRequest }>(
    `/clip-requests/${encodeURIComponent(id)}`,
  );
  return res.ok ? { ok: true as const, data: res.data.request } : res;
}

export function getRequestEvents(id: string) {
  return clipsFetch<RawRequestEvents>(
    `/clip-requests/${encodeURIComponent(id)}/events`,
  );
}

export function getFootage(slug: string) {
  // The playback API can take a moment on a cold index; give it longer.
  return clipsFetch<RawFootage>(
    `/courses/${encodeURIComponent(slug)}/footage`,
    { timeoutMs: 10_000 },
  );
}

export function createClipRequest(body: {
  courseSlug: string;
  swingAt: string;
  name: string;
  email?: string;
}) {
  return clipsFetch<{ id: string; course: string; hubspot: boolean }>(
    "/clip-requests",
    // hubspot: false is also the API's default; sent explicitly so a change
    // to that default can never put demo requests into the real CRM.
    { method: "POST", body: { ...body, hubspot: false } },
  );
}

/**
 * Is anything publishing to this path right now? MediaMTX answers 404 for
 * a path with no publisher, so the playlist itself is the live check.
 */
export async function probeHls(slug: string): Promise<HlsProbe> {
  try {
    const res = await fetch(
      new URL(`/${encodeURIComponent(slug)}/index.m3u8`, cloudConfig.hlsUrl),
      { cache: "no-store", signal: AbortSignal.timeout(4_000) },
    );
    await res.body?.cancel();
    return res.ok ? "live" : "no_stream";
  } catch (err) {
    // A timeout with the tunnel up usually means the muxer is still warming
    // up, but from here it is indistinguishable from "port not forwarded".
    return isUnreachable(err) ? "unreachable" : "no_stream";
  }
}
