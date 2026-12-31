/** Decodes an encoded polyline into [lon, lat] pairs. */
export function decode(text: string, precision: number): [number, number][] {
  const factor = 10 ** precision;
  const out: [number, number][] = [];
  let i = 0, lat = 0, lon = 0;
  const next = () => {
    let result = 0, mul = 1, byte: number;
    do {
      byte = text.charCodeAt(i++) - 63;
      result += (byte & 31) * mul;   // no bit shifts: precision 7 can pass 32 bits
      mul *= 32;
    } while (byte >= 32);
    return result % 2 ? -(result + 1) / 2 : result / 2;
  };
  while (i < text.length) {
    lat += next(); lon += next();
    out.push([lon / factor, lat / factor]);
  }
  return out;
}
