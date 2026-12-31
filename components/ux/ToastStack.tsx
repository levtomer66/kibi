'use client';

// "Toast stack" + undo: notifications compress into a pile, newest in front,
// and spread out on hover, focus or tap. Mount <ToastStack /> once, near the
// root, and call toast() from anywhere.

import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';

type Toast = { id: number; text: string; action?: string; onAction?: () => void; ms: number; leaving?: boolean };

const NONE: Toast[] = [];
let toasts: Toast[] = NONE;
let nextId = 1;
const subs = new Set<() => void>();
const set = (next: Toast[]) => { toasts = next; subs.forEach((f) => f()); };
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

/** Shows a toast; returns a function that dismisses it. */
export function toast(
  text: string,
  { action, onAction, ms = action ? 8000 : 4000 }: { action?: string; onAction?: () => void; ms?: number } = {},
): () => void {
  const id = nextId++;
  set([...toasts, { id, text, action, onAction, ms }]);
  return () => dismiss(id);
}

function dismiss(id: number) {
  if (!toasts.some((t) => t.id === id && !t.leaving)) return;
  set(toasts.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
  setTimeout(() => set(toasts.filter((t) => t.id !== id)), 200); // matches ux-toast-out
}

export default function ToastStack({ label = 'הודעות', className }: { label?: string; className?: string }) {
  const list = useSyncExternalStore(subscribe, () => toasts, () => NONE);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const left = useRef(new Map<number, number>());

  // Time runs only while the pile is closed and the tab is visible, so an Undo
  // never vanishes under the cursor.
  useEffect(() => {
    if (open || !list.length) return;
    const tick = setInterval(() => {
      if (document.hidden) return;
      for (const t of toasts) {
        if (t.leaving) continue;
        const ms = (left.current.get(t.id) ?? t.ms) - 100;
        left.current.set(t.id, ms);
        if (ms <= 0) { left.current.delete(t.id); dismiss(t.id); }
      }
    }, 100);
    return () => clearInterval(tick);
  }, [open, list.length]);

  // Under an emptied pile no pointerleave fires.
  useEffect(() => { if (!list.length) setOpen(false); }, [list.length]);

  // Depth and offsets from the front, using real heights (texts may wrap).
  useLayoutEffect(() => {
    const nodes = [...(box.current?.children ?? [])] as HTMLElement[];
    let y = 0;
    let depth = 0;
    for (const n of nodes.reverse()) {
      n.style.setProperty('--ux-toast-d', String(depth));
      n.style.setProperty('--ux-toast-y', `${-y}px`);
      if (n.dataset.leaving !== undefined) continue; // the rest closes its gap
      y += n.offsetHeight + 8;
      depth++;
    }
  }, [list]);

  return (
    <div
      ref={box}
      className={`ux-toasts${open ? ' is-open' : ''}${className ? ` ${className}` : ''}`}
      role="region"
      aria-label={label}
      aria-live="polite"
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOpen(true); }}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') setOpen(false); }}
      onClick={(e) => {
        // Touch has no hover: a tap opens and closes the pile.
        const mouse = (e.nativeEvent as PointerEvent).pointerType === 'mouse';
        if (!mouse && !(e.target as Element).closest('button')) setOpen((o) => !o);
      }}
      onFocus={(e) => { if (e.target.matches(':focus-visible')) setOpen(true); }} // not after a tap: time would stop for good
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
    >
      {list.map((t) => (
        <div key={t.id} className="ux-toast" data-leaving={t.leaving ? '' : undefined}>
          <span>{t.text}</span>
          {t.action && (
            <button type="button" disabled={t.leaving} onClick={() => { dismiss(t.id); t.onAction?.(); }}>
              {t.action}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
