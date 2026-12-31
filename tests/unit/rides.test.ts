import assert from "node:assert/strict";
import { test } from "node:test";
import { byMonth, monthOf, parseRides, rideOf, toCsv, type Ride } from "../../lib/rides";
import type { Leg, Trip } from "../../lib/types";

const leg = (mode: string, line: string, from: string, to: string, start = "2026-12-31T06:00:00Z", more: Partial<Leg> = {}): Leg => ({
  mode, line, headsign: "", agency: "", start, end: start, minutes: 5, realTime: false, cancelled: false, stops: 1, path: [],
  from: { name: from, lat: 32.08, lon: 34.78 }, to: { name: to, lat: 32.07, lon: 34.77 }, ...more,
});
const trip = (...legs: Leg[]): Trip => ({ id: "t", start: legs[0].start, end: legs[0].end, minutes: 5, transfers: 0, legs });
const ride = (id: string, start: string, price: number | null): Ride => ({ id, start, from: "א", to: "ב", lines: [{ mode: "BUS", line: "5" }], price });

test("a ride keeps the names of stops, not where the rider started", () => {
  const r = rideOf(trip(leg("WALK", "", "הבית שלי", "תחנה א"), leg("BUS", "5", "תחנה א", "תחנה ב"), leg("WALK", "", "תחנה ב", "העבודה")))!;
  assert.deepEqual([r.from, r.to, r.price], ["תחנה א", "תחנה ב", 8]);
  assert.ok(!JSON.stringify(r).includes("הבית שלי") && !JSON.stringify(r).includes("העבודה"));
});
test("a walk is not a ride, and an unknown price stays unknown", () => {
  assert.equal(rideOf(trip(leg("WALK", "", "א", "ב"))), null);
  assert.equal(rideOf(trip(leg("FERRY", "", "א", "ב")))!.price, null);
});
test("the same trip gives the same id, another time gives another", () => {
  const a = rideOf(trip(leg("BUS", "5", "א", "ב")))!, b = rideOf(trip(leg("BUS", "5", "א", "ב", "2026-12-31T07:00:00Z")))!;
  assert.equal(a.id, rideOf(trip(leg("BUS", "5", "א", "ב")))!.id);
  assert.notEqual(a.id, b.id);
});
test("months follow the clock in Israel", () => {
  assert.equal(monthOf("2026-12-31T21:59:00Z"), "2026-12");
  assert.equal(monthOf("2026-12-31T22:01:00Z"), "2027-01");
});
test("monthly totals are exact, newest first, and count rides without a price", () => {
  const months = byMonth([ride("a", "2026-12-01T08:00:00Z", 6.77), ride("b", "2027-01-02T08:00:00Z", 8), ride("c", "2026-12-20T08:00:00Z", 12.28), ride("d", "2026-12-10T08:00:00Z", null)]);
  assert.deepEqual(months.map((m) => [m.key, m.total, m.unpriced, m.rides.map((r) => r.id).join("")]), [["2027-01", 8, 0, "b"], ["2026-12", 19.05, 1, "cda"]]);
});
test("broken saved data is left out instead of breaking the app", () => {
  const good = ride("a", "2026-12-01T08:00:00Z", 8);
  assert.deepEqual(parseRides(JSON.stringify([good, null, 5, { id: "x" }, { ...good, price: "8" }])), [good]);
  for (const raw of [null, "", "{", "{}", "null"]) assert.deepEqual(parseRides(raw), []);
});
test("the file opens in Excel, with quotes kept and no formulas", () => {
  const csv = toCsv([{ ...ride("a", "2026-12-31T22:30:00Z", 14.5), from: 'רש"י', to: "=1+1" }, ride("b", "2026-12-01T08:00:00Z", null)], () => "אוטובוס");
  assert.ok(csv.startsWith("\ufeff"));
  assert.deepEqual(csv.trim().split("\r\n").slice(1), ['"2026-12-01","10:00","א","ב","אוטובוס 5",', '"2027-01-01","00:30","רש""י","\'=1+1","אוטובוס 5",14.5']);
});
