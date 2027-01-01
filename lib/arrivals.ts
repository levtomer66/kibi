import { estimateArrival, stopIndex } from "./estimate";
import { expected, HISTORY, passes, sameLine } from "./history";
import type { Box } from "./http";
import { matchVehicle } from "./match";
import { liveVehicles, pastPositions } from "./openbus";
import { stopTimes, tripDetails } from "./transitous";
import type { Departure, StopTime, Vehicle } from "./types";

// Estimated times for one stop, from where the buses were some minutes ago. Buses
// that have not left yet are judged by the buses before them (lib/history.ts).
// How far off they are was measured in docs/estimates.md. Change the numbers
// here only after measuring again.

/** Positions arrive 7 to 14 minutes late. Older than this they say too little. */
const MAX_AGE = 18;
/** Late buses are missing from a list that starts now, so we look back too. Minutes. */
const BACK = 40, AHEAD = 35;
/** Buses that passed in the last 90 minutes were planned up to 45 minutes before that. */
const PLANNED_BACK = HISTORY + 45;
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
const timetable = kept(120, (stopId) => stopTimes(stopId, { n: "1", window: String((PLANNED_BACK + AHEAD) * 60), time: new Date(Date.now() - PLANNED_BACK * 60000).toISOString() }));
const buses = kept(30, (key) => { const [south, west, north, east] = key.split(",").map(Number); return liveVehicles({ box: { south, west, north, east } }); });
/** Enough to see every bus that stops here. In degrees, about 250 m. */
const CLOSE = 0.0025;
const past = kept(180, (key) => { const [lat, lon] = key.split(",").map(Number); return pastPositions({ south: lat - CLOSE, west: lon - CLOSE, north: lat + CLOSE, east: lon + CLOSE }, HISTORY + 15); });
const boxAround = ({ lat, lon }: { lat: number; lon: number }): Box => {
  const r = (x: number) => Math.round(x * 100) / 100;
  return { south: r(lat - AROUND), west: r(lon - AROUND), north: r(lat + AROUND), east: r(lon + AROUND) };
};

/** The departures of a stop that we can say something about. The others keep their timetable time. */
export async function estimates(stopId: string): Promise<Departure[]> {
  const rides = (await timetable(stopId)).filter((d) => d.mode === "BUS" && !d.cancelled && d.lineRef && d.tripId);
  const planned = rides.filter((d) => !d.realTime && Date.parse(d.scheduled) > Date.now() - BACK * 60000);
  if (!planned.length) return [];
  // Asked for now and used at the end. Without it the buses on the road still get their estimates.
  const earlier = past([planned[0].at.lat, planned[0].at.lon].join()).catch((e) => { console.error("earlier buses", e); return []; });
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
  const done = new Set(found.map((d) => d.id));
  return [...found, ...notLeft(planned.filter((d) => !done.has(d.id)), passes(rides, await earlier, (p) => startOf(p.scheduledStart) + p.lineRef), vehicles)];
}

/** Buses that left after the newest position we have, or did not leave yet. */
function notLeft(planned: StopTime[], before: ReturnType<typeof passes>, vehicles: Vehicle[]): Departure[] {
  const now = Date.now(), seen = Math.max(...vehicles.map((v) => Date.parse(v.recordedAt)));
  // With older positions we cannot tell who left. Without any, that is -Infinity.
  if (seen < now - MAX_AGE * 60000) return [];
  const newest = startOf(new Date(seen).toISOString());
  return planned.flatMap(({ at, ...d }) => {
    const start = d.tripId!.slice(0, 15);
    // At its first stop a bus leaves on time.
    if (start <= newest || start === startOf(d.scheduled)) return [];
    const e = expected(before.get(sameLine({ at, ...d })), Date.parse(d.scheduled), now);
    return e ? [{ ...d, time: new Date(e.time).toISOString(), estimate: { from: new Date(e.from).toISOString(), latest: new Date(e.latest).toISOString() } }] : [];
  });
}

async function estimateOne({ at, ...d }: StopTime, vehicles: Vehicle[]): Promise<Departure | null> {
  const trip = await tripDetails(d.tripId!), match = matchVehicle(trip, vehicles);
  const stop = at.id ? stopIndex(trip, at.id, d.scheduled) : -1;
  if (match.status !== "matched" || stop < 0) return null;
  const e = estimateArrival(trip, match.vehicle, stop, Date.now(), { maxAgeMinutes: MAX_AGE });
  if (e.status === "passed") return { ...d, estimate: { passed: true } };
  return e.status === "estimate" ? { ...d, time: new Date(Math.max(Date.parse(e.arrival), Date.now())).toISOString(), estimate: { from: match.vehicle.recordedAt, latest: e.latest } } : null;
}
