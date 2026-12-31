import assert from "node:assert/strict";
import { test } from "node:test";
import { axisOf, inRows, percent, spaceFor } from "../../lib/timeline";

const at = (time: string) => `2026-12-31T${time}:00Z`, trip = (a: string, b: string) => ({ start: at(a), end: at(b) });
const clocks = (t: number[]) => t.map((x) => new Date(x).toISOString().slice(11, 16));

test("badges that would cover each other go to another row", () => {
  const w = (...m: number[]) => m.map((x) => ({ at: x, width: 5 }));
  assert.deepEqual(inRows(w(3, 9, 21), 3), [0, 0, 0]);
  assert.deepEqual(inRows(w(3, 5, 6, 7, 12), 3), [0, 1, 2, -1, 0]);
  assert.deepEqual(inRows(w(4, 9), 1), [0, 0]);   // touching is fine
  assert.deepEqual(inRows([], 3), []);
});
test("the scale covers all trips and has a few round times", () => {
  const a = axisOf([trip("17:15", "18:26"), trip("17:32", "18:43")])!;
  assert.deepEqual(clocks([a.from, a.to]), ["17:15", "18:43"]);
  assert.deepEqual(clocks(a.ticks), ["17:30", "18:00", "18:30"]);
  assert.ok(axisOf([trip("00:01", "23:59")])!.ticks.length <= 4);
  assert.deepEqual(clocks(axisOf([trip("10:01", "10:08")])!.ticks), ["10:05"]);
  assert.equal(axisOf([]), null); assert.equal(axisOf([trip("10:00", "10:00")]), null);
});
test("a place on the scale never falls outside it", () => {
  const a = axisOf([trip("10:00", "11:00")])!;
  assert.equal(percent(a, Date.parse(at("10:30"))), 50);
  assert.equal(percent(a, Date.parse(at("09:00"))), 0); assert.equal(percent(a, Date.parse(at("15:00"))), 100);
});
test("a longer wait takes more space, up to a limit", () => {
  assert.equal(spaceFor(0), 0); assert.equal(spaceFor(3), 0);
  assert.ok(spaceFor(6) < spaceFor(12)); assert.equal(spaceFor(300), 4); assert.equal(spaceFor(-2), 0);
});
