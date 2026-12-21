import test from 'node:test';
import assert from 'node:assert/strict';

import { resolvePoLineDeliveryState } from './poLineStatus.js';

test('over delivery uses a positive difference and Close Over status', () => {
  assert.deepEqual(
    resolvePoLineDeliveryState({ qty_order: 400, qty_received: 484, qty_per_kanban: 400 }),
    { key: 'close-over', label: 'Close Over', displayRemaining: 84, outstandingQty: 0 },
  );
});

test('shortage at or below 25 percent of packing closes under', () => {
  assert.equal(resolvePoLineDeliveryState({ qty_order: 3400, qty_received: 3383, qty_per_kanban: 500 }).key, 'close-under');
  assert.equal(resolvePoLineDeliveryState({ qty_order: 1000, qty_received: 875, qty_per_kanban: 500 }).key, 'close-under');
});

test('shortage above 25 percent of packing remains partial', () => {
  const state = resolvePoLineDeliveryState({ qty_order: 1000, qty_received: 700, qty_per_kanban: 500 });
  assert.equal(state.key, 'partial');
  assert.equal(state.displayRemaining, 300);
  assert.equal(state.outstandingQty, 300);
});

test('a line with no receipts stays open even when order is below tolerance', () => {
  assert.equal(resolvePoLineDeliveryState({ qty_order: 100, qty_received: 0, qty_per_kanban: 500 }).key, 'open');
});
