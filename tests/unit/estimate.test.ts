import assert from "node:assert/strict";
import { test } from "node:test";
import { estimateArrival, stopIndex, type Estimate } from "@/lib/estimate";
import { matchVehicle } from "@/lib/match";
import { liveVehicles } from "@/lib/openbus";
import { tripDetails } from "@/lib/transitous";
import type { TripDetails, TripStop } from "@/lib/types";
import { fixture } from "./fixture";

// Test routes are drawn in metres, east and north of a point in Tel Aviv.
const KY = 111320, KX = KY * Math.cos((32 * Math.PI) / 180);
const at = (x: number, y = 0) => ({ lon: 34.8 + x / KX, lat: 32 + y / KY });
const NOON = Date.parse("2026-12-31T10:00:00Z");
const iso = (minute: number, base = NOON) => new Date(base + minute * 60000).toISOString();

/** Stops as [x, y, minute] or [x, y, arrival, departure]. */
type S = [number, number, (number | null)?, (number | null)?];
function route(stops: S[], shape: [number, number][] = stops.map(([x, y]) => [x, y]), base = NOON): TripDetails {
  const text = (m?: number | null) => (m === null || m === undefined ? undefined : iso(m, base));
  return {
    id: "t", lineRef: "1", start: iso(stops[0][2] ?? 0, base),
    stops: stops.map(([x, y, arrival, departure = arrival], i): TripStop => ({ name: `${i}`, id: `s${x},${y}`, ...at(x, y), arrival: text(arrival), departure: text(departure) })),
    path: shape.map(([x, y]) => [at(x, y).lon, at(x, y).lat]),
  };
}
/** The bus was at x, y at `minute`, and it is now `age` minutes later. */
const run = (trip: TripDetails, stop: number, x: number, y: number, minute: number, age = 1, maxAgeMinutes?: number, base = NOON) =>
  estimateArrival(trip, { ...at(x, y), recordedAt: iso(minute, base) }, stop, base + (minute + age) * 60000, { maxAgeMinutes });
function estimated(e: Estimate) {
  assert.equal(e.status, "estimate", JSON.stringify(e));
  return e as Extract<Estimate, { status: "estimate" }>;
}
const minutesLate = (e: Estimate) => Math.round(estimated(e).delaySeconds / 6) / 10;

// 4 km east in 20 minutes, with a stop each kilometre.
const straight = route([[0, 0, 0], [1000, 0, 5], [2000, 0, 10], [3000, 0, 15], [4000, 0, 20]]);

test("a late bus: the delay between two stops is added at the rider's stop", () => {
  const e = estimated(run(straight, 3, 1500, 10, 10.5));
  assert.deepEqual([e.delaySeconds, e.ageSeconds, e.scheduled], [180, 60, iso(15)]);
  assert.ok(Math.abs(Date.parse(e.arrival) - Date.parse(iso(18))) < 1000);
});

test("an early bus has a negative delay", () => assert.equal(minutesLate(run(straight, 3, 1500, 0, 5.5)), -2));

test("a bus that passed the stop", () => {
  assert.deepEqual(run(straight, 1, 1500, 0, 8), { status: "passed" });
  assert.deepEqual(run(straight, 4, 3990, 0, 20), { status: "passed" }, "at the last stop");
});

test("a bus at the stop has not passed it", () => assert.equal(minutesLate(run(straight, 2, 2010, 0, 12, 0)), 2));

test("a bus waiting at the first stop has not started, before or after its time", () => {
  assert.deepEqual(run(straight, 2, 20, 10, -4), { status: "not-started", overdueSeconds: 0 });
  assert.deepEqual(run(straight, 0, 60, 0, 3), { status: "not-started", overdueSeconds: 180 });
});

test("a bus between the depot and the first stop", () => {
  assert.equal(run(straight, 2, -900, 500, -4).status, "not-started");
  assert.deepEqual(run(straight, 2, -900, 0, 3), { status: "too-far", metres: 900 });
  // On the route before the start: it left early or is driving to the first stop.
  assert.deepEqual(run(straight, 3, 1500, 0, -2), { status: "unclear", reason: "before-start" });
  assert.equal(run(straight, 3, 1500, 0, -15).status, "not-started");
});

test("an old position is refused, and the limit can be changed", () => {
  assert.deepEqual(run(straight, 4, 500, 0, 2.5, 5.5), { status: "too-old", ageSeconds: 330 });
  assert.equal(run(straight, 4, 500, 0, 2.5, 5).status, "estimate");
  assert.equal(minutesLate(run(straight, 4, 500, 0, 2.5, 14, 15)), 0);
});

test("an estimate that is already over is not shown as a time", () => {
  assert.deepEqual(run(straight, 2, 1500, 0, 7.5, 12, 15), { status: "unclear", reason: "overdue" });
});

test("a position dated in the future is refused", () => {
  assert.deepEqual(run(straight, 3, 1500, 0, 8, -3), { status: "unclear", reason: "recorded-in-future" });
});

test("a bus far from the shape", () => {
  assert.deepEqual(run(straight, 3, 1500, 300, 8), { status: "too-far", metres: 300 });
  assert.equal(run(straight, 3, 1500, 80, 8).status, "estimate");
});

test("a delay that is hardly possible is unclear", () => {
  assert.deepEqual(run(straight, 4, 3500, 0, 2), { status: "unclear", reason: "unlikely-delay" });
  assert.deepEqual(run(straight, 4, 1500, 0, 80), { status: "unclear", reason: "unlikely-delay" });
});

// A square of 2 km, 40 minutes, that ends where it started.
const loop = route([[0, 0, 0], [2000, 0, 10], [2000, 2000, 20], [0, 2000, 30], [0, 0, 40]]);

test("a loop: the time tells the start from the end", () => {
  assert.deepEqual(run(loop, 2, 0, 0, 2), { status: "not-started", overdueSeconds: 120 });
  assert.deepEqual(run(loop, 2, 0, 0, 41), { status: "passed" });
  assert.deepEqual(run(loop, 2, 0, 0, -3), { status: "not-started", overdueSeconds: 0 });
  assert.equal(minutesLate(run(loop, 4, 0, 1000, 37)), 2);
});

// East 4 km, round a block, and back along the same line. Its stops are on one side or the other.
const back = route(
  [[0, 0, 0], [1000, -10, 5], [2000, -10, 10], [4000, 500, 22], [2000, 10, 34], [1000, 10, 39], [0, 0, 44]],
  [[0, 0], [4000, 0], [4000, 500], [3900, 500], [3900, 0], [0, 0]]);

test("there and back on one road: the time chooses the direction", () => {
  assert.equal(minutesLate(run(back, 2, 1500, 0, 9)), 1.5);
  assert.equal(minutesLate(run(back, 5, 1500, 0, 38)), 1.5);
  assert.deepEqual(run(back, 2, 1500, 0, 38), { status: "passed" });
});

test("there and back on one road: unclear when both directions fit", () => {
  // 7.5 on the way out and 36.5 on the way back.
  assert.deepEqual(run(back, 5, 1500, 0, 30), { status: "unclear", reason: "several-places" });
  // Both are before the last stop, but they give different times.
  assert.deepEqual(run(back, 6, 1500, 0, 30), { status: "unclear", reason: "several-places" });
});

test("both possible places are after the stop: it has passed", () => {
  const e = route([[0, 0, 0], [1000, 0, 5], [2500, 0, 12], [1000, 0, 19.5], [0, 0, 25]]);
  assert.deepEqual(run(e, 1, 2000, 0, 13), { status: "passed" });
});

test("a shape that crosses itself", () => {
  const eight = route([[0, 0, 0], [2000, 0, 10], [2000, 1000, 15], [1000, 1000, 20], [1000, -1000, 30]]);
  assert.equal(minutesLate(run(eight, 3, 1000, 0, 6)), 1);
  assert.equal(minutesLate(run(eight, 4, 1000, 0, 26)), 1);
});

test("a stop visited twice is two stops", () => {
  const twice = route([[0, 0, 0], [1000, 0, 5], [2000, 0, 10], [2000, 1000, 15], [1000, 1000, 20], [1000, 0, 25], [1000, -1000, 30]]);
  const id = twice.stops[1].id!;
  assert.deepEqual([stopIndex(twice, id, iso(5)), stopIndex(twice, id, "2026-12-31T12:25:00+02:00"), stopIndex(twice, id, iso(6))], [1, 5, -1]);
  assert.deepEqual(run(twice, 1, 2000, 500, 13.5), { status: "passed" });
  assert.equal(minutesLate(run(twice, 5, 2000, 500, 13.5)), 1);
});

test("a stop that the shape passes twice, when the bus is between the two", () => {
  // The order of the stops does not say whether stop 1 is on the way out or back.
  const spur = route([[0, 0, 0], [1000, 0, 5], [0, 0, 30]], [[0, 0], [3000, 0], [0, 0]]);
  assert.deepEqual(run(spur, 1, 3000, 0, 15), { status: "unclear", reason: "stop-place" });
  assert.equal(run(spur, 1, 500, 0, 2.5).status, "estimate");
});

test("missing times: the other time of the stop is used, or its neighbours", () => {
  const gaps = route([[0, 0, null, 0], [1000, 0, 5, null], [2000, 0], [3000, 0, null, 15], [4000, 0, 20, null]]);
  assert.equal(minutesLate(run(gaps, 3, 2000, 0, 12)), 2);
  assert.deepEqual(run(gaps, 2, 1500, 0, 9), { status: "unclear", reason: "no-timetable" });
  assert.deepEqual(run(gaps, 2, 2500, 0, 13), { status: "passed" });
  const open = route([[0, 0, 0], [1000, 0, 5], [2000, 0], [3000, 0]]);
  assert.deepEqual(run(open, 3, 1500, 0, 9), { status: "unclear", reason: "no-timetable" });
  assert.deepEqual(run(open, 1, 1500, 0, 9), { status: "passed" });
});

test("a planned wait at a stop is not a delay", () => {
  const wait = route([[0, 0, 0], [1000, 0, 5, 10], [2000, 0, 15]]);
  assert.equal(minutesLate(run(wait, 2, 1000, 0, 8)), 0);
  assert.equal(minutesLate(run(wait, 2, 1000, 0, 12)), 2);
  assert.equal(minutesLate(run(wait, 2, 1000, 0, 4)), -1);
});

test("a trip past midnight in Israel, and past midnight UTC", () => {
  for (const midnight of ["2026-12-31T22:00:00Z", "2027-01-01T00:00:00Z"]) {
    const base = Date.parse(midnight) - 10 * 60000;
    const night = route([[0, 0, 0], [2000, 0, 10], [4000, 0, 20]], undefined, base);
    const e = estimated(run(night, 2, 1500, 0, 9.5, 1, undefined, base));
    assert.deepEqual([e.delaySeconds, e.scheduled], [120, iso(20, base)]);
  }
});

test("bad data is unclear, not an error", () => {
  const no = (reason: string) => ({ status: "unclear", reason });
  assert.deepEqual(run(straight, 9, 500, 0, 3), no("bad-input"));
  assert.deepEqual(run(straight, -1, 500, 0, 3), no("bad-input"));
  assert.deepEqual(estimateArrival(straight, { ...at(500), recordedAt: "" }, 2, NOON), no("bad-input"));
  assert.deepEqual(run({ ...straight, path: [] }, 2, 500, 0, 3), no("no-shape"));
  assert.deepEqual(run({ ...straight, path: [...straight.path].reverse() }, 2, 500, 0, 3), no("no-shape"));
  assert.deepEqual(run(route([[0, 0, 0], [1000, 0, 9], [2000, 0, 5]]), 2, 500, 0, 3), no("no-timetable"));
});

test("a real trip: line 63 in Tel Aviv", async (t) => {
  const real = fixture<{ legs: { tripId: string }[] }>("trip");
  const rows = fixture<{ recorded_at_time: string }[]>("siri_line_2517");
  // The rows were loaded late, so the clock stands shortly after them.
  const newest = Math.max(...rows.map((r) => Date.parse(r.recorded_at_time)));
  t.mock.timers.enable({ apis: ["Date"], now: newest + 60000 });
  t.mock.method(globalThis, "fetch", (url: string) => Promise.resolve(Response.json(
    url.includes("/trip?") ? real : url.includes("siri_vehicle_locations") ? rows : [])));
  const trip = await tripDetails(real.legs[0].tripId);
  const match = matchVehicle(trip, await liveVehicles({ lineRef: trip.lineRef }));
  assert.equal(match.status, "matched");
  if (match.status !== "matched") return;

  // The saved bus was recorded before its start time, near the first stop.
  assert.equal(estimateArrival(trip, match.vehicle, 2, Date.now()).status, "not-started");

  // The same trip, with a bus at the third stop (11:00 in the timetable) 90 seconds late.
  const third = trip.stops[2], now = Date.parse("2026-12-31T11:02:00Z");
  const bus = { ...match.vehicle, lat: third.lat, lon: third.lon, recordedAt: "2026-12-31T11:01:30+00:00" };
  const e = estimated(estimateArrival(trip, bus, 3, now));
  assert.deepEqual([e.scheduled, e.arrival, e.delaySeconds], ["2026-12-31T11:01:00.000Z", "2026-12-31T11:02:30.000Z", 90]);
  assert.deepEqual(estimateArrival(trip, bus, 1, now), { status: "passed" });
  assert.equal(estimateArrival(trip, bus, 3, now + 12 * 60000).status, "too-old");
});
