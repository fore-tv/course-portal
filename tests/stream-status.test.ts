import assert from "node:assert/strict";
import { test } from "node:test";
import { describeStreamStatus, parseStreamStatus } from "@/lib/stream-status";

test("a missed or malformed status never advertises a stale live stream", () => {
  const status = parseStreamStatus({ mode: "program", healthy: true });
  assert.ok(status);
  assert.equal(describeStreamStatus({ kind: "current", status }).label, "Live");
  assert.equal(parseStreamStatus({ mode: "program", healthy: "true" }), null);
  assert.equal(describeStreamStatus({ kind: "unavailable" }).label, "Status unavailable");
});

test("only a healthy slate tells the course that the right-back screen is visible", () => {
  const slate = parseStreamStatus({ mode: "slate", healthy: true });
  assert.ok(slate);
  assert.equal(describeStreamStatus({ kind: "current", status: slate }).label, "Camera reconnecting");
  const stopped = describeStreamStatus({ kind: "current", status: { ...slate, healthy: false } });
  assert.equal(stopped.label, "Stream interrupted");
  assert.equal(stopped.detail, undefined);
});

test("an open course starts up, and a closed course is off air", () => {
  const off = parseStreamStatus({ mode: "off", healthy: true, open: false, hours: "07:00-18:00 America/New_York" });
  assert.ok(off);
  assert.equal(describeStreamStatus({ kind: "current", status: off }).detail, "Outside streaming hours (07:00–18:00)");
  assert.equal(describeStreamStatus({ kind: "current", status: { ...off, open: true } }).label, "Starting up");
});
