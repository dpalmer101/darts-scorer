import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createScene } from '../src/sim/scene.js';
import { createView, usualPointLength } from '../src/vision/detect.js';
import { createWatcher } from '../src/vision/watcher.js';

const DARTS = [
  { x: 5, y: -132, leanX: 0, leanY: -0.05 },
  { x: -60, y: 110, leanX: 0.05, leanY: -0.1 },
  { x: 100, y: 85, leanX: 0, leanY: -0.05 }
];

for (const side of ['left', 'right']) {
  test(`follows a visit from the ${side}`, () => {
    const scene = createScene({ side });
    const see = createWatcher(createView(scene.map, scene.width, scene.height), scene.frame());
    const watch = (darts) => Array.from({ length: 6 }, () => see(scene.frame(darts))).filter(Boolean);

    assert.deepEqual(watch([]), []);
    DARTS.forEach((dart, i) => {
      const events = watch(DARTS.slice(0, i + 1));
      assert.equal(events.length, 1);
      assert.equal(events[0].type, 'dart');
      // Only that it is the right dart; accuracy.test.js covers precision.
      assert.ok(Math.hypot(events[0].dart.x - dart.x, events[0].dart.y - dart.y) < 15, JSON.stringify(events[0].dart));
    });
    assert.deepEqual(watch(DARTS.slice(0, 1)), [], 'pulling some darts is not a new dart');
    assert.deepEqual(watch([]), [{ type: 'pulled' }]);
    assert.equal(watch(DARTS.slice(0, 1))[0].type, 'dart');
  });
}

test('ignores someone standing in the way', () => {
  const scene = createScene();
  const see = createWatcher(createView(scene.map, scene.width, scene.height), scene.frame());
  const blocked = scene.frame();
  blocked.data.fill(90);
  assert.deepEqual([blocked, blocked, blocked, blocked, blocked].map(see).filter(Boolean), []);
});

test('learns point length from traces that agree', () => {
  assert.equal(usualPointLength([]), 25);
  assert.equal(usualPointLength([31, 30.5, 39.5, 31.5, 18, 39.6]), 31);
});
