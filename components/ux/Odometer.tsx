'use client';

// "Number odometer": every digit rolls to its new value instead of swapping.
// Pass the already-formatted text (currency, separators): only 0–9 roll.
// Screen readers get the plain text; the strips are aria-hidden.

import React from 'react';
import { odometerParts } from './ux-motion';

const STRIP = '0123456789'.split('');

export default function Odometer({ value, className }: { value: string | number; className?: string }) {
  // Intl output carries direction marks (RTL locales, e.g. he-IL or ar: "\u200f123.40 \u200f…") that
  // would land as stray glyph slots inside the LTR strip: drop them.
  const text = String(value).replace(/[\u200e\u200f\u061c\u2066-\u2069]/g, '');
  const parts = odometerParts(text);
  // Key digits from the right, so "99 → 100" keeps the ones and tens in place.
  const n = parts.length;
  return (
    <span className={`ux-odo${className ? ` ${className}` : ''}`} dir="ltr">
      <span className="ux-sr">{text}</span>
      {parts.map((p, i) =>
        p.kind === 'digit' ? (
          <span key={`d${n - i}`} className="ux-odo-digit" aria-hidden>
            <span className="ux-odo-strip" style={{ transform: `translateY(${-p.d * 10}%)` }}>
              {STRIP.map((d) => <span key={d}>{d}</span>)}
            </span>
          </span>
        ) : (
          <span key={`c${n - i}`} className="ux-odo-char" aria-hidden>{p.ch}</span>
        ),
      )}
    </span>
  );
}
