import assert from "node:assert/strict";
import { test } from "node:test";
import { box } from "@/lib/http";

const area = { south: "32.0612", west: "34.7634", north: "32.0891", east: "34.7999" };
const read = (change: Record<string, string> = {}, maxSpan = 0.12) => box(new URLSearchParams({ ...area, ...change }), maxSpan);

test("a valid area is rounded outwards to hundredths", () => {
  assert.deepEqual(read(), { south: 32.06, west: 34.76, north: 32.09, east: 34.8 });
});

test("neighbouring views share the same rounded area", () => {
  assert.deepEqual(read({ south: "32.0655", north: "32.0833" }), read());
});

test("a missing, empty or non-numeric side is rejected", () => {
  for (const side of Object.keys(area)) {
    const q = new URLSearchParams(area);
    q.delete(side);
    assert.equal(box(q, 0.12), null, `${side} missing`);
    for (const value of ["", " ", "abc", "Infinity", "NaN"]) assert.equal(read({ [side]: value }), null, `${side}="${value}"`);
  }
});

test("a reversed or flat area is rejected", () => {
  assert.equal(read({ south: area.north, north: area.south }), null);
  assert.equal(read({ west: area.east, east: area.west }), null);
  assert.equal(read({ north: area.south }), null);
  assert.equal(read({ east: area.west }), null);
});

test("an area that is too tall or too wide is rejected", () => {
  assert.equal(read({ north: "32.19" }), null);
  assert.equal(read({ east: "34.89" }), null);
  assert.ok(read({ north: "32.19" }, 0.2));
});
