import type { TripDetails, Vehicle } from "./types";

export type Match =
  | { status: "matched"; vehicle: Vehicle }
  | { status: "none" }
  | { status: "several"; count: number };

/**
 * Finds the bus that runs a trip: same line, and the same timetable start.
 * Two buses with the same line and start are unclear, so neither is chosen.
 *
 * A match can be a bus that has not left yet: some report from the first stop
 * before their start time. The caller must also check the position's age.
 */
export function matchVehicle(trip: Pick<TripDetails, "lineRef" | "start">, vehicles: Vehicle[]): Match {
  const start = Date.parse(trip.start);
  if (!trip.lineRef || Number.isNaN(start)) return { status: "none" };
  const found = vehicles.filter((v) =>
    v.lineRef === trip.lineRef && v.scheduledStart !== undefined && Date.parse(v.scheduledStart) === start);
  if (found.length === 0) return { status: "none" };
  if (found.length > 1) return { status: "several", count: found.length };
  return { status: "matched", vehicle: found[0] };
}
