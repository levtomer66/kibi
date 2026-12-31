import { inIsrael } from "./geo";
import type { Place } from "./types";

export type SharedTrip = { from: Place; to: Place; at: string };

// The places go after the "#". Browsers do not send that part to any server.
const point = (p: Place) => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`;

export function shareLink(origin: string, t: SharedTrip): string {
  const q = new URLSearchParams({ from: point(t.from), fromName: t.from.name, to: point(t.to), toName: t.to.name, at: t.at });
  return `${origin}/#${q}`;
}

/** Reads the part of a link after the "#". Anyone can write such a link, so everything in it is checked. */
export function readShared(hash: string): SharedTrip | null {
  const q = new URLSearchParams(hash.replace(/^#/, ""));
  const place = (key: string): Place | null => {
    const m = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(q.get(key) ?? "");
    const name = (q.get(`${key}Name`) ?? "").trim().slice(0, 80);
    return m && name && inIsrael(+m[1], +m[2]) ? { name, lat: +m[1], lon: +m[2] } : null;
  };
  const from = place("from"), to = place("to"), time = Date.parse(q.get("at") ?? "");
  return from && to && !Number.isNaN(time) ? { from, to, at: new Date(time).toISOString() } : null;
}
