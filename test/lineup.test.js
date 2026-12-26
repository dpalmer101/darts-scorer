import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cameraMap, createScene } from '../src/sim/scene.js';
import { apply, invert, pose } from '../src/vision/homography.js';
import { DOTS, boardToPicture, findBoard } from '../src/vision/lineup.js';

test('works out where the camera is', () => {
  const { camera, focal } = pose(cameraMap({ side: 'right', distance: 500, angle: 45 }), 1080, 1440);
  assert.ok(Math.abs(camera.x - 353.6) < 1 && Math.abs(camera.z - 353.6) < 1, JSON.stringify(camera));
  assert.ok(Math.abs(focal - 1051) < 2);
});

test('maps the picture back to the board', () => {
  const map = cameraMap({ side: 'left' });
  const there = apply(map, 40, -90), back = apply(invert(map), there.x, there.y);
  assert.ok(Math.hypot(back.x - 40, back.y + 90) < 1e-6);
});

for (const side of ['left', 'right']) for (const roll of [-3, 3]) {
  test(`finds the board from the ${side}, tilted ${roll} degrees`, () => {
    const map = cameraMap({ side, roll });
    const { dots } = findBoard(createScene({ map }).frame());
    const back = invert(boardToPicture(dots));
    for (const dot of DOTS) {
      const seen = apply(map, dot.x, dot.y), read = apply(back, seen.x, seen.y);
      assert.ok(Math.hypot(read.x - dot.x, read.y - dot.y) < 2);
    }
  });
}

test('says so when there is no board', () => {
  const blank = { width: 300, height: 400, data: new Uint8ClampedArray(300 * 400 * 4).fill(120) };
  assert.equal(findBoard(blank), null);
});
