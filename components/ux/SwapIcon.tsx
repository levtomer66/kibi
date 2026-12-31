'use client';

// "Crossfade icons with blur": two icons share one spot; switching `on`
// blurs and shrinks one out while the other sharpens in. Use for ☆/★,
// play/pause, copy/copied — any icon that flips state.

import React from 'react';

export default function SwapIcon({ on, off, onIcon, className }: { on: boolean; off: React.ReactNode; onIcon: React.ReactNode; className?: string }) {
  return (
    <span className={`ux-swap${on ? ' is-on' : ''}${className ? ` ${className}` : ''}`} aria-hidden>
      <span className="ux-swap-off">{off}</span>
      <span className="ux-swap-on">{onIcon}</span>
    </span>
  );
}
