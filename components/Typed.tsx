"use client";
import { useEffect, useState } from "react";

const TYPE = 95, ERASE = 45, HOLD = 1700, ROUNDS = 3;

/** Types the words one after the other, as decoration. After a few rounds it rests on the last word, so that it does not distract for ever. */
export default function Typed({ words }: { words: string[] }) {
  const [text, setText] = useState("");
  const [resting, setResting] = useState(false);
  const all = words.join("\n");
  useEffect(() => {
    const list = all.split("\n"), last = list.length * ROUNDS - 1;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setText(list[0]); setResting(true); return; }
    let timer: ReturnType<typeof setTimeout>;
    const step = (turn: number, length: number, erasing: boolean) => {
      const word = list[turn % list.length];
      setText(word.slice(0, length));
      const next = erasing ? (length ? () => step(turn, length - 1, true) : () => step(turn + 1, 1, false))
        : length < word.length ? () => step(turn, length + 1, false) : turn < last ? () => step(turn, length - 1, true) : null;
      if (!next) { setResting(true); return; }
      timer = setTimeout(next, erasing ? ERASE : length < word.length ? TYPE : HOLD);
    };
    timer = setTimeout(() => step(0, 1, false), 400);
    return () => clearTimeout(timer);
  }, [all]);
  return <span className={resting ? "typed" : "typed typing"} aria-hidden>{text}</span>;
}
