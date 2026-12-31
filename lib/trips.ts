import type { Trip } from "./types";

export type Order = "time" | "fast" | "changes" | "walk";

export const walkMinutes = (t: Trip) => t.legs.reduce((sum, l) => sum + (l.mode === "WALK" ? l.minutes : 0), 0);

const byTime = (a: Trip, b: Trip) => Date.parse(a.start) - Date.parse(b.start) || Date.parse(a.end) - Date.parse(b.end);
const rules: Record<Order, (a: Trip, b: Trip) => number> = {
  time: byTime,
  fast: (a, b) => a.minutes - b.minutes,
  changes: (a, b) => a.transfers - b.transfers || a.minutes - b.minutes,
  walk: (a, b) => walkMinutes(a) - walkMinutes(b) || a.minutes - b.minutes,
};
/** Trips that are equal by the chosen rule stay in order of time. */
export const sortTrips = (trips: Trip[], order: Order): Trip[] => [...trips].sort((a, b) => rules[order](a, b) || byTime(a, b));

/** Adds a page of earlier or later trips, without repeating any. */
export function mergeTrips(old: Trip[], more: Trip[]): Trip[] {
  const known = new Set(old.map((t) => t.id));
  return [...old, ...more.filter((t) => !known.has(t.id))];
}
