import assert from "node:assert/strict";
import { test } from "node:test";
import { lineRef } from "@/lib/transitous";
import { fixture } from "./fixture";

test("the line reference is the ministry's number at the end of a real route id", () => {
  const { stopTimes } = fixture<{ stopTimes: { routeId: string }[] }>("stoptimes");
  assert.deepEqual(stopTimes.map((s) => lineRef(s.routeId)), ["2533", "43491", "34447"]);
});

test("the same line has the same reference in Open Bus", () => {
  const { stopTimes } = fixture<{ stopTimes: { routeId: string; routeShortName: string }[] }>("stoptimes");
  const route = fixture<{ line_ref: number; route_short_name: string }[]>("gtfs_routes")[0];
  const same = stopTimes.find((s) => lineRef(s.routeId) === String(route.line_ref));
  assert.equal(same?.routeShortName, route.route_short_name);
});

test("a route from another feed, without a number or missing has no line reference", () => {
  assert.equal(lineRef("de-DELFI_2533"), undefined);
  assert.equal(lineRef("il-Israel-MOT_"), undefined);
  assert.equal(lineRef(""), undefined);
  assert.equal(lineRef(undefined), undefined);
});
