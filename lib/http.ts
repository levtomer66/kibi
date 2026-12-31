import { NextResponse } from "next/server";

export class UpstreamError extends Error {
  constructor(public source: string, public status: number, message: string) { super(message); }
}

export async function getJson<T>(source: string, url: string, headers: Record<string, string>, timeoutMs: number): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });
  } catch (e) {
    const timedOut = e instanceof Error && e.name === "TimeoutError";
    throw new UpstreamError(source, timedOut ? 504 : 502, timedOut ? "timeout" : "unreachable");
  }
  if (!res.ok) throw new UpstreamError(source, res.status, `HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

/** Successful answers are cached on Vercel's CDN, so many riders cost one upstream request. */
export const ok = (data: unknown, seconds: number) =>
  NextResponse.json(data, { headers: { "Cache-Control": `public, max-age=0, s-maxage=${seconds}` } });

export const bad = (message: string) => NextResponse.json({ error: message }, { status: 400 });

export function fail(e: unknown) {
  console.error(e);
  const source = e instanceof UpstreamError ? e.source : "server";
  const detail = e instanceof UpstreamError ? e.message : "unexpected error";
  return NextResponse.json({ error: detail, source }, { status: 502, headers: { "Cache-Control": "no-store" } });
}

export function num(v: string | null): number | null {
  if (v === null || v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export const inIsrael = (lat: number, lon: number) => lat > 29.3 && lat < 33.6 && lon > 34 && lon < 36;

export type Box = { south: number; west: number; north: number; east: number };

/** Reads and validates a map area. Rounded outwards so neighbouring views share a cache entry. */
export function box(q: URLSearchParams, maxSpan: number): Box | null {
  const [s, w, n, e] = ["south", "west", "north", "east"].map((k) => num(q.get(k)));
  if (s === null || w === null || n === null || e === null) return null;
  if (n <= s || e <= w || n - s > maxSpan || e - w > maxSpan) return null;
  const down = (x: number) => Math.floor(x * 100) / 100, up = (x: number) => Math.ceil(x * 100) / 100;
  return { south: down(s), west: down(w), north: up(n), east: up(e) };
}
