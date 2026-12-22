"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { overlayPositionEnum, type OverlayPosition } from "@/lib/overlay-positions";
import { OVERLAY_POSITION_LABELS, parseLinkUrl } from "@/lib/overlays";
import { placeGraphic } from "@/lib/overlay-placement";
import type { RefreshResult } from "@/lib/forecloud";

export type Overlay = {
  id: string;
  name: string;
  imageUrl: string;
  position: OverlayPosition;
  widthPct: number;
  opacity: number;
  enabled: boolean;
  sortOrder: number;
  linkUrl: string | null;
};

type Status = { mode: "program" | "slate" | "off"; healthy: boolean } | null;

const PREVIEW_MS = 5_000;
const SAVE_DEBOUNCE_MS = 400;

const MODE_LABEL: Record<NonNullable<Status>["mode"], string> = {
  program: "Live",
  slate: "Camera down · slate on air",
  off: "Off (outside hours)",
};

function reportRefresh(refresh: RefreshResult | null | undefined) {
  if (!refresh || refresh.state === "not-connected") return;
  if (refresh.state === "on-air") toast.success("On air.");
  else toast.warning("Saved. It will appear on the stream within 5 minutes.");
}

export function OverlaysEditor({
  streamId,
  connected,
  initial,
}: {
  streamId: string;
  connected: boolean;
  initial: Overlay[];
}) {
  const [overlays, setOverlays] = useState(initial);
  const [tick, setTick] = useState(0);
  const [status, setStatus] = useState<Status>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const api = `/api/streams/${streamId}`;

  // Live preview: re-fetch the camera frame and the graphics layer together.
  useEffect(() => {
    if (!connected) return;
    let alive = true;
    const poll = async () => {
      try {
        const res = await fetch(`${api}/forecloud/status`, { cache: "no-store" });
        const body = await res.json();
        if (!alive) return;
        if (res.ok) {
          setStatus({ mode: body.mode, healthy: body.healthy });
          setStatusError(null);
        } else {
          setStatus(null);
          setStatusError(body.error ?? `HTTP ${res.status}`);
        }
      } catch (e) {
        if (alive) setStatusError((e as Error).message);
      }
      if (alive) setTick((t) => t + 1);
    };
    void poll();
    const t = setInterval(poll, PREVIEW_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [api, connected]);

  async function save(id: string, patch: Partial<Overlay>): Promise<boolean> {
    const res = await fetch(`${api}/overlays/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "Failed to save");
      return false;
    }
    reportRefresh(data.refresh);
    setTick((t) => t + 1);
    return true;
  }

  async function saveLink(o: Overlay, raw: string) {
    const parsed = parseLinkUrl(raw);
    if (!parsed.ok) {
      toast.error(parsed.error);
      return false;
    }
    if (parsed.value === o.linkUrl) return true;
    if (!(await save(o.id, { linkUrl: parsed.value }))) return false;
    setOverlays((list) => list.map((x) => (x.id === o.id ? { ...x, linkUrl: parsed.value } : x)));
    toast.success(parsed.value ? "Link saved." : "Link removed.");
    return true;
  }

  /** Updates the screen at once; saves after the slider stops moving. */
  function change(id: string, patch: Partial<Overlay>, debounce = false) {
    setOverlays((list) => list.map((o) => (o.id === id ? { ...o, ...patch } : o)));
    const pending = timers.current.get(id);
    if (pending) clearTimeout(pending);
    if (!debounce) {
      void save(id, patch);
      return;
    }
    timers.current.set(
      id,
      setTimeout(() => {
        timers.current.delete(id);
        void save(id, patch);
      }, SAVE_DEBOUNCE_MS),
    );
  }

  /** Swaps draw order with a neighbour; renumbers so ties can't happen. */
  async function move(index: number, by: -1 | 1) {
    const next = [...overlays];
    const j = index + by;
    if (j < 0 || j >= next.length) return;
    [next[index], next[j]] = [next[j]!, next[index]!];
    const renumbered = next.map((o, i) => ({ ...o, sortOrder: i }));
    setOverlays(renumbered);
    const changed = renumbered.filter((o, i) => overlays[i]?.id !== o.id || overlays[i]?.sortOrder !== i);
    // One at a time: each PATCH refreshes ForeCloud, and only the last one
    // sees the finished order.
    for (const o of changed) await save(o.id, { sortOrder: o.sortOrder });
  }

  async function remove(o: Overlay) {
    if (!confirm(`Delete "${o.name}"?${o.enabled ? " It comes off the stream now." : ""}`)) return;
    const res = await fetch(`${api}/overlays/${o.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "Failed to delete");
      return;
    }
    setOverlays((list) => list.filter((x) => x.id !== o.id));
    reportRefresh(data.refresh);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">{connected ? "On the stream now" : "Layout preview"}</h2>
          {connected ? (
            status ? (
              <Badge variant={status.mode === "program" && status.healthy ? "default" : "secondary"}>
                {MODE_LABEL[status.mode] ?? status.mode}
              </Badge>
            ) : (
              <Badge variant="secondary">{statusError ? "Status unavailable" : "Connecting…"}</Badge>
            )
          ) : (
            <Badge variant="secondary">Preview only</Badge>
          )}
        </div>
        {connected ? (
          <LivePreview api={api} tick={tick} />
        ) : (
          <LayoutPreview overlays={overlays} />
        )}
        <p className="text-xs text-muted-foreground">
          {connected
            ? "What viewers see, refreshed every few seconds."
            : "Approximate placement on a 16:9 frame. The live preview appears here once this stream is connected."}
          {statusError && ` (${statusError})`}
        </p>
      </div>

      <div className="space-y-4">
        <AddOverlay api={api} onAdded={(o) => setOverlays((list) => [...list, o])} />
        {overlays.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No graphics yet.</p>
        ) : (
          overlays.map((o, i) => (
            <Card key={o.id}>
              <CardContent className="space-y-3 p-4">
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element -- Blob URL, any size */}
                  <img src={o.imageUrl} alt="" className="h-10 w-16 rounded border bg-muted object-contain" />
                  <span className="flex-1 truncate font-medium">{o.name}</span>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={o.enabled}
                      onChange={(e) => change(o.id, { enabled: e.target.checked })}
                      className="rounded border-border"
                    />
                    On air
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2 space-y-1">
                    <Label htmlFor={`pos-${o.id}`}>Position</Label>
                    <select
                      id={`pos-${o.id}`}
                      value={o.position}
                      onChange={(e) => change(o.id, { position: e.target.value as OverlayPosition })}
                      className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                    >
                      {overlayPositionEnum.map((p) => (
                        <option key={p} value={p}>
                          {OVERLAY_POSITION_LABELS[p]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`w-${o.id}`}>Size · {o.widthPct}%</Label>
                    <input
                      id={`w-${o.id}`}
                      type="range"
                      min={5}
                      max={100}
                      value={o.widthPct}
                      onChange={(e) => change(o.id, { widthPct: Number(e.target.value) }, true)}
                      className="w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`op-${o.id}`}>Opacity · {o.opacity}%</Label>
                    <input
                      id={`op-${o.id}`}
                      type="range"
                      min={10}
                      max={100}
                      value={o.opacity}
                      onChange={(e) => change(o.id, { opacity: Number(e.target.value) }, true)}
                      className="w-full"
                    />
                  </div>
                </div>
                <LinkField overlay={o} onSave={(raw) => saveLink(o, raw)} />
                <div className="flex justify-end gap-1">
                  <Button variant="ghost" size="icon" disabled={i === 0} onClick={() => move(i, -1)} title="Draw below">
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={i === overlays.length - 1}
                    onClick={() => move(i, 1)}
                    title="Draw above"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive hover:text-destructive"
                    onClick={() => remove(o)}
                    title="Delete"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}

/**
 * Optional click-through link. Viewers of the fore.tv player can click the
 * graphic; clicks are counted on the stream's Analytics page. Saved on blur
 * or Enter.
 */
function LinkField({ overlay, onSave }: { overlay: Overlay; onSave: (raw: string) => Promise<boolean> }) {
  const [value, setValue] = useState(overlay.linkUrl ?? "");
  const [invalid, setInvalid] = useState(false);
  const id = `link-${overlay.id}`;
  const commit = async () => {
    if (value.trim() === (overlay.linkUrl ?? "")) return setInvalid(false);
    setInvalid(!(await onSave(value)));
  };
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>Link when clicked (optional)</Label>
      <Input
        id={id}
        type="url"
        inputMode="url"
        placeholder="https://sponsor.example.com"
        value={value}
        aria-invalid={invalid || undefined}
        aria-describedby={`${id}-hint`}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => void commit()}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            void commit();
          }
        }}
      />
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        https only. Viewers on fore.tv can click the graphic to open it; clicks show on Analytics.
      </p>
    </div>
  );
}

/** ForeCloud's camera frame with its graphics layer on top: what viewers see. */
function LivePreview({ api, tick }: { api: string; tick: number }) {
  return (
    <div className="relative aspect-video overflow-hidden rounded-lg border bg-black">
      {/* eslint-disable-next-line @next/next/no-img-element -- proxied live frame */}
      <img src={`${api}/forecloud/snapshot?t=${tick}`} alt="Camera" className="absolute inset-0 h-full w-full object-cover" />
      {/* eslint-disable-next-line @next/next/no-img-element -- proxied live overlay */}
      <img src={`${api}/forecloud/overlay?t=${tick}`} alt="" className="absolute inset-0 h-full w-full" />
    </div>
  );
}

/** Approximate frame with the enabled graphics where ForeCloud would draw them. */
function LayoutPreview({ overlays }: { overlays: Overlay[] }) {
  return (
    <div className="relative aspect-video overflow-hidden rounded-lg border bg-gradient-to-b from-sky-200 to-green-700">
      {overlays
        .filter((o) => o.enabled)
        .map((o) => (
          <PlacedGraphic key={o.id} overlay={o} />
        ))}
    </div>
  );
}

/**
 * One graphic, placed by ForeCloud's own rule (src/lib/overlay-placement.ts).
 * The rule needs the image's natural size, so it's hidden until loaded.
 */
function PlacedGraphic({ overlay: o }: { overlay: Overlay }) {
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const p = natural ? placeGraphic(o.position, o.widthPct, natural.w, natural.h) : null;
  const style: React.CSSProperties = p
    ? {
        position: "absolute",
        left: `${p.leftPct}%`,
        top: `${p.topPct}%`,
        width: `${p.widthPct}%`,
        height: `${p.heightPct}%`,
        opacity: o.opacity / 100,
      }
    : { position: "absolute", visibility: "hidden" };
  return (
    // eslint-disable-next-line @next/next/no-img-element -- Blob URL, any size
    <img
      src={o.imageUrl}
      alt=""
      style={style}
      onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
    />
  );
}

function AddOverlay({ api, onAdded }: { api: string; onAdded: (o: Overlay) => void }) {
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const up = await fetch("/api/upload", { method: "POST", body: form });
      const upData = await up.json();
      if (!up.ok) {
        toast.error(upData.error ?? "Upload failed");
        return;
      }
      const res = await fetch(`${api}/overlays`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() || file.name, imageUrl: upData.url }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to add");
        return;
      }
      onAdded(data.overlay);
      toast.success("Added. Turn on “On air” when it's placed.");
      setName("");
      setFile(null);
      if (input.current) input.current.value = "";
    } catch {
      toast.error("Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardContent className="p-4">
        <form onSubmit={submit} className="space-y-3">
          <h2 className="font-semibold">Add a graphic</h2>
          <div className="space-y-1">
            <Label htmlFor="ov-name">Name</Label>
            <Input id="ov-name" placeholder="Club logo" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="ov-file">Image (PNG with transparency works best; JPG, WebP; up to 10 MB)</Label>
            <Input
              id="ov-file"
              ref={input}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </div>
          <Button type="submit" disabled={!file || busy}>
            <Upload className="mr-2 h-4 w-4" />
            {busy ? "Uploading…" : "Upload"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
