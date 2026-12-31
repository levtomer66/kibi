// Imperative motion helpers (Web Animations API). Every one is a no-op, or
// runs its callback at once, when the person asked for reduced motion.

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** "Pulse to confirm": a short squeeze-and-bounce on the element that just did something. */
export function pulse(el: Element | null | undefined): void {
  if (!el || prefersReducedMotion() || !('animate' in el)) return;
  (el as HTMLElement).animate(
    [{ scale: '1' }, { scale: '0.94' }, { scale: '1.04' }, { scale: '1' }],
    { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' },
  );
}

/**
 * "Delete collapse": folds the element away (height, padding and margin to 0)
 * and then runs `done`, so the list closes the gap instead of jumping.
 * `done` always runs, also when the animation can't. The returned promise
 * settles after `done`, so a fast server failure can wait for the fold.
 */
export function collapseThen(el: Element | null | undefined, done: () => void): Promise<void> {
  if ((el as HTMLElement | null)?.inert) return Promise.resolve(); // already folding: its action runs once
  if (!el || prefersReducedMotion() || !('animate' in el)) { done(); return Promise.resolve(); }
  const node = el as HTMLElement;
  const cs = getComputedStyle(node);
  node.style.overflow = 'hidden';
  node.inert = true; // a second tap on a folding row must not run its action again
  const anim = node.animate(
    [
      { height: `${node.offsetHeight}px`, opacity: 1, paddingBlock: cs.paddingBlock, marginBlock: cs.marginBlock, transform: 'none' },
      { height: '0px', opacity: 0, paddingBlock: '0px', marginBlock: '0px', transform: 'scale(.98)' },
    ],
    { duration: 240, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' },
  );
  let ran = false;
  return new Promise<void>((resolve) => {
    const finish = () => {
      if (ran) return;
      ran = true;
      done();
      // If the caller keeps the node (a failed request, a list keyed by index),
      // un-fold it once React has committed: an unmounted node won't care.
      requestAnimationFrame(() => requestAnimationFrame(() => { anim.cancel(); node.style.overflow = ''; node.inert = false; }));
      resolve();
    };
    anim.finished.then(finish, finish);
  });
}

/**
 * "Origin-aware menu": point a popover's transform-origin at the button that
 * opened it, so it grows from there. Pair with the `ux-pop` class.
 */
export function originFrom(trigger: Element | null | undefined, pop: HTMLElement | null | undefined): void {
  if (!trigger || !pop) return;
  const t = trigger.getBoundingClientRect();
  const p = pop.getBoundingClientRect();
  const x = t.left + t.width / 2 - p.left;
  const y = t.top + t.height / 2 - p.top;
  pop.style.setProperty('--ux-origin', `${Math.round(x)}px ${Math.round(y)}px`);
}

/**
 * "Reflow": reorder a list so that every row glides to its new place. `update`
 * must change the DOM before it returns: reflow(list, () => flushSync(() => …)).
 * Measures and moves the rows themselves. A view transition would draw them
 * above the panel's sticky header and outside its scrolling area.
 */
export function reflow(list: Element | null | undefined, update: () => void): void {
  if (!list || prefersReducedMotion() || !('animate' in list)) { update(); return; }
  const before = new Map([...list.children].map((row) => [row, row.getBoundingClientRect().top]));
  update();
  for (const [row, top] of before) {
    if (!row.isConnected) continue;
    for (const a of row.getAnimations()) if (a.id === 'ux-reflow') a.cancel();
    const by = top - row.getBoundingClientRect().top;
    if (by) row.animate([{ translate: `0 ${by}px` }, { translate: '0 0' }], { id: 'ux-reflow', duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
}
