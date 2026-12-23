import assert from "node:assert/strict";
import { before, beforeEach, mock, test } from "node:test";
import type { StreamInput } from "@/lib/streams";

mock.module("server-only", {});

let withDefaultPlayer: typeof import("@/lib/default-player").withDefaultPlayer;
let answer: () => Promise<Response>;
const fetched: string[] = [];

const input: StreamInput = {
  name: "Hole 9",
  description: null,
  courseId: null,
  playerUrl: null,
  forecloudSlug: "test-cam",
  dacastContentId: null,
  isActive: true,
};

before(async () => {
  mock.method(globalThis, "fetch", async (url: string) => {
    fetched.push(url);
    return answer();
  });
  ({ withDefaultPlayer } = await import("@/lib/default-player"));
});

beforeEach(() => {
  process.env.FORECLOUD_URL = "https://forecloud.example.test/";
  fetched.length = 0;
  answer = async () => new Response("#EXTM3U\n");
});

test("a ForeCloud camera with no player URL gets its own video", async () => {
  const url = "https://forecloud.example.test/test-cam-out/index.m3u8";
  assert.equal((await withDefaultPlayer(input)).playerUrl, url);
  assert.deepEqual(fetched, [url]);
});

test("a typed player URL is kept, and a stream not on ForeCloud stays blank", async () => {
  const playerUrl = "https://iframe.dacast.com/live/a/b";
  assert.equal((await withDefaultPlayer({ ...input, playerUrl })).playerUrl, playerUrl);
  assert.equal((await withDefaultPlayer({ ...input, forecloudSlug: null })).playerUrl, null);
  assert.deepEqual(fetched, []);
});

test("no video, an unreachable ForeCloud or no ForeCloud leaves the player blank", async () => {
  answer = async () => new Response("", { status: 404 });
  assert.equal((await withDefaultPlayer(input)).playerUrl, null);
  answer = async () => new Response("<html>");
  assert.equal((await withDefaultPlayer(input)).playerUrl, null);
  answer = async () => {
    throw new Error("down");
  };
  assert.equal((await withDefaultPlayer(input)).playerUrl, null);
  delete process.env.FORECLOUD_URL;
  assert.equal((await withDefaultPlayer(input)).playerUrl, null);
});
