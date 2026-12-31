"use client";
import { switchTheme, useTheme } from "@/lib/theme";

export type Mood = "meh" | "stuck" | "asleep";

/** In the dark Kibi is grumpy. */
const night: Record<Mood, React.ReactNode> = {
  meh: <><Pupils /><path d="M30 46h80M110 46h80" strokeWidth="7" /><path d="M86 100q24-9 46 3" /></>,
  stuck: <><Pupils /><path d="M34 55l66-13M186 55l-66-13" strokeWidth="7" /><path d="M84 104q8-10 16-3t16 0 16-2" /></>,
  asleep: <path d="M54 58q16 12 32 0M134 58q16 12 32 0M100 100h20" />,
};
/** In the light Kibi smiles, also when something is wrong: then with a drop of sweat. */
const day: Record<Mood, React.ReactNode> = {
  meh: <><Pupils open /><path d="M82 93q28 25 56 0z" fill="#fff" /></>,
  stuck: <><Pupils open /><path d="M86 97q26 16 48-3" /><path d="M180 36q-9 12 0 15 9-3 0-15z" fill="#8fd3f4" strokeWidth="3" /></>,
  asleep: <path d="M54 62q16-15 32 0M134 62q16-15 32 0M90 95q20 15 40 0" />,
};
function Pupils({ open }: { open?: boolean }) {
  return <>{[70, 150].map((x) => <g key={x}><circle cx={x} cy={open ? 55 : 59} r={open ? 11 : 8} fill="#14233f" />{open && <circle cx={x + 4} cy="50" r="4.5" fill="#fff" stroke="none" />}</g>)}</>;
}

/** Tapping Kibi switches between light and dark. */
export default function Kibi(props: { mood?: Mood; size?: number }) {
  const dark = useTheme() === "dark";
  return <button className="kibi-switch" aria-label={dark ? "קיבי: מעבר למצב בהיר" : "קיבי: מעבר למצב כהה"} onClick={switchTheme}><Drawing {...props} /></button>;
}

/** Kibi the bus. The words next to it say what matters. */
function Drawing({ mood = "meh", size = 104 }: { mood?: Mood; size?: number }) {
  return <svg className="kibi" viewBox="0 0 220 150" width={size} aria-hidden>
    <g stroke="#14233f" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round" fill="none">
      <rect x="14" y="14" width="192" height="106" rx="26" fill="#ff6a45" /><rect x="30" y="30" width="160" height="50" rx="14" fill="#fff" /><path d="M110 30v50" />
      <g className="day">{day[mood]}</g><g className="night">{night[mood]}</g>
      <circle cx="60" cy="122" r="17" fill="#14233f" /><circle cx="160" cy="122" r="17" fill="#14233f" /></g>
    <g fill="#ffe27a"><circle cx="34" cy="98" r="6" /><circle cx="186" cy="98" r="6" /></g><g fill="#fff"><circle cx="60" cy="122" r="6" /><circle cx="160" cy="122" r="6" /></g>
  </svg>;
}

/** An empty or failed screen: Kibi, a word from it, and what the rider needs to know. */
export function KibiSays({ mood, say, alert, children }: { mood?: Mood; say: string; alert?: boolean; children: React.ReactNode }) {
  return <div className="says"><Kibi mood={mood} /><div><strong className="bubble">{say}</strong><p className="note" role={alert ? "alert" : undefined}>{children}</p></div></div>;
}
