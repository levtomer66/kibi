import { metres } from "./geo";
import type { Past, StopTime } from "./types";

// Estimates for buses that have not left yet, from how late the buses before
// them on the same line reached the same stop. Measured in docs/estimates.md:
// measure again before changing a number.

const MINUTE = 60000;
/** How far back a bus still says something about the next one, and how many buses count. */
export const HISTORY = 90;
const MOST = 4;
/** A bus that was never this close did not stop here. Metres. */
const NEAR = 200;
/** A bigger difference from the timetable is probably a wrong match. Minutes. */
const MAX_OFF = 45;
/** After this many minutes past the planned time, too many of the buses have already come. */
const OVERDUE = 3;

export type Pass = { at: number; late: number };
/** The same line at the same stop: one search can cover both sides of a street. */
export const sameLine = (d: StopTime) => `${d.at.id}|${d.lineRef}`;

/** When earlier buses were nearest to the stop, compared with the timetable. `keyOf` names the ride of a position as trip ids begin. */
export function passes(planned: StopTime[], positions: Past[], keyOf: (p: Past) => string): Map<string, Pass[]> {
  const rides = Map.groupBy(positions, keyOf), found = new Map<string, Pass[]>();
  for (const d of planned) {
    const ride = rides.get(d.tripId!.slice(0, 15) + d.lineRef);
    // Two buses that report the same ride: one of them is wrong, and we cannot tell which.
    if (!ride || new Set(ride.map((p) => p.vehicle)).size > 1) continue;
    const near = ride.map((p) => ({ far: metres(p, d.at), at: Date.parse(p.recordedAt) })).reduce((a, b) => (b.far < a.far ? b : a));
    const late = (near.at - Date.parse(d.scheduled)) / MINUTE;
    if (near.far >= NEAR || Math.abs(late) > MAX_OFF) continue;
    found.set(sameLine(d), [...(found.get(sameLine(d)) ?? []), { at: near.at, late }]);
  }
  return found;
}

/** From half of the smallest delay to two minutes more than the largest. Null when there is nothing to go by. */
export function expected(before: Pass[] = [], scheduled: number, now: number): { time: number; latest: number; from: number } | null {
  const last = before.filter((p) => p.at <= now && p.at > now - HISTORY * MINUTE).sort((a, b) => b.at - a.at).slice(0, MOST);
  if (!last.length || now > scheduled + OVERDUE * MINUTE) return null;
  const late = last.map((p) => p.late);
  const latest = scheduled + (Math.max(0, ...late) + 2) * MINUTE;
  if (latest < now) return null;
  return { time: Math.max(now, scheduled + Math.max(0, Math.min(...late)) * 0.5 * MINUTE), latest, from: last[0].at };
}
