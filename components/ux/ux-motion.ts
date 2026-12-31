// Pure helpers behind the shared UX kit. Import-free so
// node --test (or any runner) can load it; see ux-motion.test.ts.

export type OdometerPart = { kind: 'digit'; d: number } | { kind: 'char'; ch: string };

/** Splits a formatted number ("$1,204", "-3.5") into rolling digits and fixed characters. */
export function odometerParts(text: string): OdometerPart[] {
  return Array.from(text).map((ch) =>
    ch >= '0' && ch <= '9' ? { kind: 'digit', d: ch.charCodeAt(0) - 48 } : { kind: 'char', ch },
  );
}

export type Box = { left: number; width: number };

/** Which way a tab pill travels, so its leading edge can move first. */
export function glideDirection(from: Box | null, to: Box): 'left' | 'right' | 'none' {
  if (!from) return 'none';
  if (to.left > from.left) return 'right';
  if (to.left < from.left) return 'left';
  return 'none';
}

/**
 * Rollback for an optimistic delete: put back just the one item, at its old
 * index (clamped), unless it is already there. Restoring a snapshot of the
 * whole list instead would undo any other add or delete made meanwhile.
 */
export function restoreAt<T>(list: T[], item: T, index: number, same: (a: T, b: T) => boolean): T[] {
  if (list.some((x) => same(x, item))) return list;
  const at = Math.min(Math.max(0, index), list.length);
  return [...list.slice(0, at), item, ...list.slice(at)];
}
