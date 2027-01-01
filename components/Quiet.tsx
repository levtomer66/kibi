import { KibiSays } from "@/components/Kibi";
import { clock } from "@/lib/client";
import { dayName, onShabbat } from "@/lib/days";

/** Says that nothing runs at the time that was asked for, and when it starts again. */
export default function Quiet({ first, asked, now, what }: { first: string; asked: number; /** The rider asked for now, not for a time of their choice. */ now: boolean; what: "trips" | "stop" }) {
  return <KibiSays mood="asleep" say={`${now ? "עכשיו אין נסיעות" : "בשעה הזאת אין נסיעות"} ${what === "stop" ? "מפה" : "לשם"}.`}>
    {onShabbat(asked) && "בשבת רוב הקווים לא נוסעים. "}{what === "stop" ? "היציאה הבאה מהתחנה:" : "הנסיעה הראשונה:"} <strong>{dayName(first)} ב־{clock(first)}</strong>.
  </KibiSays>;
}
