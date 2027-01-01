import { getJson, UpstreamError, type Box } from "./http";
import type { Past, Vehicle } from "./types";

// Live bus positions. To switch to the ministry's own feed later, replace this
// file and keep the liveVehicles() signature: nothing else needs to change.
const BASE = process.env.OPENBUS_URL ?? "https://open-bus-stride-api.hasadna.org.il";
const HEADERS = { "User-Agent": `ToKibinimat/0.1 (${process.env.CONTACT ?? "contact not set"})`, Accept: "application/json" };
// Open Bus loads positions late, and the delay changes: 7 to 14 minutes on
// 2026-12-31. So we look back from the last minute it loaded, not from now.
const AREA_MINUTES = 5, LINE_MINUTES = 12;
const USUAL_DELAY = 8, MAX_DELAY = 45;

type RawLocation = {
  id: number; lat: number; lon: number; bearing: number | null; recorded_at_time: string;
  siri_route__line_ref: number; siri_route__operator_ref?: number; siri_ride__vehicle_ref?: string | null; siri_ride__id?: number;
  siri_ride__scheduled_start_time?: string | null; distance_from_journey_start?: number | null;
};
type RawSnapshot = { snapshot_id: string; etl_status: string };
type RawRoute = { line_ref: number; route_short_name?: string; route_long_name?: string; agency_name?: string; route_type?: string };
type LineInfo = { line: string; destination: string; agency: string; mode: string };

const lines = new Map<string, LineInfo>();

const list = <T,>(path: string, params: Record<string, string>) =>
  getJson<T[]>("openbus", `${BASE}/${path}/list?${new URLSearchParams(params)}`, HEADERS, 25000);

/** "A-City<->B-City-1#" becomes "B-City". */
export function destination(longName = ""): string {
  const end = longName.split("<->")[1] ?? "";
  return end.replace(/-[^-]{1,3}$/, "").trim();
}

// GTFS route types. Trains and light rail report positions too, not only buses.
const modes: Record<string, string> = { "0": "TRAM", "1": "SUBWAY", "2": "RAIL" };
// Trains have no line number, and Open Bus sends that as the text "NaN".
const text = (s?: string | null) => (!s || s === "NaN" ? "" : s);

async function loadLines(refs: string[]) {
  const missing = refs.filter((r) => !lines.has(r));
  if (!missing.length) return;
  // Yesterday is included because today's timetable may not be loaded yet.
  const day = (offset: number) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);
  const batches: string[][] = [];
  for (let i = 0; i < missing.length; i += 80) batches.push(missing.slice(i, i + 80));
  await Promise.all(batches.map(async (batch) => {
    const rows = await list<RawRoute>("gtfs_routes", { line_refs: batch.join(","), date_from: day(-1), date_to: day(0), limit: "400" });
    for (const r of rows) lines.set(String(r.line_ref), {
      line: text(r.route_short_name), destination: destination(text(r.route_long_name)), agency: text(r.agency_name),
      mode: modes[r.route_type ?? ""] ?? "BUS",
    });
  }));
}

/** Snapshot ids are UTC minutes, such as "2026/12/31/12/53". */
export function snapshotTime(id: string): number {
  const m = /^(\d{4})\/(\d\d)\/(\d\d)\/(\d\d)\/(\d\d)$/.exec(id);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : NaN;
}

let loaded = { time: 0, checked: 0 };
/** The last minute that Open Bus finished loading. Remembered for 30 seconds. */
async function lastLoaded(): Promise<number> {
  const now = Date.now();
  if (Math.abs(now - loaded.checked) > 30000) {
    try {
      const rows = await getJson<RawSnapshot[]>("openbus", `${BASE}/siri_snapshots/list?${new URLSearchParams({ order_by: "id desc", limit: "10" })}`, HEADERS, 8000);
      const times = rows.filter((r) => r.etl_status === "loaded").map((r) => snapshotTime(r.snapshot_id)).filter((t) => t <= now);
      if (times.length) loaded = { time: Math.max(...times), checked: now };
    } catch (e) { console.error("snapshots", e); }
  }
  // Without an answer, use the last one if it is recent, or else the usual delay.
  return Math.abs(now - loaded.checked) < 300000 ? loaded.time : now - USUAL_DELAY * 60000;
}

/** All positions in a box in the last minutes, newest first, to see when buses passed. In a big box, name the rides. */
export async function pastPositions(box: Box, minutes: number, rides?: number[]): Promise<Past[]> {
  const rows = await list<RawLocation>("siri_vehicle_locations", {
    lat__greater_or_equal: String(box.south), lat__lower_or_equal: String(box.north), lon__greater_or_equal: String(box.west), lon__lower_or_equal: String(box.east),
    recorded_at_time_from: new Date(Date.now() - minutes * 60000).toISOString(), recorded_at_time_to: new Date(Date.now() + 60000).toISOString(),
    order_by: "recorded_at_time desc", limit: "8000", ...(rides && { siri_rides__ids: rides.join(",") }),
  });
  return rows.flatMap((r) => (r.lat && r.lon && r.siri_ride__scheduled_start_time
    ? [{ lat: r.lat, lon: r.lon, lineRef: String(r.siri_route__line_ref), vehicle: r.siri_ride__vehicle_ref ?? "", recordedAt: r.recorded_at_time, scheduledStart: r.siri_ride__scheduled_start_time,
      ride: r.siri_ride__id, along: r.distance_from_journey_start ?? undefined }] : []));
}

export async function liveVehicles(where: { box?: Box; lineRef?: string }): Promise<Vehicle[]> {
  const newest = await lastLoaded(), delay = Math.round((Date.now() - newest) / 60000);
  // Positions this old would mislead. The page then says that they are not available.
  if (delay > MAX_DELAY) throw new UpstreamError("openbus", 504, `positions are ${delay} minutes late`);
  const params: Record<string, string> = {
    recorded_at_time_from: new Date(newest - (where.lineRef ? LINE_MINUTES : AREA_MINUTES) * 60000).toISOString(),
    // Some old rows are dated years ahead. Without an upper limit they come first.
    recorded_at_time_to: new Date(Date.now() + 60000).toISOString(),
    order_by: "recorded_at_time desc", limit: "4000",
  };
  if (where.box) {
    params.lat__greater_or_equal = String(where.box.south); params.lat__lower_or_equal = String(where.box.north);
    params.lon__greater_or_equal = String(where.box.west); params.lon__lower_or_equal = String(where.box.east);
  }
  if (where.lineRef) params.siri_routes__line_ref = where.lineRef;
  const rows = await list<RawLocation>("siri_vehicle_locations", params);

  // Newest first, so the first row for each bus is its latest position.
  const latest = new Map<string, RawLocation>();
  for (const r of rows) {
    if (!r.lat || !r.lon) continue;
    const key = r.siri_ride__vehicle_ref ? `${r.siri_route__operator_ref ?? ""}-${r.siri_ride__vehicle_ref}` : `ride-${r.siri_ride__id ?? r.id}`;
    if (!latest.has(key)) latest.set(key, r);
  }
  const refs = [...new Set([...latest.values()].map((r) => String(r.siri_route__line_ref)))];
  // Positions are still useful if the line names cannot be loaded.
  await loadLines(refs).catch((e) => console.error("line names", e));

  return [...latest].map(([id, r]) => {
    const ref = String(r.siri_route__line_ref), info = lines.get(ref);
    return {
      id, lat: r.lat, lon: r.lon, bearing: r.bearing !== null && r.bearing >= 0 ? r.bearing : null, lineRef: ref, mode: info?.mode ?? "BUS",
      line: info?.line ?? "", destination: info?.destination ?? "", agency: info?.agency ?? "", recordedAt: r.recorded_at_time,
      scheduledStart: r.siri_ride__scheduled_start_time ?? undefined,
    };
  });
}
