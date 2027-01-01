"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Badge from "@/components/Badge";
import { EditFavourites, FavouriteStops } from "@/components/Favourites";
import GetOff, { openSound } from "@/components/GetOff";
import Cube from "@/components/Cube";
import Kibi, { KibiSays } from "@/components/Kibi";
import PlaceForm from "@/components/PlaceForm";
import Pay from "@/components/Pay";
import Remind, { ReminderSet } from "@/components/Remind";
import Quiet from "@/components/Quiet";
import RideLog, { useRides } from "@/components/RideLog";
import SearchField from "@/components/SearchField";
import Skeleton from "@/components/Skeleton";
import Typed from "@/components/Typed";
import TripBar, { AxisTimes } from "@/components/TripBar";
import { GlideIndicator, pulse, reflow, SwapIcon, toast } from "@/components/ux";
import { isNow } from "@/lib/alight";
import { ago, api, clock, duration, kind, kindName, lineKey, minutesUntil, newPlace, samePlace, shekels, passed, source, typicalAge, useEstimates, withEstimates, useOnline, useSaved } from "@/lib/client";
import { dayName, otherDay, quietUntil } from "@/lib/days";
import { estimateFare, PRICES } from "@/lib/fares";
import { metres } from "@/lib/geo";
import type { Box } from "@/lib/http";
import { useReminder } from "@/lib/reminder";
import { byMonth, monthOf, rideOf } from "@/lib/rides";
import { readShared, shareLink } from "@/lib/share";
import { axisOf, spaceFor } from "@/lib/timeline";
import { mergeTrips, sortTrips, walkMinutes, type Order } from "@/lib/trips";
import { removeStop } from "@/lib/undo";
import type { Departure, Place, Stop, Trip, TripPage, Vehicle } from "@/lib/types";

const MapView = dynamic(() => import("@/components/MapView"), { ssr: false });
type View = "home" | "edit" | "stop" | "plan" | "trip" | "log";
type When = "now" | "depart" | "arrive";
const HERE = "המיקום שלי";
/** Typed one after the other in the search button at home. */
const PLACES = ["דיזנגוף", "עבודה", "קיבינימט", "טיזנאמו"];
const orders: [Order, string][] = [["time", "שעה"], ["fast", "מהיר"], ["changes", "החלפות"], ["walk", "הליכה"]];
const changes = (t: Trip) => t.legs.every((l) => l.mode === "WALK") ? "כל הדרך ברגל" : t.transfers === 0 ? "בלי החלפות" : t.transfers === 1 ? "החלפה אחת" : `${t.transfers} החלפות`;

/** 2026-12-31 as 31.12.2026. */
const dateText = (iso: string) => iso.split("-").reverse().map(Number).join(".");

/** The estimated price on the trip screen, with what the rider has to know about it. */
function FareNote({ trip }: { trip: Trip }) {
  if (trip.legs.every((l) => l.mode === "WALK")) return null;
  const fare = estimateFare(trip.legs);
  if (!fare) return <p className="fare">אין לנו הערכת מחיר לנסיעה הזאת.</p>;
  return <div className="fare">
    <strong>מחיר משוער: {shekels(fare.total)}</strong>
    <small>תעריף רגיל, בלי הנחות. המחירים נבדקו ב־{dateText(PRICES.checked)}.</small>
    {fare.mayHaveChanged && <small className="warn">ב־{dateText(PRICES.mayChangeOn)} תוכנן עדכון מחירים, אז ייתכן שהמחיר השתנה.</small>}
    {fare.cheaperDay !== undefined && <small>חופשי יומי עולה פחות: {shekels(fare.cheaperDay)}.</small>}
    {fare.rides.some((r) => r.price === 0) && <small>כולל מעבר חינם. בתשלום בכרטיס אשראי אין מעבר חינם.</small>}
  </div>;
}

/** datetime-local has no time zone, so the phone's own is used. */
const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export default function Page() {
  const [saved, save] = useSaved();
  const [rides, changeRides] = useRides();
  const reminding = useReminder();
  const [view, showView] = useState<View>("home");
  /** The form for a new place is open in the edit screen, or under the destination. */
  const [adding, setAdding] = useState(false), [naming, setNaming] = useState(false);
  const [me, setMe] = useState<{ lat: number; lon: number } | null>(null);
  const [noLocation, setNoLocation] = useState(false);
  const [focus, setFocus] = useState<{ lat: number; lon: number; zoom: number } | null>(null);
  const [area, setArea] = useState<{ box: Box; zoom: number; center: { lat: number; lon: number } } | null>(null);
  const [stops, setStops] = useState<Stop[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [bus, setBus] = useState<Vehicle | null>(null);
  const [notice, setNotice] = useState<{ stops?: boolean; live?: boolean }>({});
  const [stop, setStop] = useState<Stop | null>(null);
  const [board, setBoard] = useState<Departure[] | null>(null);
  const [boardFailed, setBoardFailed] = useState(false);
  const [line, setLine] = useState<{ ref: string; name: string } | null>(null);
  const [from, setFrom] = useState<Place | null>(null);
  const [to, setTo] = useState<Place | null>(null);
  const [when, setWhen] = useState<When>("now");
  const [at, setAt] = useState("");
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const [planning, setPlanning] = useState<"idle" | "busy" | "failed">("idle");
  const [trip, setTrip] = useState<Trip | null>(null);
  const [order, setOrder] = useState<Order>("time");
  const [pages, setPages] = useState<{ params: Record<string, string>; from: Place; to: Place; /** The time that the trips were asked for. */ asked: number; earlier?: string; later?: string } | null>(null);
  const [paging, setPaging] = useState<"idle" | "earlier" | "later" | "failed">("idle");
  const [fresh, setFresh] = useState(false);   // the trips have just arrived, and were not only shown again
  const [nearOpen, setNearOpen] = useState(false);
  const [paying, setPaying] = useState(false);
  const [alight, setAlight] = useState<{ trip: Trip; audio: AudioContext | null } | null>(null);
  const online = useOnline();
  const sheet = useRef<HTMLElement>(null);
  const tripList = useRef<HTMLUListElement>(null);
  const shown = useRef("home"), scrolled = useRef<Partial<Record<View, number>>>({}), current = useRef<View>("home");
  const [, tick] = useState(0);
  const planRun = useRef(0);

  /** Every change of screen goes through here, to remember the place in the screen that is left. */
  const setView = useCallback((next: View) => {
    scrolled.current[current.current] = sheet.current?.scrollTop ?? 0;
    current.current = next; showView(next);
  }, []);
  const locate = useCallback((move: boolean) => {
    if (!navigator.geolocation) { setNoLocation(true); return; }
    navigator.geolocation.getCurrentPosition((p) => {
      const here = { lat: p.coords.latitude, lon: p.coords.longitude };
      setMe(here); setNoLocation(false);
      if (move) setFocus({ ...here, zoom: 15.5 });
    }, () => setNoLocation(true), { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 });
  }, []);
  useEffect(() => { locate(true); }, [locate]);
  // Someone sent this rider a trip. It fills in the search; the rider still starts it.
  useEffect(() => {
    const read = () => {
      const s = readShared(location.hash);
      if (!s) return;
      history.replaceState(null, "", location.pathname);
      const future = Date.parse(s.at) > Date.now();
      planRun.current++;
      setFrom(s.from); setTo(s.to); setWhen(future ? "depart" : "now"); setAt(future ? localInput(new Date(s.at)) : "");
      setTrips(null); setTrip(null); setLine(null); setStop(null); setPlanning("idle"); setView("plan");
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [setView]);
  // After a change of screen, screen readers continue from its title. A field that asked for the focus keeps it.
  // Going back lands where the rider was: at home, and in the list of trips.
  const screen = view === "stop" ? `stop ${stop?.id}` : view;
  useLayoutEffect(() => {
    const before = shown.current;
    if (before === screen) return;
    shown.current = screen;
    sheet.current?.scrollTo(0, view === "home" || (view === "plan" && before === "trip") ? scrolled.current[view] ?? 0 : 0);
    if (!sheet.current?.contains(document.activeElement) || document.activeElement?.tagName !== "INPUT") sheet.current?.querySelector("h1")?.focus({ preventScroll: true });
  }, [screen, view]);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 15000); return () => clearInterval(t); }, []);

  const onMove = useCallback((box: Box, zoom: number, center: { lat: number; lon: number }) => setArea({ box, zoom, center }), []);
  // Below this zoom the area holds too many stops and buses to be readable.
  const near = !!area && area.zoom >= 13.5 && area.box.north - area.box.south < 0.1 && area.box.east - area.box.west < 0.1;
  // Rounded so that small map moves do not cause a new request.
  const boxKey = near ? [Math.floor(area!.box.south * 100), Math.floor(area!.box.west * 100), Math.ceil(area!.box.north * 100), Math.ceil(area!.box.east * 100)].join() : "";
  const boxParams = (key: string) => { const [s, w, n, e] = key.split(",").map((x) => Number(x) / 100); return { south: s, west: w, north: n, east: e }; };

  useEffect(() => {
    if (!boxKey) { setStops([]); return; }
    const c = new AbortController();
    api<Stop[]>("stops", boxParams(boxKey), c.signal).then((s) => { setStops(s); setNotice((n) => ({ ...n, stops: false })); })
      .catch(() => { if (!c.signal.aborted) setNotice((n) => ({ ...n, stops: true })); });
    return () => c.abort();
  }, [boxKey, online]);

  // Live buses: one line if the rider chose one, otherwise everything in view.
  const liveKey = line ? `line:${line.ref}` : view === "trip" ? "" : boxKey;
  useEffect(() => {
    setVehicles([]); setBus(null);
    if (!liveKey) return;
    const c = new AbortController();
    const load = async () => {
      if (document.hidden) return;
      try {
        const params: Record<string, string | number> = liveKey.startsWith("line:") ? { line: liveKey.slice(5) } : boxParams(liveKey);
        const v = await api<Vehicle[]>("vehicles", params, c.signal);
        setVehicles(v); setBus((b) => (b ? v.find((x) => x.id === b.id) ?? null : null)); setNotice((n) => ({ ...n, live: false }));
      } catch { if (!c.signal.aborted) setNotice((n) => ({ ...n, live: true })); }
    };
    load();
    const t = setInterval(load, 30000);
    document.addEventListener("visibilitychange", load);
    return () => { c.abort(); clearInterval(t); document.removeEventListener("visibilitychange", load); };
  }, [liveKey, online]);

  const stopId = view === "stop" ? stop?.id : undefined;
  useEffect(() => {
    if (!stopId) return;
    setBoard(null); setBoardFailed(false);
    const c = new AbortController();
    const load = async () => {
      if (document.hidden) return;
      try { setBoard(await api<Departure[]>("departures", { stop: stopId }, c.signal)); setBoardFailed(false); }
      catch { if (!c.signal.aborted) setBoardFailed(true); }
    };
    load();
    const t = setInterval(load, 30000);
    document.addEventListener("visibilitychange", load); window.addEventListener("online", load);
    return () => { c.abort(); clearInterval(t); document.removeEventListener("visibilitychange", load); window.removeEventListener("online", load); };
  }, [stopId]);

  const openStop = useCallback((s: Stop) => {
    setStop(s); setLine(null); setBus(null); setTrip(null); setView("stop"); setFocus({ lat: s.lat, lon: s.lon, zoom: 16 });
  }, [setView]);
  const goHome = () => { setView("home"); setStop(null); setLine(null); setTrip(null); setTrips(null); setPlanning("idle"); planRun.current++; };
  const openEdit = (add = false) => { setAdding(add); setView("edit"); };
  const planTo = (p: Place | null) => { setNaming(false); locate(false); setLine(null); setStop(null); setTo(p); setTrips(null); setPlanning("idle"); setView("plan"); };
  const edit = (change: () => void) => { change(); setTrips(null); setPlanning("idle"); planRun.current++; };

  const start = from ?? (me ? { ...me, name: HERE } : null);
  async function search() {
    if (!start || !to || planning === "busy") return;
    const run = ++planRun.current;
    setPlanning("busy"); setTrips(null); setPages(null); setPaging("idle");
    const p = (x: { lat: number; lon: number }) => `${x.lat.toFixed(5)},${x.lon.toFixed(5)}`;
    const params: Record<string, string> = { from: p(start), to: p(to) };
    if (when !== "now" && at) { params.time = new Date(at).toISOString(); if (when === "arrive") params.arriveBy = "1"; }
    try {
      const found = await api<TripPage>("plan", params);
      if (run === planRun.current) { setTrips(found.trips); setFresh(true); setPages({ params, from: start, to, asked: params.time ? Date.parse(params.time) : Date.now(), earlier: found.earlier, later: found.later }); setPlanning("idle"); }
    } catch { if (run === planRun.current) setPlanning("failed"); }
  }
  async function more(side: "earlier" | "later") {
    const cursor = pages?.[side];
    if (!pages || !cursor || paging === "earlier" || paging === "later") return;
    const run = planRun.current;
    setPaging(side);
    try {
      const found = await api<TripPage>("plan", { ...pages.params, cursor });
      if (run !== planRun.current) return;
      setTrips((old) => mergeTrips(old ?? [], found.trips)); setPages({ ...pages, [side]: found[side] }); setPaging("idle");
    } catch { if (run === planRun.current) setPaging("failed"); }
  }
  async function share(t: Trip) {
    if (!pages) return;
    const from = pages.from.name === HERE ? { ...pages.from, name: "נקודת המוצא" } : pages.from;
    const url = shareLink(location.origin, { from, to: pages.to, at: t.start });
    const rides = t.legs.filter((l) => l.mode !== "WALK").map((l) => `${kindName[kind(l.mode)]}${l.line ? ` ${l.line}` : ""}`).join(", ") || "הליכה";
    const text = `נסיעה אל ${pages.to.name}: יציאה ${otherDay(t.start) ? `ב${new Date(t.start).toLocaleDateString("he-IL", { weekday: "long", day: "numeric", month: "numeric", timeZone: "Asia/Jerusalem" })} ` : ""}ב־${clock(t.start)}, הגעה ב־${clock(t.end)} (${rides})`;
    try {
      if (navigator.share) { await navigator.share({ text, url }); return; }
      await navigator.clipboard.writeText(`${text}\n${url}`); toast("הקישור הועתק");
    } catch (e) { if ((e as Error).name !== "AbortError") toast("לא הצלחנו לשתף"); }
  }

  const estimates = useEstimates(stopId ?? "")[stopId ?? ""];
  const coming = board && withEstimates(board, estimates).filter((d) => minutesUntil(d.time) >= -1).sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  const axis = trips && axisOf(trips);
  const age = typicalAge(vehicles.map((v) => v.recordedAt));
  const isSaved = !!stop && saved.stops.some((s) => s.id === stop.id);
  const lineSaved = (d: Departure) => !!stop && saved.lines.some((l) => l.stopId === stop.id && lineKey(l) === lineKey(d));
  /** Following a line also saves its stop, because lines are shown under their stop. */
  const toggleLine = (d: Departure) => {
    if (!stop) return;
    if (lineSaved(d)) save({ lines: saved.lines.filter((l) => l.stopId !== stop.id || lineKey(l) !== lineKey(d)) });
    else save({ stops: isSaved ? saved.stops : [...saved.stops, stop], lines: [...saved.lines, { stopId: stop.id, line: d.line, headsign: d.headsign, mode: d.mode }] });
  };
  const thisMonth = byMonth(rides).find((m) => m.key === monthOf(Date.now()));
  const ride = trip && rideOf(trip), logged = !!ride && rides.some((r) => r.id === ride.id);
  const toggleRide = () => {
    if (!ride) return;
    const ok = changeRides((old) => logged ? old.filter((r) => r.id !== ride.id) : [...old.filter((r) => r.id !== ride.id), ride]);
    toast(!ok ? "לא הצלחנו לשמור בטלפון" : logged ? "הנסיעה הוסרה מהיומן" : "הנסיעה נוספה ליומן");
  };
  const keepAs = (key: "home" | "work", button: HTMLElement) => {
    const old = saved[key];
    if (!to) return;
    save({ [key]: to }); pulse(button);
    if (old && old.name !== to.name) toast(key === "home" ? "כתובת הבית הוחלפה" : "כתובת העבודה הוחלפה", { action: "ביטול", onAction: () => save({ [key]: old }) });
  };
  /** The first ride, when nothing runs at the time that was asked for. Walking is always possible, so it does not count. */
  const firstRide = trips && pages && !pages.params.arriveBy ? quietUntil(trips.filter((t) => t.legs.some((l) => l.mode !== "WALK")).map((t) => t.start), pages.asked) : null;
  const nextBus = coming ? quietUntil(coming.filter((d) => !d.cancelled && !passed(d)).map((d) => d.time), Date.now()) : null;
  const named = to && saved.places.find((p) => samePlace(p.place, to));
  const searchNear = me ?? area?.center ?? { lat: 32.07, lon: 34.78 };
  const pinned = (key: "home" | "work", label: string) => (
    <button className="chip" onClick={() => (saved[key] ? planTo(saved[key]!) : openEdit())}>
      <strong>{label}</strong><small>{saved[key]?.name ?? "הוספת כתובת"}</small>
    </button>
  );

  return (
    <main>
      <div className="tools">
        <button onClick={() => { if (me) setFocus({ ...me, zoom: 15.5 }); locate(!me); }} aria-label="למיקום שלי">
          <svg viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="6" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" /></svg>
        </button>
        <Kibi />
        <button className="pay" onClick={() => setPaying(true)}>תשלום</button>
      </div>
      <div className="credit" dir="ltr"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a> · <a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a></div>
      <div className="notices" role="status">
        {!online && <p>אין חיבור לרשת. אי אפשר להציג זמנים ומיקומים.</p>}
        {online && notice.live && <p>מיקומי האוטובוסים לא זמינים כרגע</p>}
        {!notice.live && age !== null && age >= 2 && <p>האוטובוסים מוצגים במיקום מלפני כ־{age} דק׳</p>}
        {online && notice.stops && <p>לא הצלחנו לטעון תחנות</p>}
        {area && !near && view === "home" && <p>מתקרבים במפה כדי לראות תחנות ואוטובוסים</p>}
      </div>

      <section ref={sheet} className={`sheet ${view}`} aria-label="תחנות ונסיעות">
        {alight && <GetOff key={alight.trip.id} trip={alight.trip} audio={alight.audio} stop={() => setAlight(null)} />}
        {bus && (
          <div className="buscard ux-enter">
            <Badge mode={bus.mode} line={bus.line} />
            <div><strong>{bus.destination ? `לכיוון ${bus.destination}` : kindName[kind(bus.mode)]}</strong>
              <small>{[bus.agency, `המיקום עודכן ${ago(bus.recordedAt)}`].filter(Boolean).join(" · ")}</small></div>
            <button className="plain" aria-label="סגירת פרטי האוטובוס" onClick={() => setBus(null)}>✕</button>
          </div>
        )}

        {view === "home" && <>
          <h1 className="sr" tabIndex={-1}>סע לקיבינימט</h1>
          <ReminderSet {...reminding} />
          {saved.stops.length === 0 && <div className="card hello"><Kibi size={128} /><div><strong className="bubble">אני קיבי.</strong>
            <p className="hint">נגיעה בתחנה במפה מציגה את האוטובוסים הקרובים. אפשר לשמור תחנות שחוזרים אליהן.</p></div></div>}
          <FavouriteStops saved={saved} onOpen={openStop}>
            <button className="where" onClick={() => planTo(null)}><svg viewBox="0 0 24 24" aria-hidden><circle cx="11" cy="11" r="7" /><path d="M16.5 16.5 21 21" /></svg><span>נו, לאן? <Typed words={PLACES} /></span></button>
            <div className="chips">{pinned("home", "הבית")}{pinned("work", "העבודה")}
              {saved.places.map((p) => <button key={p.id} className="chip" onClick={() => planTo(p.place)}><strong>{p.label}</strong><small>{p.place.name}</small></button>)}
              <button className="chip add" onClick={() => openEdit(true)}>+ הוספת מקום</button></div>
          </FavouriteStops>
          <div className="card more">
          <div className="titlerow"><h2>מועדפים</h2><button className="plain" onClick={() => openEdit()}>עריכה</button></div>
          {stops.length > 0 && <details className="nearby" open={nearOpen} onToggle={(e) => setNearOpen(e.currentTarget.open)}><summary>תחנות קרובות ברשימה</summary>
            <ul className="rows">{[...stops].sort((a, b) => metres(searchNear, a) - metres(searchNear, b)).slice(0, 8).map((s) => <li key={s.id}><button onClick={() => openStop(s)}>
              <strong>{s.name}</strong><small>{[s.code && `תחנה ${s.code}`, me && `${Math.round(metres(me, s) / 10) * 10} מ׳ ממך`].filter(Boolean).join(" · ")}</small></button></li>)}</ul></details>}
          <button className="plain logline" onClick={() => setView("log")}>יומן נסיעות{thisMonth && <small>החודש: {shekels(thisMonth.total)}</small>}</button>
          <footer>
            מסלולים: <a href="https://transitous.org/sources/" target="_blank" rel="noreferrer">Transitous</a> · מיקומים: <a href="https://open-bus.hasadna.org.il/" target="_blank" rel="noreferrer">דאטאבוס, הסדנא לידע ציבורי</a> · מפה: <a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a>, <a href="https://openmaptiles.org" target="_blank" rel="noreferrer">OpenMapTiles</a> · נתוני משרד התחבורה · <a href="/status">בדיקת מערכת</a>
            {process.env.NEXT_PUBLIC_SOURCE_URL && <> · <a href={process.env.NEXT_PUBLIC_SOURCE_URL} target="_blank" rel="noreferrer">קוד המקור</a></>}
          </footer></div>
        </>}

        {view === "edit" && <>
          <header><button className="plain" onClick={goHome}>חזרה</button><div><h1 tabIndex={-1}>עריכת מועדפים</h1></div><span /></header>
          <EditFavourites saved={saved} save={save} near={searchNear} adding={adding} />
        </>}

        {view === "log" && <>
          <header><button className="plain" onClick={goHome}>חזרה</button><div><h1 tabIndex={-1}>יומן נסיעות</h1></div><span /></header>
          <RideLog rides={rides} change={changeRides} />
        </>}

        {view === "stop" && stop && <>
          <header><button className="plain" onClick={goHome}>חזרה</button>
            <div><h1 tabIndex={-1}>{stop.name}</h1>{stop.code && <small>תחנה {stop.code}</small>}</div>
            <button className="plain" aria-pressed={isSaved} onClick={(e) => { pulse(e.currentTarget); if (isSaved) removeStop(saved, save, stop); else save({ stops: [...saved.stops, stop] }); }}><SwapIcon on={isSaved} off="☆" onIcon="★" /> {isSaved ? "שמורה" : "שמירה"}</button>
          </header>
          {line && <button className="filter ux-enter" onClick={() => setLine(null)}>במפה: רק {line.name ? `קו ${line.name}` : "הרכבת שבחרתם"} ({vehicles.length}) ✕</button>}
          {boardFailed && board && <p className="note">לא הצלחנו לעדכן. מוצגים הזמנים האחרונים שהתקבלו.</p>}
          {boardFailed && !board && <KibiSays mood="stuck" say={online ? "נתקענו." : "אין קליטה."}>{online ? "זמני התחנה לא זמינים כרגע. מנסים שוב כל חצי דקה." : "אין חיבור לרשת, ולכן אין זמנים. הם יופיעו כשהחיבור יחזור."}</KibiSays>}
          <p className="sr" role="status">{!board && !boardFailed ? "טוענים זמנים" : ""}</p>
          {!board && !boardFailed && <Skeleton rows={4} />}
          {coming?.length === 0 && <KibiSays mood="asleep" say="שקט פה.">אין יציאות קרובות מהתחנה הזאת.</KibiSays>}
          {nextBus && <Quiet what="stop" first={nextBus} asked={Date.now()} now />}
          {!!coming?.length && <div className="ux-reveal">
          <p className="nowline"><span><span className="sr">עכשיו </span>{clock(new Date().toISOString())}</span></p>
          <ul className="board">{coming.map((d, i) => {
            const on = !!line && line.ref === d.lineRef;
            // Only what really leaves counts as an end of the wait.
            const before = coming.slice(0, i).findLast((x) => !x.cancelled && !passed(x)), wait = Math.round((Date.parse(d.time) - (before ? Date.parse(before.time) : Date.now())) / 60000);
            const day = otherDay(d.time);
            return <li key={d.id} className={`${kind(d.mode)} ${d.cancelled || passed(d) ? "gone" : d.realTime ? "now" : d.estimate ? "guess" : ""}`} style={{ paddingTop: `${0.5 + spaceFor(i ? Math.min(wait, minutesUntil(d.time) - minutesUntil(coming[i - 1].time)) : wait)}rem` }}>
              {wait >= 20 && !(nextBus && !i) && !d.cancelled && !passed(d) && <small className="pause">{duration(wait)} בלי יציאות</small>}
              {day && day !== (i ? otherDay(coming[i - 1].time) : "") && <strong className="newday">{dayName(d.time)}</strong>}
              <time>{clock(d.time)}</time>
              <div className={on ? "card on" : "card"}><button disabled={!d.lineRef} aria-pressed={on} className="dep" onClick={() => d.lineRef && setLine({ ref: d.lineRef, name: d.line })}>
                <Badge mode={d.mode} line={d.line} />
                <span className="to"><strong>{d.headsign}</strong><small>{d.agency && !d.estimate && `${d.agency} · `}<span className={d.realTime ? "live" : ""}>{source(d)}</span></small></span>
                <span className="time">{d.cancelled ? <strong className="off">בוטל</strong> : passed(d) ? <strong>עבר</strong> : <Cube departure={d} />}</span>
              </button>
              <button className="star" aria-pressed={lineSaved(d)} aria-label={`מועדפים: ${d.line && `קו ${d.line} `}לכיוון ${d.headsign}`} onClick={(e) => { pulse(e.currentTarget); toggleLine(d); }}><SwapIcon on={lineSaved(d)} off="☆" onIcon="★" /></button></div></li>;
          })}</ul></div>}
          {!!coming?.length && <p className="hint">נגיעה בקו מציגה איפה היו האוטובוסים שלו לפני כמה דקות. ☆ מוסיף את הקו למסך הבית.{coming.some((d) => d.estimate) && " הערכה: לפי המיקום של האוטובוס לפני כמה דקות, ואם עוד לא יצא, לפי האיחור של הקודמים בקו. רוב האוטובוסים מגיעים בטווח הזה, אבל לא כולם."}</p>}
        </>}

        {view === "plan" && <>
          <header><button className="plain" onClick={goHome}>חזרה</button><div><h1 tabIndex={-1}>תכנון נסיעה</h1></div><span /></header>
          <div className="route"><SearchField label="מאיפה" value={from} fallback={me ? HERE : undefined} placeholder="כתובת, מקום או תחנה" near={searchNear} onPick={(p) => edit(() => setFrom(p))} />
          <SearchField label="לאן" value={to} placeholder="כתובת, מקום או תחנה" near={searchNear} autoFocus={!to} onPick={(p) => edit(() => { setTo(p); setNaming(false); })} /></div>
          {to && <div className="pins">
            <button className="plain" onClick={(e) => keepAs("home", e.currentTarget)}>{saved.home?.name === to.name ? "✓ נשמר כבית" : "שמירה כבית"}</button>
            <button className="plain" onClick={(e) => keepAs("work", e.currentTarget)}>{saved.work?.name === to.name ? "✓ נשמר כעבודה" : "שמירה כעבודה"}</button>
            {named ? <span className="kept">✓ נשמר בשם {named.label}</span> : !naming && <button className="plain" onClick={() => setNaming(true)}>שמירה בשם…</button>}
          </div>}
          {to && naming && !named && <PlaceForm fixed place={to} near={searchNear} onCancel={() => setNaming(false)}
            onSave={(label, place) => { save((old) => ({ places: [...old.places, newPlace(label, place)] })); setNaming(false); toast(`״${label}״ נוסף למסך הבית`); }} />}
          <div className="when" role="group" aria-label="זמן הנסיעה">
            <GlideIndicator activeKey={when} activeSelector="[aria-pressed=true]" />
            {([["now", "עכשיו"], ["depart", "יציאה ב…"], ["arrive", "הגעה עד…"]] as const).map(([k, t]) =>
              <button key={k} aria-pressed={when === k} onClick={() => edit(() => { setWhen(k); if (k !== "now" && !at) setAt(localInput(new Date(Date.now() + 36e5))); })}>{t}</button>)}
          </div>
          {when !== "now" && <input className="at" type="datetime-local" aria-label="תאריך ושעה" value={at} onChange={(e) => edit(() => setAt(e.target.value))} />}
          {!start && noLocation && <p className="note">אין גישה למיקום, אז צריך לבחור נקודת מוצא.</p>}
          {!trips && <button className="primary" disabled={!start || !to} aria-busy={planning === "busy"} onClick={search}>{planning === "busy" ? "מחפשים מסלולים…" : "הצגת מסלולים"}</button>}
          {!start && !noLocation && to && <p className="note">ממתינים למיקום שלכם. אפשר גם לבחור נקודת מוצא.</p>}
          {planning === "busy" && <Skeleton rows={2} tall />}
          {planning === "failed" && <KibiSays mood="stuck" say={online ? "נתקענו." : "אין קליטה."} alert>{online ? "תכנון הנסיעה לא זמין כרגע. כדאי לנסות שוב בעוד רגע." : "אין חיבור לרשת, ולכן אי אפשר לתכנן נסיעה."}</KibiSays>}
          <p className="sr" role="status">{planning === "busy" ? "מחפשים מסלולים" : trips ? `${trips.length} מסלולים` : ""}</p>
          {trips?.length === 0 && <KibiSays say="לשם אני לא מגיע.">לא מצאנו מסלול. אפשר לנסות שעה אחרת או נקודה קרובה.</KibiSays>}
          {firstRide && pages && <Quiet what="trips" first={firstRide} asked={pages.asked} now={!pages.params.time} />}
          {!!trips && trips.length > 1 && <div className="when four" role="group" aria-label="סידור המסלולים לפי">
            <GlideIndicator activeKey={order} activeSelector="[aria-pressed=true]" />
            {orders.map(([k, t]) => <button key={k} aria-pressed={order === k} onClick={() => reflow(tripList.current, () => flushSync(() => setOrder(k)))}>{t}</button>)}</div>}
          {trips && pages?.earlier && <button className="plain page" aria-disabled={paging === "later"} aria-busy={paging === "earlier"} onClick={() => more("earlier")}>{paging === "earlier" ? "מחפשים…" : "מוקדם יותר"}</button>}
          {axis && <AxisTimes axis={axis} />}
          {trips && <ul className={fresh ? "trips ux-reveal" : "trips"} ref={tripList}>{sortTrips(trips, order).map((t) => { const fare = estimateFare(t.legs); return <li key={t.id} className="card"><button onClick={() => { setTrip(t); setLine(null); setFresh(false); setView("trip"); }}>
            <span className="line1"><strong>{duration(t.minutes)}</strong><span>{otherDay(t.start) && <b className="day">{otherDay(t.start)}</b>} {clock(t.start)} – {clock(t.end)}</span></span>
            {axis && <TripBar trip={t} axis={axis} />}
            <small>{[t.legs.filter((l) => l.mode !== "WALK").map((l) => `${kindName[kind(l.mode)]}${l.line && ` ${l.line}`}`).join(" ← "), changes(t), walkMinutes(t) > 0 && t.transfers > 0 && `${walkMinutes(t)} דק׳ הליכה`].filter(Boolean).join(" · ")}</small>
            {fare && <small>מחיר משוער: {shekels(fare.total)}, תעריף רגיל{fare.mayHaveChanged && <span className="warn"> · ייתכן שהשתנה</span>}{fare.cheaperDay !== undefined && ` · חופשי יומי: ${shekels(fare.cheaperDay)}`}</small>}
          </button></li>; })}</ul>}
          {paging === "failed" && <p className="note" role="alert">לא הצלחנו לטעון עוד מסלולים. כדאי לנסות שוב.</p>}
          {trips && pages?.later && <button className="plain page" aria-disabled={paging === "earlier"} aria-busy={paging === "later"} onClick={() => more("later")}>{paging === "later" ? "מחפשים…" : "מאוחר יותר"}</button>}
        </>}

        {view === "trip" && trip && <>
          <header><button className="plain" onClick={() => { setTrip(null); setLine(null); setView("plan"); }}>חזרה</button>
            <div><h1 tabIndex={-1}>{duration(trip.minutes)}</h1><small>{otherDay(trip.start) && <b className="day">{dayName(trip.start)}</b>} {clock(trip.start)} – {clock(trip.end)}</small></div><button className="plain" onClick={() => share(trip)}>שיתוף</button></header>
          <FareNote trip={trip} />
          <ol className="steps card">{trip.legs.map((l, i) => {
            const last = i === trip.legs.length - 1;
            return <li key={i} className={kind(l.mode)}>
              <time>{clock(l.start)}</time>
              <div>{l.mode === "WALK"
                ? <><strong>{last ? "הולכים ליעד" : `הולכים אל ${l.to.name}`}</strong><small>{l.minutes} דק׳{l.meters ? ` · ${Math.round(l.meters / 10) * 10} מ׳` : ""}</small></>
                : <><span className="ride"><Badge mode={l.mode} line={l.line} /><strong>{l.headsign && `לכיוון ${l.headsign}`}</strong></span>
                  <small>עולים ב{l.from.name}{l.from.code && ` (${l.from.code})`}</small>
                  <small>יורדים ב{l.to.name} ב־{clock(l.end)}, {l.stops === 1 ? "אחרי תחנה אחת" : `אחרי ${l.stops} תחנות`}</small>
                  {l.cancelled && <small className="off">הנסיעה בוטלה</small>}
                  {l.lineRef && kind(l.mode) === "bus" && <button className="plain" onClick={() => setLine(line?.ref === l.lineRef ? null : { ref: l.lineRef!, name: l.line })}>{line?.ref === l.lineRef ? `הסתרת האוטובוסים (${vehicles.length})` : "איפה האוטובוס?"}</button>}</>}
              </div></li>;
          })}
          <li className="end"><time>{clock(trip.end)}</time><div><strong>הגעתם{to ? ` אל ${to.name}` : ""}</strong></div></li></ol>
          <Remind key={trip.id} trip={trip} to={to?.name ?? ""} {...reminding} />
          {ride && isNow(trip, Date.now()) && alight?.trip.id !== trip.id && <button className="secondary" onClick={() => { setAlight({ trip, audio: openSound() }); sheet.current?.scrollTo(0, 0); }}>התראה לפני הירידה</button>}
          {ride && <button className="secondary" aria-pressed={logged} onClick={toggleRide}>{logged ? "✓ ביומן הנסיעות" : "הוספה ליומן הנסיעות"}</button>}
          <p className="hint">הקישור לשיתוף כולל את נקודת המוצא ואת היעד.</p>
        </>}
      </section>
      {/* Last, so that the keyboard and screen readers reach the panel before hundreds of buses. */}
      <MapView focus={focus} me={me} stops={view === "trip" ? [] : stops} stop={stop} vehicles={vehicles} trip={view === "trip" ? trip : null} fitLine={view === "stop" && line ? line.ref : null}
        onMove={onMove} onStop={openStop} onVehicle={setBus} />
      {paying && <Pay saved={saved} save={save} close={() => setPaying(false)} />}
    </main>
  );
}
