'use client';

// "Tab pill glide": a pill behind the active tab that slides to the next one,
// leading edge first, trailing edge catching up. Render it as the first child
// of a `position: relative` tab container; it finds the active tab with
// `activeSelector` and re-measures when `activeKey` changes or on resize.
// Style the pill per page through `className` (colour, radius, inset).

import React, { useLayoutEffect, useRef } from 'react';
import { glideDirection, type Box } from './ux-motion';

export default function GlideIndicator({
  activeKey,
  activeSelector = '.active, [aria-current="page"], [aria-selected="true"], .is-on',
  className,
}: {
  activeKey: unknown;
  activeSelector?: string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const last = useRef<Box | null>(null);

  useLayoutEffect(() => {
    const pill = ref.current;
    const box = pill?.parentElement;
    if (!pill || !box) return;
    const place = (animate: boolean) => {
      const active = box.querySelector<HTMLElement>(activeSelector);
      if (!active) { pill.style.opacity = '0'; last.current = null; return; }
      const next: Box = { left: active.offsetLeft, width: active.offsetWidth };
      const dir = animate ? glideDirection(last.current, next) : 'none';
      pill.dataset.dir = dir;
      pill.style.opacity = '1';
      pill.style.setProperty('--ux-pill-l', `${next.left}px`);
      pill.style.setProperty('--ux-pill-r', `${box.clientWidth - next.left - next.width}px`);
      pill.style.setProperty('--ux-pill-t', `${active.offsetTop}px`);
      pill.style.setProperty('--ux-pill-h', `${active.offsetHeight}px`);
      last.current = next;
      // The first placement lands without a transition (otherwise the pill
      // slides in from left:0); glides start once it has been placed.
      if (!pill.dataset.ready) requestAnimationFrame(() => { pill.dataset.ready = '1'; });
    };
    place(true);
    const ro = new ResizeObserver(() => place(false));
    ro.observe(box);
    return () => ro.disconnect();
  }, [activeKey, activeSelector]);

  return <span ref={ref} className={`ux-glide${className ? ` ${className}` : ''}`} aria-hidden />;
}
