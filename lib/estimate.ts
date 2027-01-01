import { metres } from "./geo";
import type { TripDetails, Vehicle } from "./types";

/** PLAN.md, Phase 3 step 5. Real positions are 7 to 14 minutes old, so today this rejects nearly all of them. */
export const MAX_AGE_MINUTES = 5;

/** A bus further than this from the shape is on a detour, at the depot or on another trip. */
const MAX_OFF_SHAPE = 100;
/** Places this much further away than the nearest one are possible too: GPS error plus the width of a road. */
const GPS_SLACK = 30;
/** Possible places closer together than this along the shape count as one. */
const SAME_PLACE = 100;
/** A bus this close to a stop, along the shape, is at the stop. */
const AT_STOP = 30;
/** Buses often wait a little away from the first stop. */
const AT_START = 100;
/** Stops stand beside the road, and those in stations further away. */
const STOP_OFF_SHAPE = 150;
/** Two orders of the stops along the shape are equally good if they differ by less than this, in total. */
const STOP_SLACK = 10;

const MINUTE = 60000;
/** Outside these limits the match or the place is probably wrong. Buses run late far more than early. */
const MAX_EARLY = 10 * MINUTE, MAX_LATE = 60 * MINUTE;
/** To choose between places, one must fit the timetable better than the others by this much. */
const CLEARLY_BETTER = 10 * MINUTE;
/** In that comparison, a minute early counts as this many minutes late. */
const EARLY_WEIGHT = 3;
/** Places whose delays differ by less than this give the same answer. */
const SAME_DELAY = MINUTE;
/** Allowed difference between clocks, and how long an estimate may be overdue. */
const GRACE = MINUTE;

export type UnclearReason =
  | "bad-input"          // no such stop, or a time or position that cannot be read
  | "no-timetable"       // a needed timetable time is missing, or the times run backwards
  | "no-shape"           // the shape is missing or does not fit the stops
  | "recorded-in-future"
  | "before-start"       // on the route before the start: left early, or still driving to the first stop
  | "several-places"     // the shape passes here more than once and the time does not decide
  | "unlikely-delay"     // the only possible places mean a very early or very late bus
  | "stop-place"         // the shape passes the stop more than once: the bus may be before or after it
  | "overdue";           // it should have come by now, but no position shows that it did

export type Estimate =
  /** The bus comes between `arrival` and `latest`. `delaySeconds` is negative when it is early. `arrival` can be over already, `latest` by a minute at most. */
  | { status: "estimate"; arrival: string; latest: string; scheduled: string; delaySeconds: number; ageSeconds: number }
  | { status: "passed" }
  /** `overdueSeconds`: how long after its start time the bus was still at the first stop. */
  | { status: "not-started"; overdueSeconds: number }
  | { status: "too-old"; ageSeconds: number }
  | { status: "too-far"; metres: number }
  | { status: "unclear"; reason: UnclearReason };

type Point = { lat: number; lon: number };
/** A point on the shape: metres from its beginning, and how far away the real point is. */
type Spot = { along: number; off: number };
/** Where a stop is on the shape. `low` and `high` differ when it could be in several places. */
type Placed = { low: number; high: number; at?: number };
type Anchor = { at: number; arrival: number; departure: number };

const unclear = (reason: UnclearReason): Estimate => ({ status: "unclear", reason });
const time = (s?: string) => (s ? Date.parse(s) : NaN);
const firstValid = (...times: number[]) => times.find((t) => !Number.isNaN(t));

/**
 * Finds the rider's stop in the trip. A trip can visit a stop twice, so the
 * timetable time (`Departure.scheduled`) is needed too. Returns -1 if not found.
 */
export function stopIndex(trip: Pick<TripDetails, "stops">, stopId: string, scheduled: string): number {
  const wanted = Date.parse(scheduled);
  return trip.stops.findIndex((s) => s.id === stopId && (time(s.departure) === wanted || time(s.arrival) === wanted));
}

/**
 * Estimates when a bus reaches a stop: the timetable time there, plus the delay
 * that the bus had when its position was recorded. It rarely comes before that, but often later.
 *
 * `vehicle` must already be matched to the trip, with matchVehicle(). `stop` is
 * an index in `trip.stops`, because a trip can visit a stop twice. Every status
 * but "estimate" and "passed" means: show the timetable.
 *
 * `ahead` tells how long earlier buses took between two places of the route, in
 * milliseconds. With it the range is narrower and right more often.
 */
export function estimateArrival(
  trip: TripDetails, vehicle: Pick<Vehicle, "lat" | "lon" | "recordedAt">, stop: number, now: number | Date,
  { maxAgeMinutes = MAX_AGE_MINUTES, ahead }: { maxAgeMinutes?: number; ahead?: (from: number, to: number) => number | undefined } = {},
): Estimate {
  const recorded = time(vehicle.recordedAt), age = Number(now) - recorded, start = time(trip.start);
  if (!trip.stops[stop] || trip.stops.length < 2 || ![age, start, vehicle.lat, vehicle.lon].every(Number.isFinite)) return unclear("bad-input");
  if (age < -GRACE) return unclear("recorded-in-future");
  const ageSeconds = Math.max(0, Math.round(age / 1000));
  if (age > maxAgeMinutes * MINUTE) return { status: "too-old", ageSeconds };

  const lengths = measure(trip.path), placed = placeStops(trip, lengths);
  if (!placed) return unclear("no-shape");
  const anchors = timedStops(trip, placed, start);
  if (!anchors) return unclear("no-timetable");

  const spots = project(vehicle, trip.path, lengths);
  const off = Math.min(...spots.map((s) => s.off));
  const places = off > MAX_OFF_SHAPE ? [] : possiblePlaces(spots, off);
  // The second stop can be very close, and a bus there has started.
  const startZone = Math.min(AT_START, (anchors[1]?.at ?? Infinity) / 2);

  if (recorded < start) {
    const waiting = !places.length || places.some((p) => p <= startZone) || recorded < start - MAX_EARLY;
    return waiting ? { status: "not-started", overdueSeconds: 0 } : unclear("before-start");
  }
  if (!places.length) return { status: "too-far", metres: Math.round(off) };

  const chosen = choosePlaces(places.map((along) => ({ along, delay: delayAt(along, anchors, recorded) })));
  if (typeof chosen === "string") return unclear(chosen);
  if (chosen.every((p) => p.along <= startZone)) {
    return { status: "not-started", overdueSeconds: Math.round((recorded - start) / 1000) };
  }

  const { low, high } = placed[stop], last = stop === trip.stops.length - 1;
  // The bus cannot go beyond the last stop, so being there is enough.
  if (chosen.every((p) => (last ? p.along >= high - AT_STOP : p.along > high + AT_STOP))) return { status: "passed" };
  if (chosen.some((p) => p.along > low + AT_STOP)) return unclear(chosen.length > 1 ? "several-places" : "stop-place");

  const scheduled = firstValid(time(trip.stops[stop].arrival), time(trip.stops[stop].departure), stop === 0 ? start : NaN);
  const delay = chosen[0].delay;
  if (chosen.length > 1 && spread(chosen) > SAME_DELAY) return unclear("several-places");
  if (scheduled === undefined || delay === undefined) return unclear("no-timetable");
  const left = Math.max(0, scheduled + delay - recorded), pace = ownPace(recorded - start, delay);
  const before = low === high && left > 0 ? ahead?.(chosen[0].along, low) : undefined;
  const expected = before === undefined ? undefined : before * AHEAD_SHARE + left * pace * OWN_SHARE;
  const arrival = expected === undefined ? scheduled + delay : recorded + expected * SOONEST;
  const latest = expected === undefined ? arrival + left * (pace * 1.25 - 1) : recorded + expected * LATEST;
  if (latest < Number(now) - GRACE) return unclear("overdue");
  return {
    status: "estimate", arrival: new Date(arrival).toISOString(), scheduled: new Date(scheduled).toISOString(),
    delaySeconds: Math.round(delay / 1000), ageSeconds, latest: new Date(latest).toISOString(),
  };
}

/**
 * What the time of the buses ahead counts, and what this bus's own pace. Then how
 * far from the result the range begins and ends. Measured in docs/estimates.md.
 */
const AHEAD_SHARE = 0.67, OWN_SHARE = 0.28, SOONEST = 0.8, LATEST = 1.25;

/**
 * A late bus usually falls further behind. This says how many times longer than
 * planned the rest of the way takes at the pace of the bus until now. The range
 * without buses ahead goes a quarter beyond it. At the start of the way, where little is known, the usual pace of
 * all buses counts as well. Measured in docs/estimates.md.
 */
function ownPace(driven: number, delay: number): number {
  const usual = 8 * MINUTE, planned = Math.max(MINUTE, driven - delay);
  return Math.min(3, Math.max(1, (driven + usual * 1.4) / (planned + usual)));
}

type Place = { along: number; delay?: number };
const spread = (places: Place[]) => {
  const delays = places.map((p) => p.delay ?? NaN);
  return Math.max(...delays) - Math.min(...delays);
};

/** Keeps the places that fit the time of the position. Several are left when it does not decide. */
function choosePlaces(places: Place[]): Place[] | UnclearReason {
  // Without a timetable time a place cannot be judged, so it stays possible.
  const likely = places.filter((p) => p.delay === undefined || (p.delay >= -MAX_EARLY && p.delay <= MAX_LATE));
  if (!likely.length) return "unlikely-delay";
  if (likely.length === 1) return likely;
  if (likely.some((p) => p.delay === undefined)) return "several-places";
  const misfit = ({ delay = 0 }: Place) => (delay < 0 ? -delay * EARLY_WEIGHT : delay);
  const [best, next] = [...likely].sort((a, b) => misfit(a) - misfit(b));
  return misfit(next) - misfit(best) >= CLEARLY_BETTER ? [best] : likely;
}

/** Metres from the beginning of the shape to each of its points. */
function measure(path: TripDetails["path"]): number[] {
  let total = 0;
  return path.map(([lon, lat], i) => (total += i ? metres({ lon: path[i - 1][0], lat: path[i - 1][1] }, { lon, lat }) : 0));
}

/** The nearest point on every piece of the shape, in order. */
function project(p: Point, path: TripDetails["path"], lengths: number[]): Spot[] {
  const ky = 111320, kx = ky * Math.cos((p.lat * Math.PI) / 180);
  return path.slice(1).map(([lon, lat], i) => {
    const ax = (path[i][0] - p.lon) * kx, ay = (path[i][1] - p.lat) * ky;
    const dx = (lon - p.lon) * kx - ax, dy = (lat - p.lat) * ky - ay, square = dx * dx + dy * dy;
    const t = square ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / square)) : 0;
    return { along: lengths[i] + t * (lengths[i + 1] - lengths[i]), off: Math.hypot(ax + t * dx, ay + t * dy) };
  });
}

/** One place for each time that the shape passes near the bus. */
function possiblePlaces(spots: Spot[], nearest: number): number[] {
  const groups: Spot[][] = [];
  for (const s of spots) {
    if (s.off > Math.min(nearest + GPS_SLACK, MAX_OFF_SHAPE)) continue;
    const group = groups.at(-1);
    if (group && s.along - group.at(-1)!.along <= SAME_PLACE) group.push(s); else groups.push([s]);
  }
  return groups.map((g) => g.reduce((a, b) => (b.off < a.off ? b : a)).along);
}

/**
 * Puts the stops on the shape in travel order, as close to it as possible.
 * The order tells apart two visits to a stop, and the two sides of a road.
 * The shape runs from the first stop to the last, so those two are known.
 */
function placeStops(trip: TripDetails, lengths: number[]): Placed[] | null {
  const { stops, path } = trip, total = lengths.at(-1) ?? 0;
  const near = (p: Point, end?: [number, number]) => end !== undefined && metres(p, { lon: end[0], lat: end[1] }) <= STOP_OFF_SHAPE;
  if (path.length < 2 || !total || !near(stops[0], path[0]) || !near(stops.at(-1)!, path.at(-1))) return null;

  const placed: Placed[] = stops.map(() => ({ low: 0, high: total }));
  placed[0] = { low: 0, high: 0, at: 0 };
  placed[stops.length - 1] = { low: total, high: total, at: total };

  const middle = stops.slice(1, -1).map((s, i) => ({ index: i + 1, spots: project(s, path, lengths).filter((x) => x.off <= STOP_OFF_SHAPE) }))
    .filter((m) => m.spots.length);
  // costs[i][j]: the least total distance of stops 0 to i from the shape, with stop i at its spot j.
  const forward = pathCosts(middle.map((m) => m.spots));
  const backward = pathCosts(middle.map((m) => m.spots.map((s) => ({ along: -s.along, off: s.off })).reverse()).reverse())
    .reverse().map((row) => row.reverse());
  for (const [i, { index, spots }] of middle.entries()) {
    const cost = spots.map((s, j) => forward[i][j] + backward[i][j] - s.off), least = Math.min(...cost);
    if (!Number.isFinite(least)) return null; // the stops are in another order than the shape
    const good = spots.filter((_, j) => cost[j] <= least + STOP_SLACK);
    const at = spots[cost.indexOf(least)].along;
    placed[index] = good.at(-1)!.along - good[0].along <= STOP_OFF_SHAPE
      ? { low: at, high: at, at } : { low: good[0].along, high: good.at(-1)!.along };
  }
  // A stop far from the shape is somewhere between its neighbours.
  const known = new Set([0, stops.length - 1, ...middle.map((m) => m.index)]);
  for (let i = 1; i < stops.length - 1; i++) if (!known.has(i)) placed[i].low = placed[i - 1].low;
  for (let i = stops.length - 2; i > 0; i--) if (!known.has(i)) placed[i].high = placed[i + 1].high;
  return placed;
}

/** Each row holds the spots of one stop, sorted by `along`. A stop cannot come before the previous one. */
function pathCosts(rows: Spot[][]): number[][] {
  const costs: number[][] = [];
  rows.forEach((spots, i) => {
    let best = i ? Infinity : 0, k = 0;
    costs.push(spots.map((s) => {
      while (i && k < rows[i - 1].length && rows[i - 1][k].along <= s.along) best = Math.min(best, costs[i - 1][k++]);
      return best + s.off;
    }));
  });
  return costs;
}

/** The stops with a known place and time. Null if the times run backwards. */
function timedStops(trip: TripDetails, placed: Placed[], start: number): Anchor[] | null {
  const anchors: Anchor[] = [];
  let before = start;
  for (const [i, s] of trip.stops.entries()) {
    const arrival = i ? firstValid(time(s.arrival), time(s.departure)) : start;
    const departure = i ? firstValid(time(s.departure), time(s.arrival)) : start;
    if (arrival === undefined || departure === undefined) continue;
    if (arrival < before || departure < arrival) return null;
    before = departure;
    const at = placed[i].at;
    // Two stops placed almost equally well can be a few metres out of order.
    if (at !== undefined) anchors.push({ at: Math.max(at, anchors.at(-1)?.at ?? 0), arrival, departure });
  }
  return anchors;
}

/** How late the bus was at this place. Undefined after the last stop that has a time. */
function delayAt(along: number, anchors: Anchor[], recorded: number): number | undefined {
  // At a stop with a planned wait, any time during the wait is on time.
  const wait = anchors.find((a) => a.departure > a.arrival && Math.abs(a.at - along) <= AT_STOP);
  if (wait) return recorded < wait.arrival ? recorded - wait.arrival : Math.max(0, recorded - wait.departure);
  const next = anchors.findIndex((a) => a.at >= along);
  if (next < 0) return undefined;
  const b = anchors[next], a = anchors[next - 1];
  if (!a || b.at === a.at) return recorded - b.arrival;
  return recorded - (a.departure + ((along - a.at) / (b.at - a.at)) * (b.arrival - a.departure));
}
