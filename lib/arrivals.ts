import { estimateArrival, stopIndex } from "./estimate";
import type { Box } from "./http";
import { matchVehicle } from "./match";
import { liveVehicles } from "./openbus";
import { stopTimes, tripDetails } from "./transitous";
import type { Departure, StopTime, Vehicle } from "./types";

// Estimated times for one stop, from where the buses were some minutes ago.
// How far off they are was measured in docs/estimates.md. Change the numbers
// here only after measuring again.

/** Positions arrive 7 to 14 minutes late. Older than this they say too little. */
const MAX_AGE = 18;
/** Late buses are missing from a list that starts now, so we look back too. Minutes. */
const BACK = 40, AHEAD = 35;
/** Degrees around the stop, about 5 km. Buses further away are too far in the future to guess. */
const AROUND = 0.05;
/** Trips loaded for one answer. They are kept, so the next answers need only the new ones. */
const MOST_TRIPS = 30, AT_ONCE = 4;

/** Trip ids begin with the day and time of the first departure in Israel, such as "20261231_17:20_". */
export function startOf(iso: string): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}${p.month}${p.day}_${p.hour}:${p.minute}_`;
}

/** Remembers answers for a short time, so that several riders and stops share them. */
function kept<T>(seconds: number, load: (key: string) => Promise<T>) {
  const all = new Map<string, { at: number; value: Promise<T> }>();
  return (key: string) => {
    const now = Date.now(), old = all.get(key);
    if (old && now - old.at < seconds * 1000) return old.value;
    for (const [k, v] of all) if (now - v.at >= seconds * 1000) all.delete(k);
    const value = load(key);
    all.set(key, { at: now, value });
    value.catch(() => { if (all.get(key)?.value === value) all.delete(key); });
    return value;
  };
}
const timetable = kept(120, (stopId) => stopTimes(stopId, { n: "1", window: String((BACK + AHEAD) * 60), time: new Date(Date.now() - BACK * 60000).toISOString() }));
const buses = kept(30, (key) => { const [south, west, north, east] = key.split(",").map(Number); return liveVehicles({ box: { south, west, north, east } }); });
const boxAround = ({ lat, lon }: { lat: number; lon: number }): Box => {
  const r = (x: number) => Math.round(x * 100) / 100;
  return { south: r(lat - AROUND), west: r(lon - AROUND), north: r(lat + AROUND), east: r(lon + AROUND) };
};

/** The departures of a stop that we can say something about. The others keep their timetable time. */
export async function estimates(stopId: string): Promise<Departure[]> {
  const planned = (await timetable(stopId)).filter((d) => d.mode === "BUS" && !d.realTime && !d.cancelled && d.lineRef && d.tripId);
  if (!planned.length) return [];
  const b = boxAround(planned[0].at), vehicles = await buses([b.south, b.west, b.north, b.east].join());
  // The trip id tells which departures have a bus on the road, before anything is loaded for them.
  const running = new Set(vehicles.flatMap((v) => (v.scheduledStart ? [startOf(v.scheduledStart) + v.lineRef] : [])));
  const known = planned.filter((d) => running.has(d.tripId!.slice(0, 15) + d.lineRef)).slice(0, MOST_TRIPS);

  const found: Departure[] = [];
  const queue = [...known];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let d = queue.shift(); d; d = queue.shift()) {
      const e = await estimateOne(d, vehicles).catch((x) => { console.error("estimate", x); return null; });
      if (e) found.push(e);
    }
  }));
  return found;
}

async function estimateOne({ at, ...d }: StopTime, vehicles: Vehicle[]): Promise<Departure | null> {
  const trip = await tripDetails(d.tripId!), match = matchVehicle(trip, vehicles);
  const stop = at.id ? stopIndex(trip, at.id, d.scheduled) : -1;
  if (match.status !== "matched" || stop < 0) return null;
  const e = estimateArrival(trip, match.vehicle, stop, Date.now(), { maxAgeMinutes: MAX_AGE });
  if (e.status === "passed") return { ...d, estimate: { passed: true } };
  return e.status === "estimate" ? { ...d, time: new Date(Math.max(Date.parse(e.arrival), Date.now())).toISOString(), estimate: { from: match.vehicle.recordedAt, latest: e.latest } } : null;
}
