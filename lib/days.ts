// Which day a time is on, and whether anything runs at all. Before Shabbat the
// next bus is often a day away, and its clock time alone looks like tonight.

const HOUR = 3600000, ZONE = "Asia/Jerusalem";
const date = (t: number) => new Date(t).toLocaleDateString("en-CA", { timeZone: ZONE });
const show = (t: number, o: Intl.DateTimeFormatOptions) => new Date(t).toLocaleDateString("he-IL", { timeZone: ZONE, ...o });
/** Days from today: 0 is today, 1 tomorrow. */
const ahead = (t: number, now: number) => Math.round((Date.parse(date(t)) - Date.parse(date(now))) / (24 * HOUR));

/** With this long a wait nothing runs now, and the rider has to hear it in words. */
const QUIET = 1.5 * HOUR;

/** "היום", "מחר, שבת" or "יום ב׳ 4.1". */
export function dayName(iso: string, now = Date.now()): string {
  const t = Date.parse(iso), days = ahead(t, now), name = show(t, { weekday: "long" }).replace(/^יום שבת$/, "שבת");
  return days === 0 ? "היום" : days === 1 ? `מחר, ${name}` : `${name} ${show(t, { day: "numeric", month: "numeric" })}`;
}

/** "מחר" or the weekday for a time on another day. Not for the next hours of a night out. */
export function otherDay(iso: string, now = Date.now()): string {
  const t = Date.parse(iso), days = ahead(t, now);
  if (!days || (days > 0 && t - now < 3 * HOUR)) return "";
  return days === 1 ? "מחר" : days === -1 ? "אתמול" : show(t, { weekday: "short", ...(Math.abs(days) > 6 && { day: "numeric", month: "numeric" }) });
}

/** From Friday afternoon to Saturday evening. Some lines run then, most do not. */
export function onShabbat(t: number): boolean {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, weekday: "short", hour: "2-digit", hourCycle: "h23" }).formatToParts(t).map((x) => [x.type, x.value]));
  return (p.weekday === "Fri" && +p.hour >= 14) || (p.weekday === "Sat" && +p.hour < 21);
}

/** The first time after `asked`, when that is so far away that nothing runs at `asked`. Null when the wait is normal. */
export function quietUntil(times: string[], asked: number): string | null {
  const first = Math.min(...times.map(Date.parse).filter((t) => t >= asked - 5 * 60000));
  return Number.isFinite(first) && first - asked >= QUIET ? new Date(first).toISOString() : null;
}
