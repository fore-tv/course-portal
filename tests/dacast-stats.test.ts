import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchChannelDaily, fetchPublicStats, isTestChannel, summarize } from "@/lib/dacast-stats";

const now = new Date("2026-12-05T20:00:00Z");

test("plays add up across channels, and test channels never count", () => {
  const stats = summarize(
    [
      {
        channel: { id: 1, title: "Lang Farm Driving Range" },
        body: [
          { datetime: "2026-04-01 00:00:00", hits: 100, visitors: 80 },
          { datetime: "2026-05-01 00:00:00", hits: 50, visitors: 40 },
        ],
      },
      { channel: { id: 2, title: "Pinelands" }, body: { data: [{ datetime: "2026-10-01 00:00:00", hits: 7, visitors: 7 }] } },
      { channel: { id: 3, title: "Forecloud Test" }, body: [{ datetime: "2026-03-01 00:00:00", hits: 999, visitors: 999 }] },
      { channel: { id: 4, title: "9th Green" }, body: [] },
    ],
    now,
  );
  assert.equal(stats.plays, 157);
  assert.equal(stats.viewers, 127);
  assert.equal(stats.channels, 2);
  assert.equal(stats.since, "2026-04");
  assert.equal(stats.updatedAt, now.toISOString());
});

test("junk in DaCast's answer can't inflate or break the total", () => {
  const stats = summarize(
    [{ channel: { id: 1, title: "Course" }, body: [{ hits: -5 }, { hits: Number.NaN }, { hits: "12" as unknown as number }, { hits: 3.9 }] }],
    now,
  );
  assert.equal(stats.plays, 3);
  assert.equal(stats.since, null);
  assert.equal(summarize([{ channel: { id: 1 }, body: null }], now).plays, 0);
});

test("only channels named as tests are skipped", () => {
  assert.ok(isTestChannel({ id: 1, title: "testing" }));
  assert.ok(isTestChannel({ id: 1, title: "Forecloud Test" }));
  assert.ok(!isTestChannel({ id: 1, title: "Live streaming channel 1" }));
  assert.ok(!isTestChannel({ id: 1, title: "Contest Day Pro-Am" }));
});

test("both analytics queries include the last day across a UTC year boundary", async (t) => {
  const queries: URL[] = [];
  t.mock.method(globalThis, "fetch", async (input: string | URL) => {
    const url = new URL(input);
    if (url.pathname === "/v2/channel") return Response.json([{ id: "course" }]);
    queries.push(url);
    return Response.json([{ datetime: "2026-12-31 17:00:00", hits: 4, visitors: 9 }]);
  });
  const total = await fetchPublicStats("mock", new Date("2026-12-31T18:00:00Z"));
  const daily = await fetchChannelDaily("mock", "course", ["2026-12-31"]);
  assert.equal(total.plays, 4);
  assert.equal(daily[0]?.plays, 4);
  assert.deepEqual(queries.map((url) => url.searchParams.get("enddate")), ["2027-01-01", "2027-01-01"]);
});
