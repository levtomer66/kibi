import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { destination, liveVehicles, snapshotTime } from "@/lib/openbus";
import { fixture } from "./fixture";

type Row = {
  id: number; lat: number; lon: number; bearing: number | null; recorded_at_time: string; siri_route__line_ref: number;
  siri_route__operator_ref: number; siri_ride__vehicle_ref: string | null; siri_ride__id: number;
};
type Route = { line_ref: number; route_long_name: string };
const saved = fixture<Row[]>("siri_vehicle_locations");
const routes = fixture<Route[]>("gtfs_routes");
const [ghost, bus, train] = saved;
const area = { south: 32.06, west: 34.76, north: 32.09, east: 34.8 };

// The saved responses were taken around this time.
const NOW = Date.parse("2026-12-31T10:28:00Z");
const minutesAgo = (m: number) => new Date(NOW - m * 60000).toISOString().replace("Z", "+00:00");

type Snapshot = { snapshot_id: string; etl_status: string };
const snapshot = (time: number, etl_status = "loaded"): Snapshot =>
  ({ snapshot_id: new Date(time).toISOString().slice(0, 16).replace(/[-T:]/g, "/"), etl_status });

let rows: Row[] = [];
let snapshots: Snapshot[] | null = [];
/** Answers like Open Bus: it applies the requested time range and sorts newest first. */
function openBus(input: string | URL | Request) {
  const url = new URL(String(input)), q = url.searchParams;
  if (url.pathname === "/gtfs_routes/list") {
    const refs = q.get("line_refs")!.split(",");
    return Promise.resolve(Response.json(routes.filter((r) => refs.includes(String(r.line_ref)))));
  }
  if (url.pathname === "/siri_snapshots/list") return Promise.resolve(snapshots ? Response.json(snapshots) : new Response("", { status: 500 }));
  assert.equal(url.pathname, "/siri_vehicle_locations/list");
  assert.equal(q.get("order_by"), "recorded_at_time desc");
  const from = Date.parse(q.get("recorded_at_time_from") ?? "1970-01-01"), to = Date.parse(q.get("recorded_at_time_to") ?? "9999-01-01");
  const time = (r: Row) => Date.parse(r.recorded_at_time);
  return Promise.resolve(Response.json(rows.filter((r) => time(r) >= from && time(r) <= to).sort((a, b) => time(b) - time(a))));
}

beforeEach(() => {
  mock.restoreAll();
  snapshots = [snapshot(NOW - 8 * 60000)];
  mock.timers.reset();
  mock.timers.enable({ apis: ["Date"], now: NOW });
  mock.method(globalThis, "fetch", openBus);
});

test("destination() keeps the last stop and its city", () => {
  assert.deepEqual(routes.map((r) => destination(r.route_long_name)),
    ["מסוף משה ארנס/הורדה-פתח תקווה", "הקוממיות-בת ים", "ירושלים/יצחק נבון-ירושלים"]);
  assert.equal(destination("A-City<->B-City-1#"), "B-City");
});

test("destination() is empty when there is no second end", () => {
  assert.equal(destination("A-City"), "");
  assert.equal(destination(""), "");
  assert.equal(destination(undefined), "");
});

test("rows dated in the future are excluded", async () => {
  assert.equal(new Date(ghost.recorded_at_time).getUTCFullYear(), 2037);
  rows = saved;
  const ids = (await liveVehicles({ box: area })).map((v) => v.id);
  assert.deepEqual(ids.sort(), ["2-31", "5-17091904"]);
});

test("a future row does not hide the real position of the same bus", async () => {
  rows = [bus, { ...bus, id: 1, lat: 32.09, recorded_at_time: ghost.recorded_at_time }];
  const found = await liveVehicles({ box: area });
  assert.deepEqual(found.map((v) => [v.lat, v.recordedAt]), [[bus.lat, bus.recorded_at_time]]);
});

test("a bus with several rows appears once, at its newest position", async () => {
  rows = [
    { ...bus, id: 1, lat: 32.07, recorded_at_time: minutesAgo(10) },
    { ...bus, id: 2, lat: 32.08, recorded_at_time: minutesAgo(8) },
    { ...bus, id: 3, lat: 32.075, recorded_at_time: minutesAgo(9) },
  ];
  const found = await liveVehicles({ box: area });
  assert.deepEqual(found.map((v) => [v.lat, v.recordedAt]), [[32.08, minutesAgo(8)]]);
});

test("the same vehicle number at two operators is two vehicles", async () => {
  rows = [bus, { ...bus, id: 1, siri_route__operator_ref: 3 }];
  assert.equal((await liveVehicles({ box: area })).length, 2);
});

test("without a vehicle number, rows are grouped by ride", async () => {
  const unnamed = { ...bus, siri_ride__vehicle_ref: null };
  rows = [unnamed, { ...unnamed, id: 1 }, { ...unnamed, id: 2, siri_ride__id: 7 }];
  assert.equal((await liveVehicles({ box: area })).length, 2);
});

test('the text "NaN" as a line name becomes empty', async () => {
  rows = [{ ...train, siri_route__line_ref: 44800 }, { ...bus, siri_route__line_ref: 2533 }];
  const found = await liveVehicles({ box: area });
  const pick = (ref: string) => { const v = found.find((x) => x.lineRef === ref)!; return [v.line, v.mode, v.destination]; };
  assert.deepEqual(pick("44800"), ["", "RAIL", "ירושלים/יצחק נבון-ירושלים"]);
  assert.deepEqual(pick("2533"), ["66", "BUS", "מסוף משה ארנס/הורדה-פתח תקווה"]);
});

// The last loaded minute is remembered for a while, so each of these runs on its own day.
function onDay(day: number) {
  const now = NOW + day * 864e5;
  mock.timers.setTime(now);
  return { now, before: (m: number) => new Date(now - m * 60000).toISOString().replace("Z", "+00:00") };
}

test("snapshotTime() reads the UTC minute", () => {
  assert.equal(snapshotTime("2026/12/31/12/53"), Date.parse("2026-12-31T12:53:00Z"));
  assert.ok(Number.isNaN(snapshotTime("latest")));
});

test("buses stay on the map when Open Bus runs later than usual", async () => {
  const { now, before } = onDay(1);
  // One row runs ahead of the rest, as in the real data.
  rows = [{ ...bus, recorded_at_time: before(22) }, { ...bus, siri_ride__vehicle_ref: "2", recorded_at_time: before(18) }];
  snapshots = [snapshot(now - 19 * 60000, "loading"), snapshot(now - 20 * 60000), snapshot(now - 21 * 60000)];
  assert.equal((await liveVehicles({ box: area })).length, 2);
});

test("positions from long before the last loaded minute are left out", async () => {
  const { now, before } = onDay(2);
  rows = [{ ...bus, recorded_at_time: before(30) }];
  snapshots = [snapshot(now - 20 * 60000)];
  assert.equal((await liveVehicles({ box: area })).length, 0);
});

test("positions that are far too late count as an outage", async () => {
  const { now } = onDay(3);
  snapshots = [snapshot(now - 60 * 60000)];
  await assert.rejects(liveVehicles({ box: area }), /60 minutes late/);
});

test("without the list of loaded minutes, the usual delay is assumed", async () => {
  const { before } = onDay(4);
  rows = [{ ...bus, recorded_at_time: before(10) }];
  snapshots = null;
  mock.method(console, "error", () => {});
  assert.equal((await liveVehicles({ box: area })).length, 1);
});
