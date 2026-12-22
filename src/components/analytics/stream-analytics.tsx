import { BarChart } from "@/components/charts/bar-chart";
import { fetchChannelDaily } from "@/lib/dacast-stats";
import { fetchUptime, livePct } from "@/lib/forecloud";
import { overlayClicksByDay } from "@/lib/analytics";
import type { Stream } from "@/lib/db/schema";

/**
 * The three Analytics sections for one stream. Async server components: the
 * page wraps each in <Suspense>, so a slow DaCast or ForeCloud answer holds
 * up only its own section.
 */

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">{children}</p>;
}

export async function ViewersSection({ stream, days, isAdmin }: { stream: Stream; days: string[]; isAdmin: boolean }) {
  const apiKey = process.env.DACAST_API_KEY;
  if (!apiKey) return <Notice>Viewer numbers aren&apos;t set up on this portal yet.</Notice>;
  if (!stream.dacastContentId)
    return (
      <Notice>
        {isAdmin
          ? "No DaCast channel id on this stream. Add it in Admin → Streams → Edit to see plays here."
          : "Viewer numbers aren't connected for this stream yet. ForeTV will set this up."}
      </Notice>
    );
  const daily = await fetchChannelDaily(apiKey, stream.dacastContentId, days).catch((e: unknown) => {
    console.error("stream analytics: DaCast:", e instanceof Error ? e.message : e);
    return null;
  });
  if (!daily)
    return <Notice>DaCast didn&apos;t answer just now, so viewer numbers are unavailable. Try again in a few minutes.</Notice>;
  const plays = daily.reduce((a, d) => a + d.plays, 0);
  const visitors = daily.reduce((a, d) => a + d.visitors, 0);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-8">
        <Stat label="Plays" value={plays.toLocaleString("en-US")} note="Someone pressed play" />
        <Stat label="Viewers" value={visitors.toLocaleString("en-US")} note="Unique per day, summed" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <h3 className="mb-1 text-sm font-medium">Plays per day</h3>
          <BarChart label="Plays per day" bars={daily.map((d) => ({ date: d.date, value: d.plays }))} />
        </div>
        <div>
          <h3 className="mb-1 text-sm font-medium">Viewers per day</h3>
          <BarChart label="Unique viewers per day" bars={daily.map((d) => ({ date: d.date, value: d.visitors }))} />
        </div>
      </div>
    </div>
  );
}

export async function ClicksSection({ streamId, days, timeZone }: { streamId: string; days: string[]; timeZone: string }) {
  const series = await overlayClicksByDay(streamId, days, timeZone);
  if (series.length === 0) return <Notice>No graphics on this stream yet.</Notice>;
  const total = series.reduce((a, s) => a + s.total, 0);
  const perDay = days.map((date, i) => ({ date, value: series.reduce((a, s) => a + s.byDay[i]!, 0) }));
  return (
    <div className="space-y-4">
      <Stat label="Clicks" value={total.toLocaleString("en-US")} note="On linked graphics, from the fore.tv player" />
      <div>
        <h3 className="mb-1 text-sm font-medium">All graphics, per day</h3>
        <BarChart label="Graphic clicks per day, all graphics" bars={perDay} />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">Clicks per graphic</caption>
          <thead>
            <tr className="text-left text-muted-foreground">
              <th scope="col" className="py-2 font-medium">Graphic</th>
              <th scope="col" className="py-2 text-right font-medium">Clicks</th>
              <th scope="col" className="w-1/2 py-2 pl-4 font-medium">Per day</th>
            </tr>
          </thead>
          <tbody>
            {series.map((s) => (
              <tr key={s.overlayId} className="border-t align-middle">
                <th scope="row" className="py-2 text-left font-normal">{s.name}</th>
                <td className="py-2 text-right tabular-nums">{s.total.toLocaleString("en-US")}</td>
                <td className="py-2 pl-4">
                  <Spark values={s.byDay} label={`${s.name}: clicks per day`} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Tiny per-graphic bars; the exact numbers are in the row's total and the chart above. */
function Spark({ values, label }: { values: number[]; label: string }) {
  const max = Math.max(1, ...values);
  const w = 4;
  const gap = 2;
  return (
    <svg viewBox={`0 0 ${values.length * (w + gap)} 20`} className="h-5 w-full max-w-xs" role="img" aria-label={`${label}: ${values.join(", ")}`} preserveAspectRatio="none">
      {values.map((v, i) => {
        const h = v > 0 ? Math.max(2, (v / max) * 20) : 0;
        return <rect key={i} x={i * (w + gap)} y={20 - h} width={w} height={h} rx={1} className="fill-primary/80" />;
      })}
      <line x1={0} x2={values.length * (w + gap)} y1={19.5} y2={19.5} className="stroke-border" strokeWidth={1} />
    </svg>
  );
}

export async function UptimeSection({ stream, days }: { stream: Stream; days: string[] }) {
  const result = await fetchUptime(stream.forecloudSlug, days.length);
  if (result.state === "not-connected") return <Notice>This stream isn&apos;t on ForeCloud, so on-air time isn&apos;t tracked.</Notice>;
  if (result.state === "unsupported")
    return <Notice>This camera&apos;s ForeCloud doesn&apos;t report on-air time yet. It will appear here after its next update.</Notice>;
  if (result.state === "error") {
    console.error("stream analytics: uptime:", result.error);
    return <Notice>ForeCloud didn&apos;t answer just now, so on-air time is unavailable.</Notice>;
  }
  const byDate = new Map(result.uptime.days.map((d) => [d.date, d]));
  const bars = days.map((date) => {
    const d = byDate.get(date);
    const pct = d ? livePct(d) : null;
    return {
      date,
      value: pct,
      detail: d ? `${hours(d.programSeconds)} live of ${hours(d.programSeconds + d.slateSeconds)} open` : undefined,
    };
  });
  const program = result.uptime.days.reduce((a, d) => a + d.programSeconds, 0);
  const slate = result.uptime.days.reduce((a, d) => a + d.slateSeconds, 0);
  const overall = livePct({ programSeconds: program, slateSeconds: slate });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-8">
        <Stat label="Live, share of open hours" value={overall === null ? "—" : `${overall}%`} note="The rest showed the “camera reconnecting” slate" />
        <Stat label="Hours live" value={hours(program)} note={`Days in ${result.uptime.timezone}`} />
      </div>
      <div>
        <h3 className="mb-1 text-sm font-medium">Live % of open hours, per day</h3>
        <BarChart label="Live percentage of open hours per day" bars={bars} unit="percent" max={100} />
      </div>
    </div>
  );
}

function hours(seconds: number): string {
  return `${Math.round((seconds / 3600) * 10) / 10} h`;
}
