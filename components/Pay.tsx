"use client";
import { useEffect, useRef } from "react";
import { originFrom } from "@/components/ux";
import type { Saved } from "@/lib/client";

// Fares can only be charged by apps that the Ministry of Transport approved, so
// this opens one of them. Android can launch the app directly; on an iPhone the
// App Store page shows "Open" when the app is installed.
const APPS = [
  { id: "hopon", name: "הופאון רב-פס", android: "co.hopon.client", ios: "https://apps.apple.com/app/id807807458" },
  { id: "moovit", name: "Moovit", android: "com.tranzmate", ios: "https://apps.apple.com/app/id498477945" },
];

export default function Pay({ saved, save, close }: { saved: Saved; save: (s: Partial<Saved>) => void; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  // showModal keeps the focus inside, closes on Escape and gives the focus back afterwards.
  useEffect(() => {
    if (dialog.current?.open) return;
    const opener = document.activeElement;
    dialog.current?.showModal();
    originFrom(opener, dialog.current);   // on a wide screen it grows from the button
  }, []);
  /** Slides away first. The timer is for when the animation does not run, such as in a hidden tab. */
  const shut = () => {
    dialog.current?.classList.add("is-closing");
    setTimeout(() => dialog.current?.close(), 400);
  };
  const open = (app: (typeof APPS)[number]) => {
    save({ payApp: app.id });
    const store = `https://play.google.com/store/apps/details?id=${app.android}`;
    window.location.href = /android/i.test(navigator.userAgent)
      ? `intent://#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=${app.android};S.browser_fallback_url=${encodeURIComponent(store)};end`
      : /iphone|ipad/i.test(navigator.userAgent) ? app.ios : store;
  };
  const apps = [...APPS].sort((a, b) => Number(b.id === saved.payApp) - Number(a.id === saved.payApp));
  return (
    <dialog ref={dialog} className="dialog ux-sheet" onAnimationEnd={(e) => { if (e.target === e.currentTarget && e.currentTarget.classList.contains("is-closing")) e.currentTarget.close(); }} aria-labelledby="pay-title" onClose={close} onClick={(e) => { if (e.target === e.currentTarget) shut(); }}>
      <div className="inner">
        <h2 id="pay-title">תשלום על הנסיעה</h2>
        <p>פותחים את אפליקציית התשלום וסורקים בה את הקוד שבאוטובוס.</p>
        {apps.map((a) => <button key={a.id} className={a.id === saved.payApp ? "primary" : "secondary"} onClick={() => open(a)}>{a.name}</button>)}
        <button className="plain" onClick={shut}>סגירה</button>
      </div>
    </dialog>
  );
}
