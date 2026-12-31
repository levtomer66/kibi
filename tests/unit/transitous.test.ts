import assert from "node:assert/strict";
import { test } from "node:test";
import { departures, lineRef, plan } from "@/lib/transitous";
import { RULER } from "@/lib/timeline";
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

test("a page of trips has unique ids and says how to get earlier and later ones", async (t) => {
  const real = fixture<{ itineraries: object[]; direct: object[]; previousPageCursor: string; nextPageCursor: string }>("plan");
  const asked: URL[] = [];
  t.mock.method(globalThis, "fetch", (url: string) => {
    asked.push(new URL(url));
    return Promise.resolve(Response.json({ ...real, itineraries: [...real.itineraries, real.itineraries[0]] }));
  });
  const page = await plan("32.08,34.79", "31.78,35.2", null, false, "LATER|1798716600");
  assert.equal(asked[0].searchParams.get("pageCursor"), "LATER|1798716600");
  assert.equal(page.trips.length, real.itineraries.length);
  assert.deepEqual([page.earlier, page.later], [real.previousPageCursor, real.nextPageCursor]);
});

test("departures are asked for the whole time that the ruler shows, not only by number", async (t) => {
  let asked = new URL("http://none");
  t.mock.method(globalThis, "fetch", (url: string) => { asked = new URL(url); return Promise.resolve(Response.json(fixture("stoptimes"))); });
  assert.equal((await departures("a")).length, 3);
  assert.ok(Number(asked.searchParams.get("window")) >= RULER * 60);
  assert.equal(asked.searchParams.get("n"), "25");
});
