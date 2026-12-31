import assert from "node:assert/strict";
import { test } from "node:test";
import { begin, follow, isNow, nextRide, offRoute, ridesOf, warnAt, type Fix, type Watch } from "../../lib/alight";
import { metres } from "../../lib/geo";
import type { Leg, Trip } from "../../lib/types";

type P = { lat: number; lon: number };
const A = { lat: 32.0, lon: 34.8 }, B = { lat: 32.05, lon: 34.8 }, C = { lat: 32.05, lon: 34.9 };
const leg = (mode: string, from: P, to: P): Leg => ({
  mode, line: "1", headsign: "", agency: "", start: "2026-12-31T08:00:00Z", end: "2026-12-31T08:20:00Z", minutes: 20, realTime: false, cancelled: false, stops: 3,
  from: { name: "from", ...from }, to: { name: "to", ...to }, path: [[from.lon, from.lat], [to.lon, to.lat]],
});
const fix = (p: P, more: Partial<Fix> = {}): Fix => ({ ...p, accuracy: 20, ...more });
const between = (a: P, b: P, t: number) => ({ lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t });
/** Drives from a to b and returns the distance left at each new alert. */
function drive(rides: Leg[], w: Watch, a: P, b: P) {
  const alerts: number[] = [];
  for (let i = 0; i <= 200; i++) {
    const p = between(a, b, i / 200), next = follow(rides, w, fix(p));
    if (next.near && !(w.near && w.leg === next.leg)) alerts.push(metres(p, rides[next.leg].to));
    w = next;
  }
  return { w, alerts };
}

test("two buses: one alert for each, about 500 metres before the stop", () => {
  const rides = [leg("BUS", A, B), leg("BUS", B, C)];
  const one = drive(rides, begin(rides, fix(A))!, A, B);
  assert.equal(one.w.leg, 0); assert.equal(one.alerts.length, 1);
  assert.ok(one.alerts[0] <= 500 && one.alerts[0] > 400, String(one.alerts[0]));
  const two = drive(rides, one.w, B, C);   // without pressing "I got off"
  assert.equal(two.w.leg, 1); assert.equal(two.alerts.length, 1); assert.ok(two.alerts[0] <= 500);
});
test("a rider who stays on past the last stop ends the watch", () => {
  const rides = [leg("BUS", A, B)];
  const { w } = drive(rides, begin(rides, fix(A))!, A, { lat: 32.1, lon: 34.8 });
  assert.equal(w.over, true);
});
test("a fast train warns earlier, a short ride does not warn at once", () => {
  const train = leg("REGIONAL_RAIL", A, { lat: 32.5, lon: 34.8 });
  assert.equal(warnAt(train), 3000); assert.equal(warnAt(train, 40), 4000);
  const hop = leg("BUS", A, { lat: 32.004, lon: 34.8 });   // 445 metres
  assert.equal(begin([hop], fix(A))!.near, false);
});
test("turning it on in the second bus follows the second bus", () => {
  const rides = [leg("BUS", A, B), leg("BUS", B, C)];
  assert.equal(begin(rides, fix(between(B, C, 0.5)))!.leg, 1);
  assert.equal(begin(rides, fix(B))!.leg, 1);
  assert.equal(begin(rides, fix(A))!.leg, 0);
});
test("a rough position changes nothing", () => {
  const rides = [leg("BUS", A, B)], w = begin(rides, fix(A))!;
  assert.equal(begin(rides, fix(B, { accuracy: 3000 })), null);
  assert.equal(follow(rides, w, fix(B, { accuracy: 3000 })), w);
});
test("got off by hand: next ride, then the end", () => {
  const rides = [leg("BUS", A, B), leg("BUS", B, C)], w = nextRide(rides, begin(rides, fix(A))!);
  assert.deepEqual([w.leg, w.over], [1, false]); assert.equal(nextRide(rides, w).over, true);
});
test("distance from the route, time window and walks", () => {
  const t: Trip = { id: "t", start: "2026-12-31T08:00:00Z", end: "2026-12-31T08:30:00Z", minutes: 30, transfers: 0, legs: [leg("WALK", A, A), leg("BUS", A, B)] };
  assert.equal(ridesOf(t).length, 1);
  assert.ok(Math.abs(offRoute(t.legs[1], { lat: 32.02, lon: 34.81 }) - 944) < 5);
  assert.deepEqual(["07:00", "07:40", "09:00", "09:40"].map((h) => isNow(t, Date.parse(`2026-12-31T${h}:00Z`))), [false, true, true, false]);
});
