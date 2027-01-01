import type { Past } from "./types";

// How long the buses ahead really took on the same piece of road: the best sign
// of how the traffic is now. Measured in docs/estimates.md.

const MINUTE = 60000;
/** How many buses count, the last ones first. */
export const MOST = 4;
/** With a longer silence around a place, we do not know when the bus was there. */
const MAX_GAP = 3 * MINUTE;
/** Positions jump back a little. More than this is a mistake. Metres. */
const MAX_BACK = 150;

type Seen = { at: number; along: number };

/** The places of one ride in order of time. Null when two buses report it, or when it jumps back. */
function track(ride: Past[]): Seen[] | null {
  if (new Set(ride.map((p) => p.vehicle)).size > 1) return null;
  const seen: Seen[] = [];
  for (const p of ride.filter((x) => x.along !== undefined).map((x) => ({ at: Date.parse(x.recordedAt), along: x.along! })).sort((a, b) => a.at - b.at)) {
    const before = seen.at(-1);
    if (before && p.along < before.along - MAX_BACK) return null;
    if (before?.at !== p.at) seen.push({ at: p.at, along: Math.max(p.along, before?.along ?? 0) });
  }
  return seen;
}

/** When the bus came past this place, between two of its positions. */
function when(seen: Seen[], along: number): number | undefined {
  const i = seen.findIndex((p, k) => k > 0 && seen[k - 1].along < along && p.along >= along);
  if (i < 0 || seen[i].at - seen[i - 1].at > MAX_GAP) return undefined;
  const a = seen[i - 1], b = seen[i];
  return a.at + ((b.at - a.at) * (along - a.along)) / (b.along - a.along);
}

/**
 * The middle time, in milliseconds, that the last buses needed between two places
 * of their route, in metres from its beginning. Undefined when none was seen at both.
 */
export function timeBetween(rides: Past[][], from: number, to: number): number | undefined {
  const took = rides.flatMap((ride) => {
    const seen = track(ride), start = seen && when(seen, from), end = seen && when(seen, to);
    return start && end && end > start ? [{ end, time: end - start }] : [];
  }).sort((a, b) => b.end - a.end).slice(0, MOST).map((t) => t.time).sort((a, b) => a - b);
  const half = took.length >> 1;
  return took.length ? (took.length % 2 ? took[half] : (took[half - 1] + took[half]) / 2) : undefined;
}
