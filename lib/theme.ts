"use client";
import { useEffect, useState } from "react";
import { CHANGED, KEY } from "./theme-script";

// The theme is the `data-theme` of <html>. It follows the phone until the rider
// chooses the other one. Choosing the phone's own theme again follows it again.
export type Theme = "light" | "dark";
export const themeNow = (): Theme => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");
export function onTheme(run: () => void) {
  window.addEventListener(CHANGED, run);
  return () => window.removeEventListener(CHANGED, run);
}
/** Goes to the other theme, and remembers it only if it is not what the phone has. */
export function switchTheme() {
  const next = themeNow() === "dark" ? "light" : "dark";
  try {
    if (matchMedia("(prefers-color-scheme: dark)").matches === (next === "dark")) localStorage.removeItem(KEY); else localStorage.setItem(KEY, next);
  } catch { return; }
  window.dispatchEvent(new Event(KEY));
}
export function useTheme(): Theme {
  const [theme, setTheme] = useState<Theme>("light");
  useEffect(() => { const read = () => setTheme(themeNow()); read(); return onTheme(read); }, []);
  return theme;
}
