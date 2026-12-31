import { metres } from "./geo";
import type { Leg, Trip } from "./types";

// "Get off soon": follows the rider's position along a planned trip. Pure, so that rides can be simulated in tests.

export type Fix = { lat: number; lon: number; accuracy: number; speed?: number | null };
/** `leg` counts rides only, without the walks. `metres` is the distance to the stop to get off at. */
export type Watch = { leg: number; near: boolean; metres: number | null; over: boolean };

export const ridesOf = (trip: Trip): Leg[] => trip.legs.filter((l) => l.mode !== "WALK");
const RAIL = /RAIL|SUBURBAN|LONG_DISTANCE/;
const WARN_SECONDS = 100;

/** How far before the stop to warn: enough time to stand up, but never most of a short ride. */
export function warnAt(ride: Leg, speed?: number | null): number {
  const base = RAIL.test(ride.mode) ? 3000 : 500;
  return Math.min(Math.max(base, (speed ?? 0) * WARN_SECONDS), metres(ride.from, ride.to) * 0.4);
}

/** Metres from a point to the drawn route of a ride. */
export function offRoute(ride: Leg, p: { lat: number; lon: number }): number {
  const k = 111320, c = Math.cos((p.lat * Math.PI) / 180);
  const line: [number, number][] = ride.path.length > 1 ? ride.path : [[ride.from.lon, ride.from.lat], [ride.to.lon, ride.to.lat]];
  const pts = line.map(([lon, lat]) => [(lon - p.lon) * k * c, (lat - p.lat) * k]);
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], dx = pts[i][0] - ax, dy = pts[i][1] - ay, len = dx * dx + dy * dy;
    const t = len ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}

/** The alert makes sense only around the time of the trip. */
export const isNow = (trip: Trip, now: number) => now > Date.parse(trip.start) - 30 * 60000 && now < Date.parse(trip.end) + 60 * 60000;

/** Null while the position is too rough to say anything. */
export function begin(rides: Leg[], fix: Fix): Watch | null {
  if (!rides.length || !usable(rides[0], fix)) return null;
  // Someone may turn it on in the second bus. At a transfer both rides are close: the earlier one wins only if its stop is still ahead.
  const far = rides.map((r) => offRoute(r, fix)), closest = Math.min(...far);
  const leg = rides.findIndex((r, i) => far[i] <= closest + 100 && (i === rides.length - 1 || metres(r.to, fix) > 150));
  return follow(rides, { leg: leg < 0 ? 0 : leg, near: false, metres: null, over: false }, fix);
}

const usable = (ride: Leg, fix: Fix) => fix.accuracy <= Math.max(200, warnAt(ride) / 2);

/** The next state after a new position. `near` turns on once per ride and stays on until the rider has left the stop. */
export function follow(rides: Leg[], w: Watch, fix: Fix): Watch {
  const ride = rides[w.leg];
  if (w.over || !ride || !usable(ride, fix)) return w;
  const left = metres(fix, ride.to), limit = warnAt(ride, fix.speed);
  if (w.near && left > Math.max(limit, 500) * 1.5) return nextRide(rides, w);
  return { ...w, metres: Math.round(left), near: w.near || left <= limit };
}

/** The rider got off, or has clearly left the stop. */
export function nextRide(rides: Leg[], w: Watch): Watch {
  return w.leg + 1 < rides.length ? { leg: w.leg + 1, near: false, metres: null, over: false } : { ...w, near: false, over: true };
}
