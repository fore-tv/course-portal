import assert from "node:assert/strict";
import { before, beforeEach, mock, test } from "node:test";
import { overlayClicks } from "@/lib/db/schema";
import { parseLinkUrl, parseOverlayInput } from "@/lib/overlays";
import { cleanSrc, clickBase, createClickLimiter, referrerHost, toPublicOverlays } from "@/lib/overlay-clicks";

// A query builder stand-in: every chained call returns the chain, and awaiting
// it yields the next queued result.
const results: unknown[][] = [];
const inserts: Array<{ table: unknown; values: unknown }> = [];
function chain(): unknown {
  const c: Record<string, unknown> = {};
  for (const m of ["from", "where", "orderBy", "innerJoin", "leftJoin", "groupBy", "limit"]) c[m] = () => c;
  c.then = (resolve: (v: unknown) => void) => resolve(results.shift() ?? []);
  return c;
}
mock.module("server-only", {});
mock.module("@/lib/db", {
  namedExports: {
    db: {
      select: () => chain(),
      insert: (table: unknown) => ({
        values: async (values: unknown) => {
          inserts.push({ table, values });
        },
      }),
    },
  },
});

let feed: typeof import("@/app/api/public/streams/[id]/overlays/route");
let redirect: typeof import("@/app/r/o/[overlayId]/route");
before(async () => {
  feed = await import("@/app/api/public/streams/[id]/overlays/route");
  redirect = await import("@/app/r/o/[overlayId]/route");
});
beforeEach(() => {
  results.length = 0;
  inserts.length = 0;
});
const params = <T>(value: T) => ({ params: Promise.resolve(value) });

test("links must be absolute https without credentials; blank clears", () => {
  assert.deepEqual(parseLinkUrl(""), { ok: true, value: null });
  assert.deepEqual(parseLinkUrl(null), { ok: true, value: null });
  assert.deepEqual(parseLinkUrl(" https://sponsor.example.com/deal?x=1 "), {
    ok: true,
    value: "https://sponsor.example.com/deal?x=1",
  });
  for (const bad of ["http://sponsor.example.com", "javascript:alert(1)", "//sponsor.example.com", "sponsor.example.com",
    "https://user:pw@sponsor.example.com", "data:text/html,hi", 42, `https://a.example/${"x".repeat(2100)}`]) {
    assert.equal(parseLinkUrl(bad).ok, false, String(bad).slice(0, 40));
  }
  assert.equal(parseOverlayInput({ linkUrl: "ftp://x.example" }, "update").ok, false);
  assert.deepEqual(parseOverlayInput({ linkUrl: "" }, "update"), { ok: true, value: { linkUrl: null } });
});

test("click links point at this portal over https (http only for local dev)", () => {
  assert.equal(clickBase("http://sponsors.fore.tv/api/public/streams/x/overlays"), "https://sponsors.fore.tv");
  assert.equal(clickBase("http://localhost:3100/api/x"), "http://localhost:3100");
  const out = toPublicOverlays(
    "s1",
    [
      { id: "a", name: "Logo", imageUrl: "https://blob.example/a.png", position: "top-right", widthPct: 20, opacity: 90, linkUrl: "https://sponsor.example" },
      { id: "b", name: "Bug", imageUrl: "https://blob.example/b.png", position: "bottom-left", widthPct: 10, opacity: 100, linkUrl: null },
    ],
    "https://sponsors.fore.tv",
  );
  assert.deepEqual(out, {
    streamId: "s1",
    overlays: [
      { id: "a", name: "Logo", imageUrl: "https://blob.example/a.png", position: "top-right", widthPct: 20, opacity: 90, clickUrl: "https://sponsors.fore.tv/r/o/a" },
      { id: "b", name: "Bug", imageUrl: "https://blob.example/b.png", position: "bottom-left", widthPct: 10, opacity: 100, clickUrl: null },
    ],
  });
});

test("only a slug of src and only the host of the referrer are kept", () => {
  assert.equal(cleanSrc("WWW-Livestreams"), "www-livestreams");
  assert.equal(cleanSrc("<script>"), null);
  assert.equal(cleanSrc(null), null);
  assert.equal(referrerHost("https://www.fore.tv/livestreams?email=a@b.c"), "www.fore.tv");
  assert.equal(referrerHost("not a url"), null);
  assert.equal(referrerHost("file:///etc/passwd"), null);
});

test("the click limiter caps each overlay per window", () => {
  const allow = createClickLimiter(2, 1000);
  assert.deepEqual([allow("a", 0), allow("a", 1), allow("a", 2), allow("b", 2), allow("a", 1000)], [true, true, false, true, true]);
});

test("public feed: 404 for an unknown or inactive stream, with CORS", async () => {
  results.push([]);
  const res = await feed.GET(new Request("https://sponsors.fore.tv/api/public/streams/x/overlays"), params({ id: "x" }));
  assert.equal(res.status, 404);
  assert.equal(res.headers.get("access-control-allow-origin"), "*");
});

test("public feed: exact contract, cached, CORS open", async () => {
  results.push([{ id: "s1" }], [
    { id: "a", name: "Logo", imageUrl: "https://blob.example/a.png", position: "top-right", widthPct: 20, opacity: 90, linkUrl: "https://sponsor.example" },
  ]);
  const res = await feed.GET(new Request("https://sponsors.fore.tv/api/public/streams/s1/overlays"), params({ id: "s1" }));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("access-control-allow-origin"), "*");
  assert.match(res.headers.get("cache-control") ?? "", /s-maxage=60/);
  const body = await res.json();
  assert.deepEqual(Object.keys(body), ["streamId", "overlays"]);
  assert.deepEqual(Object.keys(body.overlays[0]), ["id", "name", "imageUrl", "position", "widthPct", "opacity", "clickUrl"]);
  assert.equal(body.overlays[0].clickUrl, "https://sponsors.fore.tv/r/o/a");
  assert.ok(!JSON.stringify(body).includes("sponsor.example"), "the link target stays private");
});

test("redirect: 404 without a link, nothing recorded", async () => {
  results.push([{ streamId: "s1", linkUrl: null }]);
  const res = await redirect.GET(new Request("https://sponsors.fore.tv/r/o/a"), params({ overlayId: "a" }));
  assert.equal(res.status, 404);
  results.push([]);
  assert.equal((await redirect.GET(new Request("https://sponsors.fore.tv/r/o/zz"), params({ overlayId: "zz" }))).status, 404);
  assert.deepEqual(inserts, []);
});

test("redirect: records src and referrer host only, then 302s to the link", async () => {
  results.push([{ streamId: "s1", linkUrl: "https://sponsor.example/deal" }]);
  const res = await redirect.GET(
    new Request("https://sponsors.fore.tv/r/o/a?src=www", {
      headers: { referer: "https://www.fore.tv/livestreams/pinelands?utm=1", "x-forwarded-for": "203.0.113.9", cookie: "a=b" },
    }),
    params({ overlayId: "a" }),
  );
  assert.equal(res.status, 302);
  assert.equal(res.headers.get("location"), "https://sponsor.example/deal");
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.deepEqual(inserts, [
    { table: overlayClicks, values: { overlayId: "a", streamId: "s1", src: "www", referrerHost: "www.fore.tv" } },
  ]);
});

test("layout preview places graphics the way ForeCloud's placedGraphics does", async () => {
  const { placeGraphic } = await import("@/lib/overlay-placement");
  const px = (p: ReturnType<typeof placeGraphic>) => [p.leftPct * 19.2, p.topPct * 10.8, p.widthPct * 19.2, p.heightPct * 10.8].map((v) => Math.round(v));
  // Wide logo, 20% wide: 384x128 box-limited by width, against the top-right margin.
  assert.deepEqual(px(placeGraphic("top-right", 20, 600, 200)), [1920 - 384 - 36, 36, 384, 128]);
  // Tall graphic hits the 40% height cap: shrinks to fit (432 tall), stays on the right margin.
  assert.deepEqual(px(placeGraphic("bottom-right", 50, 300, 600)), [1920 - 216 - 36, 1080 - 432 - 36, 216, 432]);
  // Small images are enlarged to the box, like sharp's fit "inside".
  assert.deepEqual(px(placeGraphic("center", 10, 96, 32)), [864, 508, 192, 64]);
  // Full width can't sit beside the margin: pulled back inside the frame.
  assert.deepEqual(px(placeGraphic("top-left", 100, 1920, 100)), [0, 36, 1920, 100]);
});
