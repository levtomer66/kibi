import type { Trip } from "./types";

// Places things on a time scale. Pure, so that it can be tested without a screen.

/** Minutes on the ruler of a stop. Departures must be loaded for at least this long, or its end looks empty. */
export const RULER = 30;

/** Puts badges on as few rows as possible, so that none cover each other. `at` rises. -1 means that there was no room. */
export function inRows(items: { at: number; width: number }[], most: number): number[] {
  const free: number[] = [];   // where each row is free again
  return items.map(({ at, width }) => {
    for (let r = 0; r < most; r++) {
      if (free[r] !== undefined && at - width / 2 < free[r]) continue;
      free[r] = at + width / 2;
      return r;
    }
    return -1;
  });
}

const STEPS = [5, 10, 15, 20, 30, 60, 120, 180, 360, 720, 1440].map((m) => m * 60000);
export type Axis = { from: number; to: number; ticks: number[] };
/** One scale for all trips, with at most `most` round times on it. */
export function axisOf(trips: Pick<Trip, "start" | "end">[], most = 4): Axis | null {
  const from = Math.min(...trips.map((t) => Date.parse(t.start))), to = Math.max(...trips.map((t) => Date.parse(t.end)));
  if (!Number.isFinite(from) || !(to > from)) return null;
  for (const step of STEPS) {
    const ticks: number[] = [];
    for (let t = Math.ceil(from / step) * step; t <= to && ticks.length <= most; t += step) ticks.push(t);
    if (ticks.length <= most) return { from, to, ticks };
  }
  return { from, to, ticks: [] };
}
/** Place on the scale in percent, never outside it. */
export const percent = (a: Axis, t: number) => Math.min(100, Math.max(0, ((t - a.from) / (a.to - a.from)) * 100));

/** Space before a departure, in rem. It grows with the wait, but a long night does not push everything off the screen. */
export const spaceFor = (wait: number) => Math.round(Math.min(4, Math.max(0, wait - 3) * 0.24) * 100) / 100;
