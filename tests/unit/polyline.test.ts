import assert from "node:assert/strict";
import { test } from "node:test";
import { decode } from "@/lib/polyline";
import { fixture } from "./fixture";

type Point = { lat: number; lon: number };
type Plan = { itineraries: { legs: { mode: string; from: Point; legGeometry: { points: string; precision: number } }[] }[] };

const close = (actual: number, expected: number, tolerance: number) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not within ${tolerance} of ${expected}`);

test("decodes the published example of the format, as [lon, lat]", () => {
  assert.deepEqual(decode("_p~iF~ps|U_ulLnnqC_mqNvxq`@", 5), [[-120.2, 38.5], [-120.95, 40.7], [-126.453, 43.252]]);
});

test("an empty line has no points", () => assert.deepEqual(decode("", 6), []));

test("every real leg starts at its first stop", () => {
  const legs = fixture<Plan>("plan").itineraries.flatMap((t) => t.legs);
  assert.ok(legs.length > 0);
  for (const { from, legGeometry: g } of legs) {
    const path = decode(g.points, g.precision);
    assert.ok(path.length > 1);
    close(path[0][0], from.lon, 0.002);
    close(path[0][1], from.lat, 0.002);
  }
});

test("values that pass 32 bits at precision 7 stay exact", () => {
  // 179.9999999 becomes 3599999998 inside the format, more than a signed 32-bit number holds.
  const encode = (value: number) => {
    let n = value * 2, out = "";
    while (n >= 32) { out += String.fromCharCode((n % 32) + 32 + 63); n = Math.floor(n / 32); }
    return out + String.fromCharCode(n + 63);
  };
  assert.deepEqual(decode(encode(320000001) + encode(1799999999), 7), [[179.9999999, 32.0000001]]);
});
