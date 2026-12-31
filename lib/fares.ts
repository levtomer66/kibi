import type { Leg } from "./types";

// Estimated price of a planned trip: regular fare, paid with a Rav-Kav or a payment app.
// The rules, their sources and the known misses are in docs/fares.md.

/** Prices in shekels by straight-line kilometres. `upTo` includes the edge. */
type Band = { upTo: number; ride: number; rideNoVat: number; train: number | null; day: number; dayWithTrain: number | null };

/** The only place that holds prices. After a price update, change all of it together. */
export const PRICES = {
  from: "2025-04-25",
  checked: "2026-12-31",
  // The fare order sets an update for this day. Whether it happens is not confirmed, so there are no newer prices here.
  mayChangeOn: "2027-01-25",
  bands: [
    { upTo: 15, ride: 8, rideNoVat: 6.77, train: 11.5, day: 17.5, dayWithTrain: 23 },
    { upTo: 40, ride: 14.5, rideNoVat: 12.28, train: 21, day: 29, dayWithTrain: 32.5 },
    { upTo: 75, ride: 19, rideNoVat: 16.1, train: 27, day: 37.5, dayWithTrain: 42 },
    { upTo: 120, ride: 19, rideNoVat: 16.1, train: 30.5, day: 37.5, dayWithTrain: 47 },
    { upTo: 225, ride: 30.5, rideNoVat: 25.84, train: 52.5, day: 60.5, dayWithTrain: 80.5 },
    { upTo: Infinity, ride: 87.32, rideNoVat: 74, train: null, day: 79.5, dayWithTrain: null },
  ] satisfies Band[] as Band[],
};
const TRANSFER_KM = 15, TRANSFER_MS = 90 * 60000;

type Point = { lat: number; lon: number };
export type FareLeg = Pick<Leg, "mode" | "start" | "end" | "cancelled"> & { from: Point; to: Point };
export type Fare = {
  /** Shekels for all rides together. */
  total: number;
  /** One entry per paid or free ride, in order. Trains that connect count as one ride. */
  rides: { train: boolean; km: number; price: number }[];
  /** Price of a day pass for the same rides, only when it is lower than the total. */
  cheaperDay?: number;
  /** The trip is on or after the day of the next planned price update. */
  mayHaveChanged: boolean;
};

const TRAIN = new Set(["RAIL", "HIGHSPEED_RAIL", "LONG_DISTANCE", "NIGHT_RAIL", "REGIONAL_FAST_RAIL", "REGIONAL_RAIL", "SUBURBAN"]);
// Buses, light rail, and the Haifa cable car and Carmelit share one price list.
const ROAD = new Set(["BUS", "COACH", "TRAM", "SUBWAY", "FUNICULAR", "AERIAL_LIFT", "AREAL_LIFT", "CABLE_CAR"]);

/** Straight line over the globe. `metres()` in lib/geo.ts is meant for one city only. */
export function kilometres(a: Point, b: Point): number {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.sqrt(h));
}
export const band = (km: number): Band => PRICES.bands.find((b) => km <= b.upTo)!;

/**
 * Rides to or from the Eilat area pay no VAT. The ministry's outline of that area (zone 901) is not in the app, so this
 * is sure only about the city itself and about everything north of the Hevel Eilot region. In between it answers "unknown".
 */
function eilat(p: Point): "yes" | "no" | "unknown" {
  if (p.lat >= 30.25) return "no";
  return p.lat < 29.58 && p.lon > 34.88 ? "yes" : "unknown";
}

/** The day in Israel, as 2026-12-31. */
const day = (ms: number) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
/** A day pass runs from 04:00 to 03:59. */
const passDay = (ms: number) => day(ms - 4 * 36e5);

/** Null when there is nothing to pay for, or when any part of the price is not known. */
export function estimateFare(legs: FareLeg[]): Fare | null {
  const rides: (FareLeg & { train: boolean })[] = [];
  for (const leg of legs) {
    if (leg.mode === "WALK") continue;
    const train = TRAIN.has(leg.mode), last = rides.at(-1);
    if (leg.cancelled || (!train && !ROAD.has(leg.mode))) return null;
    // A train price is from the first station to the last one, also with a change of trains at a station on the way.
    if (train && last?.train && kilometres(last.to, leg.from) < 0.5) rides[rides.length - 1] = { ...last, to: leg.to, end: leg.end };
    else rides.push({ ...leg, train });
  }
  if (!rides.length) return null;

  const priced: Fare["rides"] = [];
  let window: number | null = null;   // when the 90 minutes of free transfers began
  let longest = 0, noVat = false;
  for (const r of rides) {
    const km = kilometres(r.from, r.to), b = band(km), at = Date.parse(r.start);
    if (Number.isNaN(at) || Number.isNaN(km)) return null;
    longest = Math.max(longest, km);
    let price: number | null;
    if (r.train) {
      // Straight line between the stations, as the ministry's trip planner does. The ministry's fare file differs for
      // 2.2% of station pairs, mostly between towns with several stations: Haifa Hof HaCarmel to Acre is 21 here and
      // 11.5 in the file. Which one riders are charged is not known. See docs/fares.md.
      price = b.train;
      window = null;
    } else {
      const ends = [eilat(r.from), eilat(r.to)], short = km <= TRANSFER_KM;
      const free = short && window !== null && at - window < TRANSFER_MS;
      if (free) price = 0;
      else if (ends.includes("yes")) { price = b.rideNoVat; noVat = true; }
      else if (ends.includes("unknown")) price = null;
      else price = b.ride;
      if (short && !free) window = at;
    }
    if (price === null) return null;
    priced.push({ train: r.train, km, price });
  }

  const first = Date.parse(rides[0].start), last = Date.parse(rides.at(-1)!.start);
  if (day(first) < PRICES.from) return null;
  const total = Math.round(priced.reduce((sum, r) => sum + r.price * 100, 0)) / 100;
  const pass = band(longest)[rides.some((r) => r.train) ? "dayWithTrain" : "day"];
  // Day prices without VAT were not checked, and one pass does not cover both sides of 04:00.
  const usable = pass !== null && !noVat && passDay(first) === passDay(last);
  return { total, rides: priced, cheaperDay: usable && pass < total ? pass : undefined, mayHaveChanged: day(last) >= PRICES.mayChangeOn };
}
