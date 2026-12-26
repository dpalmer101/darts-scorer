import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NUMBERS, hitAt, polar } from '../src/board.js';

const labelAt = (radius, degrees) => {
  const { x, y } = polar(radius, degrees);
  return hitAt(x, y).label;
};

test('scores every single, double and treble', () => {
  NUMBERS.forEach((number, i) => {
    assert.equal(labelAt(60, i * 18), `${number}`);
    assert.equal(labelAt(103, i * 18), `T${number}`);
    assert.equal(labelAt(134, i * 18), `${number}`);
    assert.equal(labelAt(166, i * 18), `D${number}`);
  });
});

test('scores the bull, outer bull and misses', () => {
  assert.equal(hitAt(0, 0).score, 50);
  assert.equal(hitAt(0, -11).score, 25);
  assert.equal(hitAt(0, 171).score, 0);
});

test('splits neighbouring numbers at the wire', () => {
  assert.equal(labelAt(60, 8.9), '20');
  assert.equal(labelAt(60, 9.1), '1');
  assert.equal(labelAt(60, -9.1), '5');
});
