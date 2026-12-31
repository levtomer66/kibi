export const KEY = "kibi:theme", CHANGED = "kibi-theme";
const BAR = { light: "#0b5c58", dark: "#0c1a1b" };

/** Runs in <head> before anything is drawn, so that the page never flashes in the other theme. */
export const themeScript = `(()=>{const d=document,q=matchMedia("(prefers-color-scheme: dark)"),bar=${JSON.stringify(BAR)};
const set=()=>{let t;try{t=localStorage.getItem("${KEY}")}catch{}if(t!=="light"&&t!=="dark")t=q.matches?"dark":"light";
d.documentElement.dataset.theme=t;d.querySelectorAll("meta[name=theme-color]").forEach(m=>{m.content=bar[t]});dispatchEvent(new Event("${CHANGED}"))};
set();q.addEventListener("change",set);addEventListener("DOMContentLoaded",set);addEventListener("storage",set);addEventListener("${KEY}",set)})()`;
