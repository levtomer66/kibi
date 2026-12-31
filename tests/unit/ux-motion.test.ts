import { test } from 'node:test';
import assert from 'node:assert/strict';
import { odometerParts, glideDirection, restoreAt } from '../../components/ux/ux-motion';

test('odometerParts splits digits from the rest and keeps order', () => {
  assert.deepEqual(odometerParts('$1,204'), [
    { kind: 'char', ch: '$' },
    { kind: 'digit', d: 1 },
    { kind: 'char', ch: ',' },
    { kind: 'digit', d: 2 },
    { kind: 'digit', d: 0 },
    { kind: 'digit', d: 4 },
  ]);
});

test('odometerParts handles negatives and decimals', () => {
  assert.deepEqual(odometerParts('-3.5').map((p) => (p.kind === 'digit' ? p.d : p.ch)), ['-', 3, '.', 5]);
  assert.deepEqual(odometerParts(''), []);
});

test('glideDirection says which edge leads', () => {
  assert.equal(glideDirection(null, { left: 10, width: 40 }), 'none');
  assert.equal(glideDirection({ left: 10, width: 40 }, { left: 80, width: 40 }), 'right');
  assert.equal(glideDirection({ left: 80, width: 40 }, { left: 10, width: 40 }), 'left');
  assert.equal(glideDirection({ left: 10, width: 40 }, { left: 10, width: 40 }), 'none');
});

test('restoreAt puts back only the deleted item, in place', () => {
  const same = (a: { id: number }, b: { id: number }) => a.id === b.id;
  // Meanwhile item 3 was deleted too: it must stay deleted.
  assert.deepEqual(restoreAt([{ id: 1 }], { id: 2 }, 1, same), [{ id: 1 }, { id: 2 }]);
  assert.deepEqual(restoreAt([{ id: 1 }, { id: 3 }], { id: 2 }, 1, same), [{ id: 1 }, { id: 2 }, { id: 3 }]);
  assert.deepEqual(restoreAt([{ id: 1 }], { id: 2 }, 9, same), [{ id: 1 }, { id: 2 }]);
  const kept = [{ id: 2 }];
  assert.equal(restoreAt(kept, { id: 2 }, 0, same), kept);
});

