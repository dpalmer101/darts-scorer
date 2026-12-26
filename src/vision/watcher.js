// Watches a stream of pictures and says when a dart lands or the darts are pulled out.
import { detectDart, usualPointLength } from './detect.js';

const GRID = 4; // pixels between the points compared
const NOTICEABLE = 28; // out of 255
const STILL = 0.002; // share of points allowed to change between pictures while nothing moves
const SAME = 0.0015; // share allowed to differ from an earlier picture that looks the same
const BLOCKED = 0.3; // more change than this is a person in the way
const PATIENCE = 3; // still pictures needed before looking

export function createWatcher(view, empty, { pointLengths = [] } = {}) {
  let settled = empty, last = empty, stillFor = 0, dartsIn = 0;

  function differing(a, b) {
    const { left, right, top, bottom } = view.box;
    let changed = 0, total = 0;
    for (let y = top; y < bottom; y += GRID) for (let x = left; x < right; x += GRID, total++) {
      const i = (y * view.width + x) * 4;
      if (Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]) > NOTICEABLE * 3) changed++;
    }
    return changed / total;
  }

  // Returns { type: 'dart', dart }, { type: 'unsure' }, { type: 'pulled' }, or null when nothing happened.
  return function see(picture) {
    stillFor = differing(last, picture) < STILL ? stillFor + 1 : 0;
    last = picture;
    if (stillFor < PATIENCE) return null;

    const change = differing(settled, picture);
    if (change < SAME) {
      settled = picture; // keeps up with slow changes in light
      return null;
    }
    if (change > BLOCKED) return null;

    const before = settled;
    settled = picture;
    const left = differing(empty, picture);
    if (dartsIn && left < differing(empty, before)) {
      if (left > SAME * 2) return null;
      dartsIn = 0;
      empty = picture;
      return { type: 'pulled' };
    }
    dartsIn++;
    const dart = detectDart(before, picture, view, usualPointLength(pointLengths));
    if (!dart) return { type: 'unsure' };
    pointLengths.push(dart.tracedLength);
    return { type: 'dart', dart };
  };
}
