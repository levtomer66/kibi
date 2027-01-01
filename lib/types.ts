export type Place = { name: string; detail?: string; lat: number; lon: number; stopId?: string };
export type Stop = { id: string; name: string; code?: string; lat: number; lon: number };
export type Departure = {
  id: string; line: string; headsign: string; agency: string; mode: string;
  time: string; scheduled: string; realTime: boolean; cancelled: boolean; lineRef?: string; tripId?: string;
  /** Our own estimate, from where the bus was or, before it leaves, from the buses before it. `time` is then the earliest likely time and `latest` the end of the range. */
  estimate?: { from: string; latest: string } | { passed: true };
};
/** A departure with the exact stop it leaves from: one search can cover both sides of a street. */
export type StopTime = Departure & { at: { id?: string; lat: number; lon: number } };
export type Vehicle = {
  id: string; lat: number; lon: number; bearing: number | null; lineRef: string; mode: string;
  line: string; destination: string; agency: string; recordedAt: string;
  /** When the timetable says this bus left its first stop. */
  scheduledStart?: string;
};
/** Where a bus was at one moment, to see when it passed a stop. */
export type Past = {
  lat: number; lon: number; lineRef: string; vehicle: string; recordedAt: string; scheduledStart: string;
  /** The number of the ride in Open Bus, and metres from the beginning of its route. */
  ride?: number; along?: number;
};
export type LegStop = { name: string; lat: number; lon: number; code?: string };
export type Leg = {
  mode: string; line: string; headsign: string; agency: string;
  start: string; end: string; minutes: number; meters?: number;
  realTime: boolean; cancelled: boolean; from: LegStop; to: LegStop;
  stops: number; lineRef?: string; path: [number, number][];
};
/** `earlier` and `later` ask Transitous for the trips before and after these. */
export type TripPage = { trips: Trip[]; earlier?: string; later?: string };
export type Trip = { id: string; start: string; end: string; minutes: number; transfers: number; legs: Leg[] };
/** One run of a line from its first stop to its last, with timetable times only. */
export type TripStop = LegStop & { id?: string; arrival?: string; departure?: string };
export type TripDetails = { id: string; lineRef?: string; start: string; stops: TripStop[]; path: [number, number][] };
