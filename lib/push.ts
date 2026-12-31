import { createPrivateKey, sign, type webcrypto } from "node:crypto";

type JsonWebKey = webcrypto.JsonWebKey;

// Sends an empty notification signal to one phone. What to show is kept on the phone itself (public/sw.js),
// so neither this server nor the push service learns where the rider is going.

/** Set once as PUSH_KEY, an EC P-256 key as JSON. A new key makes all reminders that are already set fail. */
export function pushKey(): JsonWebKey | null {
  try {
    const k = JSON.parse(process.env.PUSH_KEY ?? "") as JsonWebKey;
    return k.crv === "P-256" && k.x && k.y && k.d ? k : null;
  } catch { return null; }
}
/** The public half, in the form that browsers ask for. */
export const publicKey = (k: JsonWebKey) =>
  Buffer.concat([Buffer.from([4]), Buffer.from(k.x!, "base64url"), Buffer.from(k.y!, "base64url")]).toString("base64url");

const SERVICES = [/^fcm\.googleapis\.com$/, /^([a-z0-9-]+\.)*push\.apple\.com$/, /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/, /^([a-z0-9-]+\.)*notify\.windows\.com$/];
/** Only the push services of the big browsers. Without this, anyone could make the server call any address. */
export function pushAddress(v: unknown): string | null {
  if (typeof v !== "string" || v.length > 1000 || !URL.canParse(v)) return null;
  const u = new URL(v);
  return u.protocol === "https:" && !u.port && !u.username && !u.password && SERVICES.some((s) => s.test(u.hostname)) ? u.href : null;
}

const part = (v: object) => Buffer.from(JSON.stringify(v)).toString("base64url");
/** Proves to the push service who is sending (VAPID, RFC 8292). */
export function authorization(k: JsonWebKey, address: string, now: number): string {
  const text = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: new URL(address).origin, exp: Math.floor(now / 1000) + 3600, sub: "https://kibi.hatom.im" })}`;
  const seal = sign("sha256", Buffer.from(text), { key: createPrivateKey({ key: k, format: "jwk" }), dsaEncoding: "ieee-p1363" });
  return `vapid t=${text}.${seal.toString("base64url")}, k=${publicKey(k)}`;
}

export const LATE = 15 * 60;   // a reminder later than this, in seconds, is of no use
export type Reminder = { address: string; at: number };

/** Throws only when trying again could help. A cancelled reminder has an address that no longer exists. */
export async function remind(r: Reminder, k: JsonWebKey, now = Date.now(), call: typeof fetch = fetch): Promise<"sent" | "gone" | "late" | "refused"> {
  const left = Math.floor(LATE - (now - r.at) / 1000), address = pushAddress(r.address);
  if (!address) return "refused";
  if (left <= 0) return "late";
  const res = await call(address, { method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
    headers: { TTL: String(left), Urgency: "high", Authorization: authorization(k, address, now) } });
  if (res.ok) return "sent";
  if (res.status === 404 || res.status === 410) return "gone";
  if (res.status === 429 || res.status >= 500) throw new Error(`push service ${res.status}`);
  console.error("push refused", res.status, new URL(address).hostname);
  return "refused";
}

const MOST = 6.9 * 86400;   // Vercel keeps a message for 7 days at most
/** Checks what a phone asked for. Null when it is not a reminder that can be kept. */
export function readReminder(body: unknown, now = Date.now()): (Reminder & { delay: number; keep: number }) | null {
  const b = body as { address?: unknown; at?: unknown } | null, address = pushAddress(b?.address), at = b?.at;
  if (!address || typeof at !== "number" || !Number.isFinite(at)) return null;
  const delay = Math.round((at - now) / 1000);
  return delay >= 10 && delay <= MOST ? { address, at, delay, keep: Math.max(60, delay + LATE) } : null;
}
