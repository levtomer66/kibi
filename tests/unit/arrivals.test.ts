import assert from "node:assert/strict";
import { test } from "node:test";
import { estimates, startOf } from "@/lib/arrivals";
import { wait, waitShort } from "@/lib/client";
import { otherDay } from "@/lib/days";
import { withEstimates } from "@/lib/merge";
import type { Departure } from "@/lib/types";
import { fixture } from "./fixture";

const at = (time: string) => `2026-12-31T${time}Z`;
const dep = (tripId: string, time: string, more: Partial<Departure> = {}): Departure =>
  ({ id: tripId, tripId, line: "5", headsign: "x", agency: "", mode: "BUS", time: at(time), scheduled: at(time), realTime: false, cancelled: false, ...more });

test("the start of a trip id is the time in Israel, in winter and summer", () => {
  assert.equal(startOf("2026-12-31T15:20:00+00:00"), "20261231_17:20_");
  assert.equal(startOf("2026-07-01T22:05:00Z"), "20260702_01:05_");
});

test("estimates replace the planned time, and late buses come back into the list", () => {
  const estimate = { from: at("10:00:00"), latest: at("10:30:00") };
  const board = [dep("a", "10:15:00"), dep("b", "10:16:00", { cancelled: true }), dep("c", "10:17:00", { realTime: true }), dep("d", "10:18:00")];
  const list = withEstimates(board, [
    dep("a", "10:25:00", { scheduled: at("10:15:00"), estimate }), dep("b", "10:40:00", { scheduled: at("10:16:00"), estimate }),
    dep("c", "10:40:00", { scheduled: at("10:17:00"), estimate }), dep("late", "10:14:00", { scheduled: at("10:02:00"), estimate }),
    dep("gone", "10:01:00", { estimate: { passed: true } }), dep("d", "10:18:00", { estimate: { passed: true } })]);
  assert.deepEqual(list.map((d) => [d.id, d.time.slice(11, 16), !!d.estimate]),
    [["late", "10:14", true], ["b", "10:16", false], ["c", "10:17", false], ["d", "10:18", true], ["a", "10:25", true]]);
  assert.deepEqual(withEstimates(board), board);
});

test("an estimate is told as a range, and never as an exact time", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse(at("10:00:00")) });
  const told = (from: string, latest: string) => wait(dep("a", from, { estimate: { from: at("09:50:00"), latest: at(latest) } }));
  assert.equal(told("10:05:00", "10:12:00"), "5–12 דק׳");
  assert.equal(told("10:00:00", "10:04:00"), "עד 4 דק׳");
  assert.equal(told("10:05:00", "10:05:10"), "כ־5 דק׳");
  assert.equal(told("10:00:00", "10:01:00"), "עכשיו");
  assert.equal(told("10:40:00", "11:10:00"), "מעל 40 דק׳");
  assert.equal(told("10:09:00", "10:40:00"), "מעל 9 דק׳");
  assert.equal(told("10:00:00", "10:40:00"), "בקרוב");
  assert.equal(wait(dep("a", "10:05:00")), "5 דק׳");
  const square = (from: string, latest?: string) => waitShort(dep("a", from, latest ? { estimate: { from: at("09:50:00"), latest: at(latest) } } : {})).text;
  assert.deepEqual([square("10:05:00"), square("10:00:00"), square("11:30:00"), square("10:05:00", "10:12:00"), square("10:00:00", "10:04:00"), square("10:09:00", "11:04:00"), square("10:00:00", "10:01:00")],
    ["5", "עכשיו", "13:30", "5–12", "0–4", "9+", "עכשיו"]);
});

test("a bus on another day says so, and a late bus tonight does not", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-01T13:31:00Z") });   // Friday afternoon
  assert.deepEqual(["2027-01-01T20:00:00Z", "2027-01-02T16:12:00Z"].map((t) => otherDay(t)), ["", "מחר"]);
  assert.match(otherDay("2027-01-03T05:00:00Z"), /א/);
  t.mock.timers.setTime(Date.parse("2027-01-01T21:30:00Z"));   // 23:30
  assert.equal(otherDay("2027-01-01T22:45:00Z"), "");
});

test("a real trip gets an estimate at a stop, and one trip is loaded, not all", async (t) => {
  type Place = { stopId: string; lat: number; lon: number; scheduledDeparture: string };
  const real = fixture<{ legs: { tripId: string; routeId: string; from: Place; intermediateStops: Place[] }[] }>("trip"), leg = real.legs[0];
  const row = fixture<object[]>("siri_line_2517")[0], bus = leg.intermediateStops[1], mine = leg.intermediateStops[2], calls: string[] = [];
  const recorded = Date.parse(bus.scheduledDeparture) + 6 * 60000;   // 6 minutes late, two stops after the first
  t.mock.timers.enable({ apis: ["Date"], now: recorded + 30000 });
  const time = (tripId: string) => ({ mode: "BUS", realTime: false, tripId, routeId: leg.routeId, routeShortName: "63", place: { ...mine, departure: mine.scheduledDeparture } });
  t.mock.method(globalThis, "fetch", (url: string) => {
    calls.push(url);
    return Promise.resolve(Response.json(url.includes("/trip?") ? real : url.includes("stoptimes") ? { stopTimes: [time(leg.tripId), time("20261231_05:00_other")] }
      : url.includes("siri_vehicle_locations") ? [{ ...row, lat: bus.lat, lon: bus.lon, recorded_at_time: new Date(recorded).toISOString(), siri_ride__scheduled_start_time: leg.from.scheduledDeparture }] : []));
  });
  const [e, ...others] = await estimates("any");
  assert.equal(others.length, 0);
  assert.equal(Date.parse(e.time), Date.parse(mine.scheduledDeparture) + 6 * 60000);
  assert.ok(e.estimate && "latest" in e.estimate && Date.parse(e.estimate.latest) > Date.parse(e.time));
  assert.equal(calls.filter((u) => u.includes("/trip?")).length, 1);
  assert.ok(!("at" in e));
});

test("a bus that has not left yet is judged by the one before it, and only then", async (t) => {
  const now = Date.parse(at("12:00:00")), stop = { stopId: "s1", lat: 32, lon: 34.8 }, row = fixture<object[]>("siri_line_2517")[0];
  t.mock.timers.enable({ apis: ["Date"], now });
  let failing = false;
  const ride = (start: string, time: string) => ({ mode: "BUS", realTime: false, tripId: `20261231_${start}_x`, routeId: "il-Israel-MOT_2517", routeShortName: "63", place: { ...stop, departure: at(time), scheduledDeparture: at(time) } });
  // The first passed 8 minutes late. The second should have left long ago but was not seen, the third leaves here, the last leaves at 14:05.
  const rides = [ride("13:00", "11:20:00"), ride("13:30", "12:10:00"), ride("14:15", "12:15:00"), ride("14:05", "12:20:00")];
  const seen = (lat: number, time: string, start: string) => ({ ...row, siri_route__line_ref: 2517, lat, lon: 34.8, recorded_at_time: at(time), siri_ride__scheduled_start_time: at(start) });
  t.mock.method(globalThis, "fetch", (url: string) => {
    const u = new URL(url), close = Number(u.searchParams.get("lat__lower_or_equal")) - Number(u.searchParams.get("lat__greater_or_equal")) < 0.01;
    if (failing && close && url.includes("siri_vehicle_locations")) return Promise.resolve(new Response("", { status: 500 }));
    return Promise.resolve(Response.json(url.includes("stoptimes") ? { stopTimes: rides } : url.includes("siri_vehicle_locations") ? (close ? [seen(32, "11:28:00", "11:00:00")] : [seen(32.03, "11:50:00", "10:00:00")]) : []));
  });
  const found = await estimates("next");
  assert.deepEqual(found.map((d) => [d.tripId, d.time.slice(11, 16), d.estimate && "latest" in d.estimate && d.estimate.latest.slice(11, 16)]), [["20261231_14:05_x", "12:24", "12:30"]]);
  failing = true;
  t.mock.timers.tick(200000);
  assert.deepEqual(await estimates("next"), []);
});

test("the buses ahead are asked for once by their rides, and a failure leaves the plain estimate", async (t) => {
  type Place = { stopId: string; lat: number; lon: number; scheduledDeparture: string };
  const real = fixture<{ legs: { tripId: string; routeId: string; from: Place; intermediateStops: Place[] }[] }>("trip"), leg = real.legs[0];
  const row = fixture<object[]>("siri_line_2517")[0], bus = leg.intermediateStops[1], mine = leg.intermediateStops[2];
  const recorded = Date.parse(bus.scheduledDeparture) + 6 * 60000, asked: string[] = [];
  const before = new Date(Date.parse(leg.from.scheduledDeparture) - 20 * 60000).toISOString();
  const seen = (p: { lat: number; lon: number }, minutes: number, more: object) =>
    ({ ...row, siri_route__line_ref: 2517, lat: p.lat, lon: p.lon, recorded_at_time: new Date(recorded + minutes * 60000).toISOString(), ...more });
  const mates = { siri_ride__id: 77, siri_ride__vehicle_ref: "ahead", siri_ride__scheduled_start_time: before };
  const answer = async (stop: string, fail: boolean) => {
    t.mock.method(globalThis, "fetch", (url: string) => {
      const u = new URL(url), ids = u.searchParams.get("siri_rides__ids");
      if (ids) asked.push(ids);
      if (ids && fail) return Promise.resolve(new Response("", { status: 500 }));
      const close = Number(u.searchParams.get("lat__lower_or_equal")) - Number(u.searchParams.get("lat__greater_or_equal")) < 0.01;
      // The bus ahead crept from the beginning to far beyond the stop: 50 metres in a minute.
      const way = Array.from({ length: 180 }, (_, i) => seen(mine, i - 185, { ...mates, distance_from_journey_start: i * 50 }));
      return Promise.resolve(Response.json(url.includes("/trip?") ? real
        : url.includes("stoptimes") ? { stopTimes: [{ mode: "BUS", realTime: false, tripId: leg.tripId, routeId: leg.routeId, routeShortName: "63", place: { ...mine, departure: mine.scheduledDeparture } }] }
        : !url.includes("siri_vehicle_locations") ? [] : ids ? way
        : close ? [seen(mine, -20, mates)] : [seen(bus, 0, { siri_ride__scheduled_start_time: leg.from.scheduledDeparture })]));
    });
    const [e] = await estimates(stop);
    return [e.time, e.estimate && "latest" in e.estimate ? e.estimate.latest : ""].map((x) => (Date.parse(x) - recorded) / 60000);
  };
  t.mock.timers.enable({ apis: ["Date"], now: recorded + 30000 });
  // The failure is not remembered, so the next answer has the buses ahead.
  const plain = await answer("ahead", true), slow = await answer("ahead", false);
  assert.deepEqual(asked, ["77", "77"]);
  assert.ok(slow[1] > plain[1] && slow[0] > plain[0], `${slow} ${plain}`);
});
