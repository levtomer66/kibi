import assert from "node:assert/strict";
import { test } from "node:test";
import { timeBetween } from "@/lib/ahead";
import { estimateArrival } from "@/lib/estimate";
import type { Past, TripDetails } from "@/lib/types";

const MIN = 60000, T = Date.parse("2026-12-31T10:00:00Z"), iso = (m: number) => new Date(T + m * MIN).toISOString();
/** Each pair: minutes after 10:00, metres from the beginning. */
const ride = (...seen: [number, number][]): Past[] =>
  seen.map(([m, along]) => ({ lat: 0, lon: 0, lineRef: "1", vehicle: "a", recordedAt: iso(m), scheduledStart: iso(0), ride: 1, along }));
const minutes = (rides: Past[][]) => { const t = timeBetween(rides, 1000, 3000); return t === undefined ? undefined : t / MIN; };

test("the way of an earlier bus is timed between its positions, in any order", () => {
  assert.equal(minutes([ride([0, 500], [2, 1500], [7, 2500], [9, 3500])]), 7);
  assert.equal(minutes([ride([9, 3500], [7, 2500], [2, 1500], [0, 500])]), 7);
});

test("the middle of the last four buses counts, not the older ones", () => {
  const bus = (start: number, took: number) => ride([start - 1, 900], [start, 1000], [start + took - 2, 2900], [start + took, 3000]);
  assert.equal(minutes([bus(-20, 30), bus(20, 5), bus(30, 6), bus(40, 8), bus(50, 20)]), 7);
  assert.equal(minutes([bus(0, 5), bus(20, 9), bus(40, 30)]), 9);
});

test("a ride that cannot be trusted does not count", () => {
  assert.equal(minutes([]), undefined);
  assert.equal(minutes([ride([0, 500], [2, 1500])]), undefined, "did not get there yet");
  assert.equal(minutes([ride([0, 500], [5, 1500], [7, 2500], [9, 3500])]), undefined, "silent for too long");
  assert.equal(minutes([ride([0, 500], [2, 1500], [3, 1200], [7, 2500], [9, 3500])]), undefined, "jumped back");
  assert.equal(minutes([ride([0, 500], [2, 1500], [7, 2500], [9, 3500]).map((p, i) => ({ ...p, vehicle: String(i % 2) }))]), undefined, "two buses");
  assert.equal(minutes([ride([0, 500], [2, 1500], [7, 2500], [9, 3500]).map((p) => ({ ...p, along: undefined }))]), undefined, "no distance");
});

test("with buses ahead the range follows them, and is narrower", () => {
  const lon = (m: number) => m / 111320;
  const trip: TripDetails = { id: "", lineRef: "1", start: iso(0), path: [0, 2000, 6000, 8000].map((m) => [lon(m), 0]),
    stops: [0, 2000, 6000, 8000].map((m, i) => ({ id: String(i), name: "", lat: 0, lon: lon(m), arrival: iso([0, 5, 15, 20][i]), departure: iso([0, 5, 15, 20][i]) })) };
  // At the second stop 5 minutes late, and 10 planned minutes from the third.
  const bus = { lat: 0, lon: lon(2000), recordedAt: iso(10) }, asked: number[][] = [];
  const range = (ahead?: (a: number, b: number) => number | undefined) => {
    const e = estimateArrival(trip, bus, 2, T + 11 * MIN, { ahead });
    assert.equal(e.status, "estimate");
    return e.status === "estimate" ? [e.arrival, e.latest].map((t) => (Date.parse(t) - T) / MIN) : [];
  };
  const alone = range(), quick = range((a, b) => { asked.push([Math.round(a), Math.round(b)]); return 10 * MIN; }), jam = range(() => 30 * MIN);
  assert.deepEqual(asked, [[2000, 6000]]);
  assert.deepEqual(range(() => undefined), alone);
  assert.ok(quick[1] - quick[0] < alone[1] - alone[0]);
  assert.ok(jam[0] > quick[1] && jam[1] > alone[1], `${jam}`);
});
