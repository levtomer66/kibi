"use client";
import { useState } from "react";
import { clock, kind, kindName } from "@/lib/client";
import { MAX_DAYS, type Problem, type Reminder, type useReminder } from "@/lib/reminder";
import type { Trip } from "@/lib/types";

const problems: Record<Problem, string> = {
  iphone: "באייפון צריך קודם להוסיף את האפליקציה למסך הבית: שיתוף, ואז ״הוספה למסך הבית״. אחר כך פותחים אותה משם.",
  browser: "הדפדפן הזה לא תומך בתזכורות.",
  blocked: "ההתראות חסומות. אפשר לאשר אותן בהגדרות הטלפון.",
  failed: "לא הצלחנו לקבוע תזכורת. כדאי לנסות שוב.",
};
const LEADS = [5, 10, 20];
type Reminding = ReturnType<typeof useReminder>;
const day = (t: number) => new Date(t).toLocaleDateString("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric" });
/** With the date when it is not today. */
const when = (t: number) => `${day(t) === day(Date.now()) ? "" : `ב־${day(t)} `}ב־${clock(new Date(t).toISOString())}`;

/** The reminder that is set, on the home screen. */
export function ReminderSet({ reminder, busy, change }: Reminding) {
  const [failed, setFailed] = useState(false);
  if (!reminder) return null;
  return <div className="getoff"><div><strong>תזכורת {when(reminder.at)}</strong><small>{reminder.body}</small>{failed && <small className="warn" role="alert">לא הצלחנו לבטל. כדאי לנסות שוב.</small>}</div>
    <button className="plain" aria-label="ביטול התזכורת" disabled={busy} onClick={async () => setFailed(!!(await change(null)))}>ביטול</button></div>;
}

/** Offers a reminder for one trip. */
export default function Remind({ trip, to, ...r }: { trip: Trip; to: string } & Reminding) {
  const [problem, setProblem] = useState<Problem | null>(null);
  const [asked, setAsked] = useState(0);
  const leave = Date.parse(trip.start), left = leave - Date.now(), first = trip.legs.find((l) => l.mode !== "WALK");
  const leads = LEADS.filter((m) => left > m * 60000 + 30000);
  if (r.reminder?.tripId === trip.id) return <ReminderSet {...r} />;
  if (!leads.length || left > MAX_DAYS * 864e5) return null;
  const pick = async (m: number) => {
    setProblem(null); setAsked(m);
    const next: Reminder = { tripId: trip.id, at: leave - m * 60000, leave,
      body: `יציאה ב־${clock(trip.start)} לפי הלוח${to && ` אל ${to}`}.${first ? ` ${kindName[kind(first.mode)]}${first.line && ` ${first.line}`} ב־${clock(first.start)} מ${first.from.name}.` : ""}` };
    setProblem(await r.change(next));
  };
  return <div className="remind" role="group" aria-label="תזכורת לפני היציאה">
    <h2>תזכורת לפני היציאה</h2>
    <div className="when">{leads.map((m) => <button key={m} disabled={r.busy} aria-busy={r.busy && asked === m} onClick={() => pick(m)}>{m} דק׳ לפני</button>)}</div>
    {problem && <p className="note" role="alert">{problems[problem]}</p>}
    {r.reminder && <small>תזכורת חדשה תחליף את הקיימת.</small>}
  </div>;
}
