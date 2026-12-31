import { RULER } from "./timeline";
import { getJson, inIsrael, UpstreamError, type Box } from "./http";
import { decode } from "./polyline";
import type { Departure, StopTime, Leg, LegStop, Place, Stop, Trip, TripDetails, TripPage, TripStop } from "./types";

// Trip planning, stops, timetables and address search. To move to our own MOTIS
// server later, point TRANSITOUS_URL at it: the API is the same.
const BASE = process.env.TRANSITOUS_URL ?? "https://api.transitous.org";
const HEADERS = { "User-Agent": `ToKibinimat/0.1 (${process.env.CONTACT ?? "contact not set"})`, Accept: "application/json" };

const working = new Map<string, string>();

/** Tries the newest API version first and remembers the one that the server has. */
async function call<T>(name: string, versions: string[], params: Record<string, string>): Promise<T> {
  const known = working.get(name);
  const order = known ? [known] : versions;
  let last: unknown;
  for (const v of order) {
    try {
      const data = await getJson<T>("transitous", `${BASE}/api/${v}/${name}?${new URLSearchParams(params)}`, HEADERS, 15000);
      working.set(name, v);
      return data;
    } catch (e) {
      last = e;
      if (!(e instanceof UpstreamError) || e.status !== 404) throw e;
    }
  }
  working.delete(name);
  throw last;
}

type RawPlace = { name: string; lat: number; lon: number; stopId?: string; stopCode?: string; departure?: string; arrival?: string; scheduledDeparture?: string; scheduledArrival?: string };
type RawRide = {
  mode: string; realTime: boolean; cancelled?: boolean; headsign?: string; tripTo?: { name: string }; agencyName?: string;
  routeId?: string; routeShortName?: string; displayName?: string; tripId?: string;
};
type RawLeg = RawRide & {
  startTime: string; endTime: string; duration: number; distance?: number; from: RawPlace; to: RawPlace;
  intermediateStops?: RawPlace[]; legGeometry: { points: string; precision: number };
};
type RawMatch = { type: string; name: string; id: string; lat: number; lon: number; street?: string; houseNumber?: string; areas?: { name: string; default?: boolean; matched?: boolean }[] };

/** The ministry's route_id is also the line reference in the live bus data. */
export function lineRef(routeId?: string): string | undefined {
  if (!routeId || !routeId.includes("Israel-MOT")) return undefined;
  return /(\d+)$/.exec(routeId)?.[1];
}
// The ministry writes destinations as "city_station".
const tidy = (s = "") => s.replace(/_+/g, ", ").trim();
// Trains have no line number: displayName is then the whole route name, and
// headsign is only the train number. The last stop is what riders look for.
const isTrain = (r: RawRide) => /RAIL|LONG_DISTANCE|SUBURBAN/.test(r.mode);
const line = (r: RawRide) => r.routeShortName || (isTrain(r) ? "" : r.displayName) || "";
const headsign = (r: RawRide) => (isTrain(r) && r.tripTo?.name) || tidy(r.headsign);
const legStop = (p: RawPlace): LegStop => ({ name: p.name, lat: p.lat, lon: p.lon, code: p.stopCode });

export async function geocode(text: string, near?: { lat: number; lon: number }): Promise<Place[]> {
  const params: Record<string, string> = { text, language: "he" };
  if (near) { params.place = `${near.lat},${near.lon}`; params.placeBias = "2"; }
  const raw = await call<RawMatch[]>("geocode", ["v1"], params);
  return raw.filter((m) => inIsrael(m.lat, m.lon)).slice(0, 8).map((m) => {
    const area = m.areas?.find((a) => a.default)?.name ?? m.areas?.find((a) => a.matched)?.name;
    const street = m.street && m.street !== m.name ? [m.street, m.houseNumber].filter(Boolean).join(" ") : "";
    const name = m.type === "ADDRESS" && m.houseNumber && !m.name.includes(m.houseNumber) ? `${m.name} ${m.houseNumber}` : m.name;
    return {
      name, lat: m.lat, lon: m.lon, stopId: m.type === "STOP" ? m.id : undefined,
      detail: [m.type === "STOP" ? "תחנה" : "", m.type === "ADDRESS" ? "" : street, area].filter(Boolean).join(" · "),
    };
  });
}

export async function stopsIn(b: Box): Promise<Stop[]> {
  // "min" is the lower right corner and "max" the upper left one.
  const raw = await call<RawPlace[]>("map/stops", ["v6", "v1"], { min: `${b.south},${b.east}`, max: `${b.north},${b.west}`, language: "he" });
  return raw.filter((p) => p.stopId).map((p) => ({ id: p.stopId!, name: p.name, code: p.stopCode, lat: p.lat, lon: p.lon }));
}

/** At least 25, and at a busy stop everything that the ruler covers. The 5 minutes more are for answers that are kept a while. */
export async function departures(stopId: string): Promise<Departure[]> {
  return (await stopTimes(stopId, { n: "25", window: String((RULER + 5) * 60) })).map(({ at: _, ...d }) => d);
}

export async function stopTimes(stopId: string, params: Record<string, string>): Promise<StopTime[]> {
  const raw = await call<{ stopTimes: (RawRide & { place: RawPlace; tripCancelled?: boolean })[] }>(
    "stoptimes", ["v6", "v5"], { stopId, ...params, language: "he" });
  return raw.stopTimes.flatMap((s, i) => {
    const time = s.place.departure ?? s.place.arrival;
    if (!time) return [];
    return [{
      id: `${s.tripId ?? i}-${time}`, line: line(s), headsign: headsign(s), agency: s.agencyName ?? "", mode: s.mode,
      time, scheduled: s.place.scheduledDeparture ?? time, realTime: s.realTime,
      cancelled: !!(s.cancelled || s.tripCancelled), lineRef: lineRef(s.routeId), tripId: s.tripId,
      at: { id: s.place.stopId, lat: s.place.lat, lon: s.place.lon },
    }];
  });
}

export async function plan(from: string, to: string, time: string | null, arriveBy: boolean, cursor?: string): Promise<TripPage> {
  const params: Record<string, string> = { fromPlace: from, toPlace: to, numItineraries: "5", maxDirectTime: "2400", language: "he" };
  if (time) params.time = time;
  if (arriveBy) params.arriveBy = "true";
  if (cursor) params.pageCursor = cursor;
  type RawTrip = { duration: number; startTime: string; endTime: string; transfers: number; legs: RawLeg[] };
  const raw = await call<{ itineraries: RawTrip[]; direct: RawTrip[]; previousPageCursor?: string; nextPageCursor?: string }>("plan", ["v6", "v5"], params);
  // Walking all the way is possible at any time, so it belongs to the first page only.
  const found = cursor ? raw.itineraries : [...raw.direct, ...raw.itineraries];
  const trips = found.map((t): Trip => ({
    id: [t.startTime, t.endTime, ...t.legs.map((l) => line(l) || l.mode)].join("|"), start: t.startTime, end: t.endTime, minutes: Math.round(t.duration / 60), transfers: t.transfers,
    legs: t.legs.map((l): Leg => ({
      mode: l.mode, line: line(l), headsign: headsign(l), agency: l.agencyName ?? "",
      start: l.startTime, end: l.endTime, minutes: Math.max(1, Math.round(l.duration / 60)), meters: l.distance,
      realTime: l.realTime, cancelled: !!l.cancelled, from: legStop(l.from), to: legStop(l.to),
      stops: (l.intermediateStops?.length ?? 0) + 1, lineRef: lineRef(l.routeId),
      path: decode(l.legGeometry.points, l.legGeometry.precision),
    })),
  }));
  return { trips: [...new Map(trips.map((t) => [t.id, t])).values()], earlier: raw.previousPageCursor || undefined, later: raw.nextPageCursor || undefined };
}

// A trip id names one run on one day, and only timetable times are kept, so an
// entry never goes stale. The limit only protects memory; the oldest go first.
const TRIPS_KEPT = 500;
const trips = new Map<string, Promise<TripDetails>>();

/** One run of a line: every stop with its timetable times, and the shape. */
export function tripDetails(tripId: string): Promise<TripDetails> {
  const known = trips.get(tripId);
  if (known) {
    trips.delete(tripId); trips.set(tripId, known); // now the most recently used
    return known;
  }
  const loading = loadTrip(tripId);
  trips.set(tripId, loading);
  if (trips.size > TRIPS_KEPT) trips.delete(trips.keys().next().value!);
  // A failure must not be remembered.
  loading.catch(() => { if (trips.get(tripId) === loading) trips.delete(tripId); });
  return loading;
}

async function loadTrip(tripId: string): Promise<TripDetails> {
  const raw = await call<{ legs: RawLeg[] }>("trip", ["v6", "v5"], { tripId, language: "he" });
  // The answer can also hold a trip that the same vehicle runs before or after.
  const leg = raw.legs.find((l) => l.tripId === tripId);
  const start = leg?.from.scheduledDeparture;
  if (!leg || !start) throw new UpstreamError("transitous", 502, "trip not found in the answer");
  const stops = [leg.from, ...(leg.intermediateStops ?? []), leg.to].map((p): TripStop => ({
    ...legStop(p), id: p.stopId, arrival: p.scheduledArrival, departure: p.scheduledDeparture,
  }));
  return { id: tripId, lineRef: lineRef(leg.routeId), start, stops, path: decode(leg.legGeometry.points, leg.legGeometry.precision) };
}
