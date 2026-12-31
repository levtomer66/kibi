import { kind, kindName } from "@/lib/client";

export default function Badge({ mode, line }: { mode: string; line: string }) {
  const k = kind(mode);
  return <span className={`badge ${k}`} dir="auto">{k === "walk" ? "הליכה" : line || kindName[k]}</span>;
}
