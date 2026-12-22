import assert from "node:assert/strict";
import { before, mock, test } from "node:test";
import { dacastIdFromPlayerUrl, dailyPlays, parseDacastContentId } from "@/lib/dacast-stats";
import { lastDays, parseRange } from "@/lib/analytics-days";
import { parseStreamInput } from "@/lib/streams";

mock.module("server-only", {});
let forecloud: typeof import("@/lib/forecloud");
before(async () => {
  forecloud = await import("@/lib/forecloud");
});

test("DaCast channel id comes from an iframe URL, never from HLS", () => {
  assert.equal(
    dacastIdFromPlayerUrl("https://iframe.dacast.com/live/72204f99-02ea/ccb4d5c3-9298-43da?autoplay=1"),
    "ccb4d5c3-9298-43da",
  );
  assert.equal(dacastIdFromPlayerUrl("https://example.dacast.com/live/stream.m3u8"), null);
  assert.equal(dacastIdFromPlayerUrl(null), null);
  assert.deepEqual(parseDacastContentId("  "), { ok: true, value: null });
  assert.deepEqual(parseDacastContentId("https://iframe.dacast.com/live/a/b-c"), { ok: true, value: "b-c" });
  assert.equal(parseDacastContentId("../channel").ok, false);
});

test("the stream form fills the DaCast id from the player URL unless one is given", () => {
  const base = { name: "Pinelands", playerUrl: "https://iframe.dacast.com/live/acct/chan-1" };
  const fromPlayer = parseStreamInput(base);
  assert.ok(fromPlayer.ok && fromPlayer.value.dacastContentId === "chan-1");
  const explicit = parseStreamInput({ ...base, playerUrl: "https://cdn.example/live.m3u8", dacastContentId: "chan-2" });
  assert.ok(explicit.ok && explicit.value.dacastContentId === "chan-2");
  const none = parseStreamInput({ ...base, playerUrl: "https://cdn.example/live.m3u8" });
  assert.ok(none.ok && none.value.dacastContentId === null);
});

test("daily plays fill every requested day and ignore the rest", () => {
  const days = ["2026-12-01", "2026-12-02", "2026-12-03"];
  assert.deepEqual(
    dailyPlays(
      { data: [
        { datetime: "2026-12-01 00:00:00", hits: 5, visitors: 4 },
        { datetime: "2026-12-03 00:00:00", hits: -1, visitors: 2 },
        { datetime: "2026-11-30 00:00:00", hits: 99, visitors: 99 },
      ] },
      days,
    ),
    [
      { date: "2026-12-01", plays: 5, visitors: 4 },
      { date: "2026-12-02", plays: 0, visitors: 0 },
      { date: "2026-12-03", plays: 0, visitors: 2 },
    ],
  );
});

test("analytics days are calendar days in the course's time zone", () => {
  // 03:00 UTC on Dec 6 is still Dec 5 in New York.
  assert.deepEqual(lastDays(3, "America/New_York", new Date("2026-12-06T03:00:00Z")), ["2026-12-03", "2026-12-04", "2026-12-05"]);
  assert.deepEqual(lastDays(2, "UTC", new Date("2026-03-01T12:00:00Z")), ["2026-02-28", "2026-03-01"]);
  assert.equal(parseRange("30"), 30);
  assert.equal(parseRange("9999"), 14);
});

test("uptime: shape checked, live % of open hours, days clamped to 31", () => {
  const { clampUptimeDays, livePct, parseUptime } = forecloud;
  assert.equal(parseUptime({ days: [] }), null);
  assert.equal(parseUptime({ timezone: "UTC", days: [{ date: "12/01/2026" }] }), null);
  const u = parseUptime({
    timezone: "America/New_York",
    days: [{ date: "2026-12-01", programSeconds: 27000, slateSeconds: 5400, offSeconds: 54000 }, { date: "2026-12-02", programSeconds: "x" }],
  });
  assert.deepEqual(u?.days[1], { date: "2026-12-02", programSeconds: 0, slateSeconds: 0, offSeconds: 0 });
  assert.equal(livePct(u!.days[0]!), 83.3);
  assert.equal(livePct(u!.days[1]!), null);
  assert.equal(clampUptimeDays("90"), 31);
  assert.equal(clampUptimeDays("0"), 1);
  assert.equal(clampUptimeDays("abc"), 14);
});
