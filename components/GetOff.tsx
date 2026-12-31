"use client";
import { useEffect, useRef, useState } from "react";
import { clock } from "@/lib/client";
import { begin, follow, nextRide, offRoute, ridesOf, type Watch } from "@/lib/alight";
import type { Trip } from "@/lib/types";

const far = (m: number) => (m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} מ׳` : `${(m / 1000).toFixed(1)} ק״מ`);

/** A sound may start only after a tap, so this is called from the button that turns the alert on. */
export function openSound(): AudioContext | null {
  try { const a = new AudioContext(); void a.resume(); return a; } catch { return null; }
}
function ring(audio: AudioContext | null) {
  try { navigator.vibrate?.([500, 200, 500, 200, 800]); } catch {}
  if (!audio) return;
  void audio.resume().then(() => {
    for (let i = 0; i < 4; i++) {
      const o = audio.createOscillator(), g = audio.createGain(), at = audio.currentTime + i * 0.45;
      o.frequency.value = i % 2 ? 1175 : 880; g.gain.setValueAtTime(0.35, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.4);
      o.connect(g).connect(audio.destination); o.start(at); o.stop(at + 0.4);
    }
  }).catch(() => {});
}

/** Follows the trip on every screen of the app, until the rider stops it or the last ride is over. */
export default function GetOff({ trip, audio, stop }: { trip: Trip; audio: AudioContext | null; stop: () => void }) {
  const rides = useRef(ridesOf(trip)).current;
  const [watch, setWatch] = useState<Watch | null>(null);
  const [lost, setLost] = useState<"" | "waiting" | "denied">("waiting");
  const [away, setAway] = useState(false);
  const [awake, setAwake] = useState(true);
  const now = useRef<Watch | null>(null), last = useRef(0), rung = useRef(-1);
  const put = (w: Watch | null) => { now.current = w; setWatch(w); };

  useEffect(() => {
    const id = navigator.geolocation?.watchPosition((p) => {
      const fix = { lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy, speed: p.coords.speed };
      const before = now.current, next = before ? follow(rides, before, fix) : begin(rides, fix);
      if (!next || (next === before && !next.over)) return;   // too rough to use
      last.current = Date.now(); setLost("");
      setAway(!next.over && offRoute(rides[next.leg], fix) > 1000);
      if (next.near && rung.current !== next.leg) { rung.current = next.leg; ring(audio); }
      put(next);
    }, (e) => setLost(e.code === e.PERMISSION_DENIED ? "denied" : "waiting"), { enableHighAccuracy: true, maximumAge: 5000 });
    if (id === undefined) setLost("denied");
    // Tunnels and underground stations have no signal.
    const t = setInterval(() => { if (Date.now() - last.current > 60000) setLost((l) => l || "waiting"); }, 5000);
    return () => { if (id !== undefined) navigator.geolocation.clearWatch(id); clearInterval(t); void audio?.close().catch(() => {}); };
  }, [rides, audio]);

  // Keeps the screen on. The phone drops this whenever the app is hidden, so ask again on return.
  useEffect(() => {
    let lock: WakeLockSentinel | null = null, ended = false;
    const ask = async () => {
      if (document.hidden) return;
      try { const l = await navigator.wakeLock.request("screen"); if (ended) void l.release(); else { lock = l; setAwake(true); } } catch { setAwake(false); }
    };
    void ask();
    document.addEventListener("visibilitychange", ask);
    return () => { ended = true; document.removeEventListener("visibilitychange", ask); void lock?.release(); };
  }, []);

  const over = !!watch?.over, ride = rides[watch?.leg ?? 0], near = !!watch?.near;
  return (
    <div className={near ? "getoff near" : "getoff ux-enter"}>
      <div>
        <div role="alert">{near && <strong>יורדים בקרוב: {ride.to.name}</strong>}</div>
        {over && <strong>הנסיעה הסתיימה</strong>}
        {!near && !over && <strong>נודיע לפני הירידה ב{ride.to.name}</strong>}
        {!over && (lost
          ? <small className="warn">{lost === "denied" ? "אין גישה למיקום, אז לא נוכל להתריע." : "אין קליטת מיקום כרגע."} לפי הלוח יורדים ב־{clock(ride.end)}.</small>
          : <small>{watch?.metres != null && `עוד ${far(watch.metres)} בקו ישר`}{away && " · נראה שאתם רחוקים מהמסלול"}</small>)}
        {!over && !near && <small>{awake ? "" : "המסך עלול לכבות. "}עובד רק כשהאפליקציה פתוחה והמסך דולק.</small>}
      </div>
      {near && <button className="plain" onClick={() => put(nextRide(rides, watch!))}>ירדתי</button>}
      <button className="plain" onClick={stop}>{over ? "סגירה" : "ביטול"}</button>
    </div>
  );
}
