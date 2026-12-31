import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeTrips, sortTrips, walkMinutes, type Order } from "@/lib/trips";
import type { Leg, Trip } from "@/lib/types";

const leg = (mode: string, minutes: number) => ({ mode, minutes }) as Leg;
const trip = (id: string, start: string, minutes: number, transfers: number, walk: number): Trip => ({
  id, start: `2026-12-31T${start}:00Z`, end: new Date(Date.parse(`2026-12-31T${start}:00Z`) + minutes * 60000).toISOString(),
  minutes, transfers, legs: [leg("WALK", walk), leg("BUS", minutes - walk)],
});
const a = trip("a", "10:00", 60, 0, 12), b = trip("b", "10:20", 40, 2, 5), c = trip("c", "09:50", 60, 1, 5);
const order = (o: Order) => sortTrips([a, b, c], o).map((t) => t.id).join("");

test("trips are sorted by time, length, transfers or walking", () => {
  assert.equal(order("time"), "cab");
  assert.equal(order("fast"), "bca");      // a and c are equally long, and c leaves first
  assert.equal(order("changes"), "acb");
  assert.equal(order("walk"), "bca");      // b and c walk the same, and b is shorter
});

test("sorting leaves the original list alone", () => {
  const list = [a, b, c];
  sortTrips(list, "fast");
  assert.deepEqual(list, [a, b, c]);
});

test("walking is added up over all parts", () => {
  assert.equal(walkMinutes({ ...a, legs: [leg("WALK", 3), leg("BUS", 9), leg("WALK", 4)] }), 7);
});

test("a page of more trips does not repeat known ones", () => {
  assert.deepEqual(mergeTrips([a, b], [b, c]).map((t) => t.id), ["a", "b", "c"]);
});
