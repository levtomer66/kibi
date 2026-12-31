import assert from "node:assert/strict";
import { test } from "node:test";
import { readShared, shareLink } from "@/lib/share";

const trip = { from: { name: "הבימה & סביבה", lat: 32.0727, lon: 34.7795 }, to: { name: "תחנה #1", lat: 31.7885, lon: 35.203 }, at: "2026-12-31T14:01:00.000Z" };
const hash = (change: Record<string, string>) => {
  const q = new URLSearchParams(new URL(shareLink("https://example.test", trip)).hash.slice(1));
  for (const [k, v] of Object.entries(change)) q.set(k, v);
  return `#${q}`;
};

test("a shared trip survives the way through a link", () => {
  assert.deepEqual(readShared(new URL(shareLink("https://example.test", trip)).hash), trip);
});

test("places stay out of the part that is sent to the server", () => {
  const url = new URL(shareLink("https://example.test", trip));
  assert.equal(url.pathname + url.search, "/");
});

test("a link that makes no sense is ignored", () => {
  assert.equal(readShared(""), null);
  assert.equal(readShared("#something"), null);
  assert.equal(readShared(hash({ from: "48.85,2.35" })), null);   // Paris
  assert.equal(readShared(hash({ to: "here" })), null);
  assert.equal(readShared(hash({ toName: " " })), null);
  assert.equal(readShared(hash({ at: "soon" })), null);
});

test("a very long name is cut", () => {
  assert.equal(readShared(hash({ toName: "א".repeat(500) }))?.to.name.length, 80);
});
