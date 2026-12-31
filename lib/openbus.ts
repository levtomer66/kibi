import { getJson, type Box } from "./http";
import type { Vehicle } from "./types";

// Live bus positions. To switch to the ministry's own feed later, replace this
// file and keep the liveVehicles() signature: nothing else needs to change.
const BASE = process.env.OPENBUS_URL ?? "https://open-bus-stride-api.hasadna.org.il";
const HEADERS = { "User-Agent": `Baderech/0.1 (${process.env.CONTACT ?? "contact not set"})`, Accept: "application/json" };
const WINDOW_MINUTES = 10;

type RawLocation = {
  id: number; lat: number; lon: number; bearing: number | null; recorded_at_time: string;
  siri_route__line_ref: number; siri_ride__vehicle_ref?: string | null; siri_ride__id?: number;
};
type RawRoute = { line_ref: number; route_short_name?: string; route_long_name?: string; agency_name?: string };
type LineInfo = { line: string; destination: string; agency: string };

const lines = new Map<string, LineInfo>();

const list = <T,>(path: string, params: Record<string, string>) =>
  getJson<T[]>("openbus", `${BASE}/${path}/list?${new URLSearchParams(params)}`, HEADERS, 20000);

/** "A-City<->B-City-1#" becomes "B-City". */
export function destination(longName = ""): string {
  const end = longName.split("<->")[1] ?? "";
  return end.replace(/-[^-]{1,3}$/, "").trim();
}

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
      line: r.route_short_name ?? "", destination: destination(r.route_long_name), agency: r.agency_name ?? "",
    });
  }));
}

export async function liveVehicles(where: { box?: Box; lineRef?: string }): Promise<Vehicle[]> {
  const params: Record<string, string> = {
    recorded_at_time_from: new Date(Date.now() - WINDOW_MINUTES * 60000).toISOString(),
    order_by: "recorded_at_time desc", limit: "1500",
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
    const key = r.siri_ride__vehicle_ref || `ride-${r.siri_ride__id ?? r.id}`;
    if (!latest.has(key)) latest.set(key, r);
  }
  const refs = [...new Set([...latest.values()].map((r) => String(r.siri_route__line_ref)))];
  // Positions are still useful if the line names cannot be loaded.
  await loadLines(refs).catch((e) => console.error("line names", e));

  return [...latest].map(([id, r]) => {
    const ref = String(r.siri_route__line_ref), info = lines.get(ref);
    return {
      id, lat: r.lat, lon: r.lon, bearing: r.bearing !== null && r.bearing >= 0 ? r.bearing : null, lineRef: ref,
      line: info?.line ?? "", destination: info?.destination ?? "", agency: info?.agency ?? "", recordedAt: r.recorded_at_time,
    };
  });
}
