export type Mood = "meh" | "stuck" | "asleep";

/** Kibi the bus. Decoration only: the words next to it say what matters. Used where there is nothing else to show. */
export default function Kibi({ mood = "meh", size = 104 }: { mood?: Mood; size?: number }) {
  return <svg className="kibi" viewBox="0 0 220 150" width={size} aria-hidden>
    <g stroke="#14233f" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round" fill="none">
      <rect x="14" y="14" width="192" height="106" rx="26" fill="#ff6a45" /><rect x="30" y="30" width="160" height="50" rx="14" fill="#fff" /><path d="M110 30v50" />
      {mood === "asleep" ? <path d="M54 58q16 12 32 0M134 58q16 12 32 0" />
        : <><circle cx="70" cy="59" r="8" fill="#14233f" /><circle cx="150" cy="59" r="8" fill="#14233f" />
          <path d={mood === "stuck" ? "M34 55l66-13M186 55l-66-13" : "M30 46h80M110 46h80"} strokeWidth="7" /></>}
      <path d={mood === "asleep" ? "M100 100h20" : mood === "stuck" ? "M84 104q8-10 16-3t16 0 16-2" : "M86 100q24-9 46 3"} />
      <circle cx="60" cy="122" r="17" fill="#14233f" /><circle cx="160" cy="122" r="17" fill="#14233f" /></g>
    <g fill="#ffe27a"><circle cx="34" cy="98" r="6" /><circle cx="186" cy="98" r="6" /></g><g fill="#fff"><circle cx="60" cy="122" r="6" /><circle cx="160" cy="122" r="6" /></g>
  </svg>;
}

/** An empty or failed screen: Kibi, a word from it, and what the rider needs to know. */
export function KibiSays({ mood, say, alert, children }: { mood?: Mood; say: string; alert?: boolean; children: React.ReactNode }) {
  return <div className="says"><Kibi mood={mood} /><div><strong className="bubble">{say}</strong><p className="note" role={alert ? "alert" : undefined}>{children}</p></div></div>;
}
