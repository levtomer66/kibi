import { handleCallback } from "@vercel/queue";
import { pushKey, remind, type Reminder } from "@/lib/push";

/** Vercel's queue calls this when a reminder is due. It has no public address, see vercel.json. */
export const POST = handleCallback<Reminder>(async (r) => {
  const k = pushKey();
  if (!k) throw new Error("PUSH_KEY is missing");
  console.log("reminder", await remind(r, k));
}, { retry: (_e, m) => (m.deliveryCount > 5 ? { acknowledge: true } : { afterSeconds: 10 * m.deliveryCount }) });
