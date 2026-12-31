import type { Departure } from "./types";

const same = (d: Departure) => `${d.tripId}|${Date.parse(d.scheduled)}`;

/**
 * Puts the estimates into the list of a stop, in order of time. A late bus is
 * no longer in the list, because its planned time is over, so it is added.
 * What the source calls real time or cancelled is never replaced.
 */
export function withEstimates(board: Departure[], estimates: Departure[] = []): Departure[] {
  const known = new Map(estimates.map((e) => [same(e), e]));
  const list = board.map((d) => {
    const e = d.tripId ? known.get(same(d)) : undefined;
    known.delete(same(d));
    return e && !d.realTime && !d.cancelled ? { ...d, time: e.time, estimate: e.estimate } : d;
  });
  for (const e of known.values()) if (e.estimate && !("passed" in e.estimate)) list.push(e);
  return list.sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
}
