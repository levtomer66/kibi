export const inIsrael = (lat: number, lon: number) => lat > 29.3 && lat < 33.6 && lon > 34 && lon < 36;

/** Distance in metres. Precise enough inside one city. */
export function metres(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const y = (b.lat - a.lat) * 111320, x = (b.lon - a.lon) * 111320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(x, y);
}
