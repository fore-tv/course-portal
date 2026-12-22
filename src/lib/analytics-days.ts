/** Pure date helpers for Analytics. No imports, so client components and tests can use them. */

export const ANALYTICS_RANGES = [7, 14, 30] as const;

export function parseRange(raw: unknown): number {
  const n = Number(Array.isArray(raw) ? raw[0] : raw);
  return (ANALYTICS_RANGES as readonly number[]).includes(n) ? n : 14;
}

/** The calendar date (YYYY-MM-DD) of `at` in `timeZone`. */
export function dateIn(timeZone: string, at: Date): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/** The last `n` calendar days in `timeZone`, oldest first, ending today. */
export function lastDays(n: number, timeZone: string, now: Date = new Date()): string[] {
  const today = dateIn(timeZone, now);
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(new Date(Date.UTC(y, m - 1, d - i)).toISOString().slice(0, 10));
  return out;
}

/** "Dec 5" for a YYYY-MM-DD. */
export function shortDate(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}
