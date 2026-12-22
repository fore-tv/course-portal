"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { parseScheduleUpdate, type Schedule, type ScheduleMode, type ScheduleUpdate } from "@/lib/schedule";
import { cn } from "@/lib/utils";

const MODES: { value: ScheduleMode; label: string; help: string }[] = [
  { value: "auto", label: "Auto", help: "On air during the hours below, off outside them." },
  { value: "on", label: "Force on", help: "On air now, whatever the hours, until set back to Auto." },
  { value: "off", label: "Force off", help: "Off air now, whatever the hours, until set back to Auto." },
];

type State =
  | { kind: "loading" }
  | { kind: "ready"; schedule: Schedule }
  | { kind: "unsupported"; message: string }
  | { kind: "error"; message: string };

/**
 * The camera's streaming hours and on/off override, read from ForeCloud
 * through the course-scoped proxy. Everyone who can see the stream sees
 * them; admins and course managers can change them (the server checks too).
 */
export function ScheduleControls({ streamId, canEdit }: { streamId: string; canEdit: boolean }) {
  const api = `/api/streams/${encodeURIComponent(streamId)}/forecloud/schedule`;
  const [state, setState] = useState<State>({ kind: "loading" });
  const [openTime, setOpenTime] = useState("");
  const [closeTime, setCloseTime] = useState("");
  const [busy, setBusy] = useState(false);

  function show(schedule: Schedule) {
    setState({ kind: "ready", schedule });
    setOpenTime(schedule.openTime);
    setCloseTime(schedule.closeTime);
  }

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch(api, { cache: "no-store" });
        const body = await res.json().catch(() => ({}));
        if (!alive) return;
        if (res.ok) show(body as Schedule);
        else if (res.status === 404) setState({ kind: "unsupported", message: body.error ?? "Not available for this camera yet." });
        else setState({ kind: "error", message: body.error ?? `HTTP ${res.status}` });
      } catch (e) {
        if (alive) setState({ kind: "error", message: (e as Error).message });
      }
    })();
    return () => {
      alive = false;
    };
  }, [api]);

  async function send(update: ScheduleUpdate, success: string) {
    const parsed = parseScheduleUpdate(update);
    if (!parsed.ok) return void toast.error(parsed.error);
    setBusy(true);
    try {
      const res = await fetch(api, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.value),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return void toast.error(body.error ?? "Couldn't save");
      show(body as Schedule);
      toast.success(success);
    } catch {
      toast.error("Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  function setMode(mode: ScheduleMode) {
    if (state.kind !== "ready" || mode === state.schedule.mode) return;
    if (mode === "off" && !confirm("Take the stream off air now? It stays off until you set it back to Auto.")) return;
    if (mode === "on" && !confirm("Put the stream on air now, outside its hours? It stays on until you set it back to Auto.")) return;
    void send({ mode }, mode === "auto" ? "Back to the normal hours." : mode === "on" ? "Forced on." : "Forced off.");
  }

  if (state.kind === "loading") return <p className="text-sm text-muted-foreground">Loading hours…</p>;
  if (state.kind !== "ready")
    return (
      <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
        {state.kind === "unsupported" ? state.message : `Hours are unavailable right now (${state.message}).`}
      </p>
    );

  const s = state.schedule;
  const dirty = openTime !== s.openTime || closeTime !== s.closeTime;
  return (
    <Card>
      <CardContent className="space-y-5 p-4">
        <fieldset className="space-y-2" disabled={!canEdit || busy}>
          <legend className="text-sm font-medium">On air</legend>
          <div role="radiogroup" aria-label="On air mode" className="inline-flex rounded-lg border p-1">
            {MODES.map((m) => (
              <button
                key={m.value}
                type="button"
                role="radio"
                aria-checked={s.mode === m.value}
                onClick={() => setMode(m.value)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm disabled:cursor-not-allowed",
                  s.mode === m.value
                    ? m.value === "off"
                      ? "bg-destructive text-white"
                      : "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted",
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{MODES.find((m) => m.value === s.mode)?.help}</p>
        </fieldset>

        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void send({ openTime, closeTime }, "Hours saved.");
          }}
        >
          <fieldset disabled={!canEdit || busy} className="space-y-2">
            <legend className="text-sm font-medium">Hours ({s.timezone})</legend>
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <Label htmlFor="sched-open">Opens</Label>
                <Input id="sched-open" type="time" step={60} required value={openTime} onChange={(e) => setOpenTime(e.target.value)} className="w-32" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sched-close">Closes</Label>
                <Input id="sched-close" type="time" step={60} required value={closeTime} onChange={(e) => setCloseTime(e.target.value)} className="w-32" />
              </div>
              {canEdit && (
                <Button type="submit" disabled={!dirty || busy}>
                  {busy ? "Saving…" : "Save hours"}
                </Button>
              )}
            </div>
          </fieldset>
          <p className="text-xs text-muted-foreground">
            {s.source === "override" && s.updatedAt
              ? `Set from the portal ${new Date(s.updatedAt).toLocaleString("en-US", { timeZone: s.timezone, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}.`
              : "ForeCloud's default hours."}
            {!canEdit && " Ask your course manager or ForeTV to change them."}
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
