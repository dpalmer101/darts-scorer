import assert from 'node:assert/strict';
import { test } from 'node:test';
import { measure } from '../scripts/measure.js';

// A floor, not the target: it catches a change that makes detection worse.
test('scores most simulated darts', () => {
  const { right, thrown, noBoard } = measure({ visits: 12, seed: 100 });
  assert.equal(noBoard, 0);
  assert.ok(right / thrown > 0.68, `only ${right} of ${thrown} right`);
});
