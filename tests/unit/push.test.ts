import assert from "node:assert/strict";
import { createPublicKey, generateKeyPairSync, verify } from "node:crypto";
import { test } from "node:test";
import { authorization, publicKey, pushAddress, pushKey, readReminder, remind } from "../../lib/push";

const key = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ format: "jwk" }) as NonNullable<ReturnType<typeof pushKey>>;
const ok = "https://fcm.googleapis.com/fcm/send/abc", now = Date.parse("2026-12-31T10:00:00Z");
const answers = (status: number, seen: [string, RequestInit][] = []) => (async (u: string, i: RequestInit) => { seen.push([u, i]); return new Response(null, { status }); }) as unknown as typeof fetch;

test("only the push services of browsers can be called", () => {
  for (const a of [ok, "https://web.push.apple.com/Qx", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://wns2-am3p.notify.windows.com/w/?token=x"]) assert.equal(pushAddress(a), a);
  for (const a of ["http://fcm.googleapis.com/x", "https://localhost/x", "https://169.254.169.254/", "https://fcm.googleapis.com.evil.com/x", "https://evilpush.apple.com/x", "https://a@fcm.googleapis.com/x", "https://fcm.googleapis.com:8443/x", "x", 5, null, `${ok}${"a".repeat(1000)}`])
    assert.equal(pushAddress(a), null, String(a).slice(0, 60));
});
test("the signature is valid, for that service only, and short-lived", () => {
  const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(authorization(key, ok, now))!;
  const pub = createPublicKey({ key: { kty: "EC", crv: "P-256", x: key.x, y: key.y }, format: "jwk" });
  assert.ok(verify("sha256", Buffer.from(`${m[1]}.${m[2]}`), { key: pub, dsaEncoding: "ieee-p1363" }, Buffer.from(m[3], "base64url")));
  const claims = JSON.parse(Buffer.from(m[2], "base64url").toString());
  assert.equal(claims.aud, "https://fcm.googleapis.com"); assert.equal(claims.exp, now / 1000 + 3600);
  assert.equal(m[4], publicKey(key)); assert.equal(Buffer.from(m[4], "base64url").length, 65);
});
test("the signal is empty and expires", async () => {
  const seen: [string, RequestInit][] = [];
  assert.equal(await remind({ address: ok, at: now }, key, now + 60000, answers(201, seen)), "sent");
  assert.equal(seen[0][0], ok); assert.equal(seen[0][1].body, undefined); assert.equal((seen[0][1].headers as Record<string, string>).TTL, "840");
});
test("cancelled, late and refused reminders stop; a busy service is tried again", async () => {
  const seen: [string, RequestInit][] = [];
  assert.equal(await remind({ address: ok, at: now }, key, now, answers(410)), "gone");
  assert.equal(await remind({ address: ok, at: now }, key, now + 16 * 60000, answers(201, seen)), "late");
  assert.equal(await remind({ address: "https://evil.com/", at: now }, key, now, answers(201, seen)), "refused");
  assert.equal(seen.length, 0);
  await assert.rejects(remind({ address: ok, at: now }, key, now, answers(503)));
});
test("a request has to be a real, near enough time", () => {
  assert.deepEqual(readReminder({ address: ok, at: now + 600000 }, now), { address: ok, at: now + 600000, delay: 600, keep: 1500 });
  const week = readReminder({ address: ok, at: now + 6.9 * 864e5 }, now)!; assert.ok(week.keep <= 604800);
  for (const b of [null, 1, {}, { address: ok }, { address: ok, at: "1" }, { address: ok, at: NaN }, { address: ok, at: now }, { address: ok, at: now + 8 * 864e5 }, { address: "https://evil.com", at: now + 600000 }]) assert.equal(readReminder(b, now), null);
});
test("a missing or broken key switches reminders off", () => {
  const old = process.env.PUSH_KEY;
  for (const v of ["", "{", "{}", '{"crv":"P-384"}']) { process.env.PUSH_KEY = v; assert.equal(pushKey(), null); }
  process.env.PUSH_KEY = JSON.stringify(key); assert.equal(pushKey()!.x, key.x);
  if (old === undefined) delete process.env.PUSH_KEY; else process.env.PUSH_KEY = old;
});
