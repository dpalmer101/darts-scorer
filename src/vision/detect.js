// Finds a new dart by comparing the picture with one taken before it landed.
import { RADIUS, hitAt, polar } from '../board.js';
import { apply, invert, pose } from './homography.js';

const CHANGE = 20; // out of 255; smaller changes are camera noise
const STREAK = 7; // how far a dart's point must stand out from the board beside it
const BARREL_HALF = 1.9; // mm from the dart's line to the side of the barrel, at least
const SLACK = 1; // mm a traced point may differ from the usual length
const USUAL_POINT = 25; // mm, until some darts have been seen
const TRACE_LIMIT = 40; // mm
const SHORTEST = 32; // mm of dart that must be visible
const REACH = 170; // mm a dart sticks out from the board
const MAX_LEAN = 40; // degrees between a dart and straight out, as seen in the picture

export function createView(map, width, height) {
  const { project, camera } = pose(map, width, height);
  const outline = Array.from({ length: 36 }, (_, i) => polar(RADIUS.edge, i * 10))
    .flatMap(({ x, y }) => [project(x, y, 0), project(x, y, REACH)]);
  const clamp = (value, max) => Math.min(max, Math.max(0, Math.round(value)));
  return {
    width, height, project, camera,
    toBoard: invert(map),
    box: {
      left: clamp(Math.min(...outline.map((p) => p.x)), width), right: clamp(Math.max(...outline.map((p) => p.x)), width),
      top: clamp(Math.min(...outline.map((p) => p.y)), height), bottom: clamp(Math.max(...outline.map((p) => p.y)), height)
    }
  };
}

function overallGain(before, now, { left, right, top, bottom }) {
  const ratios = [];
  for (let y = top; y < bottom; y += 9) for (let x = left; x < right; x += 9) {
    const i = (y * now.width + x) * 4 + 1;
    if (before.data[i] > 60 && before.data[i] < 240) ratios.push(now.data[i] / before.data[i]);
  }
  ratios.sort((a, b) => a - b);
  return ratios[ratios.length >> 1] || 1;
}

// A shadow darkens every colour by the same proportion; a dart does not.
function isShadow(before, now) {
  let low = Infinity, high = 0;
  for (let c = 0; c < 3; c++) {
    if (now[c] > before[c] + 6) return false;
    if (before[c] < 45) continue;
    const ratio = now[c] / before[c];
    low = Math.min(low, ratio);
    high = Math.max(high, ratio);
  }
  return high === 0 || (low > 0.18 && high - low < 0.16);
}

// Marks what changed. Brass over a cream bed looks just like shadow, so shadow-like changes are
// kept but marked as not solid. The size of the change is used for tracing thin points.
function changes(before, now, view) {
  const { left, right, top, bottom } = view.box;
  const { width } = now;
  const gain = overallGain(before, now, view.box);
  const difference = new Float32Array(width * now.height);
  const points = [];
  const was = [0, 0, 0], is = [0, 0, 0];
  for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
    const i = y * width + x;
    let change = 0, sum = 0;
    for (let c = 0; c < 3; c++) {
      was[c] = before.data[i * 4 + c];
      is[c] = now.data[i * 4 + c] / gain;
      change = Math.max(change, Math.abs(is[c] - was[c]));
      sum += is[c] - was[c];
    }
    difference[i] = sum / 3;
    if (change > CHANGE) points.push({ x, y, solid: !isShadow(was, is) });
  }
  return { difference, points };
}

// Which way, and how fast, "straight out of the board" runs in the picture near a point.
function outward(view, at) {
  const { x, y } = apply(view.toBoard, at.x, at.y);
  const foot = view.project(x, y, 0), end = view.project(x, y, 40);
  const length = Math.hypot(end.x - foot.x, end.y - foot.y);
  return { x: (end.x - foot.x) / length, y: (end.y - foot.y) / length, perMm: length / 40, scale: foot.scale };
}

const along = (line, p) => (p.x - line.x) * line.dx + (p.y - line.y) * line.dy;
const beside = (line, p) => (p.x - line.x) * -line.dy + (p.y - line.y) * line.dx;

// Finds the line with the longest run of solid change along it. Only a dart's own axis passes
// through its barrel, shaft and flight, even when parts of it are lost against black.
function longestLine(points, view) {
  const middle = points[points.length >> 1];
  const out = outward(view, middle);
  const heading = Math.atan2(out.y, out.x);
  const cell = 3 * out.scale, step = 4 * out.perMm, span = Math.round((REACH * 1.25) / 4);
  let best = { covered: 0 };
  for (let lean = -MAX_LEAN; lean <= MAX_LEAN; lean += 2) {
    const angle = heading + (lean * Math.PI) / 180;
    const line = { x: middle.x, y: middle.y, dx: Math.cos(angle), dy: Math.sin(angle) };
    const rows = new Map();
    for (const p of points) {
      const row = Math.round(beside(line, p) / cell), column = Math.floor(along(line, p) / step);
      if (!rows.has(row)) rows.set(row, new Map());
      rows.get(row).set(column, (rows.get(row).get(column) ?? 0) + 1);
    }
    for (const [row, counts] of rows) {
      const filled = [...counts].filter(([, n]) => n >= cell * step * 0.3).map(([column]) => column).sort((a, b) => a - b);
      for (let i = 0, j = 0; i < filled.length; i++) {
        while (j < filled.length && filled[j] - filled[i] < span) j++;
        if (j - i <= best.covered) continue;
        const shift = row * cell;
        best = { covered: j - i, start: filled[i] * step, line: { ...line, x: middle.x - line.dy * shift, y: middle.y + line.dx * shift } };
      }
    }
  }
  if (best.covered * 4 < SHORTEST) return null;
  const { line, start } = best;
  return { ...best, out: outward(view, { x: line.x + line.dx * start, y: line.y + line.dy * start }) };
}

// Settles the line on the barrel, which is straight and is the part nearest the tip.
function settle({ line, start, out }, points) {
  let settled = line, first = start;
  for (let pass = 0; pass < 4; pass++) {
    const barrel = points.filter((p) => {
      const t = along(settled, p) - first;
      return t > -30 * out.perMm && t < 55 * out.perMm && Math.abs(beside(settled, p)) < 5 * out.scale;
    });
    if (barrel.length < 20) break;
    const x = barrel.reduce((sum, p) => sum + p.x, 0) / barrel.length, y = barrel.reduce((sum, p) => sum + p.y, 0) / barrel.length;
    let xx = 0, yy = 0, xy = 0;
    for (const p of barrel) { xx += (p.x - x) ** 2; yy += (p.y - y) ** 2; xy += (p.x - x) * (p.y - y); }
    const angle = Math.atan2(2 * xy, xx - yy) / 2;
    const way = Math.sign(Math.cos(angle) * settled.dx + Math.sin(angle) * settled.dy);
    settled = { x, y, dx: Math.cos(angle) * way, dy: Math.sin(angle) * way };
    const reach = barrel.map((p) => along(settled, p)).sort((a, b) => a - b);
    first = reach[Math.floor(reach.length * 0.02)];
  }
  return { line: settled, start: first };
}

// Where the barrel starts: from the first solid stretch wider than a point, back towards the tip
// for as long as it stays wide. The narrow point then separates the barrel from its own shadow.
function barrelStart({ line, start }, out, points) {
  const slices = (chosen) => {
    const sides = new Map();
    for (const p of chosen) {
      const side = beside(line, p);
      if (Math.abs(side) > 6 * out.scale) continue;
      const slice = Math.floor((along(line, p) - start) / (2 * out.perMm));
      const seen = sides.get(slice) ?? { low: Infinity, high: -Infinity };
      sides.set(slice, { low: Math.min(seen.low, side), high: Math.max(seen.high, side) });
    }
    // Both sides, because a point beside its own shadow is wide on one side only.
    return (slice) => sides.has(slice) && Math.min(sides.get(slice).high, -sides.get(slice).low) > BARREL_HALF * out.scale;
  };
  const solid = slices(points.filter((p) => p.solid)), any = slices(points);
  let slice = -3;
  while (slice < 28 && !(solid(slice) && solid(slice + 1))) slice++;
  if (slice === 28) return start;
  for (let walked = 0; walked < 14 && (any(slice - 1) || any(slice - 2)); walked++) slice--;
  return start + slice * 2 * out.perMm;
}

// The point is too thin and dark to tell from shadow by colour, but it is a narrow streak that
// carries on along the barrel's line, while its shadow usually heads off another way.
function traceTip(line, start, out, difference, view) {
  const half = Math.max(1, 0.8 * out.scale);
  const at = (t, side) => {
    const x = Math.round(line.x + line.dx * t - line.dy * side), y = Math.round(line.y + line.dy * t + line.dx * side);
    return x >= 0 && y >= 0 && x < view.width && y < view.height ? difference[y * view.width + x] : 0;
  };
  const average = (t, side) => {
    let sum = 0;
    for (let k = -2; k <= 2; k++) sum += at(t + k * 0.8, side) + at(t + k * 0.8, side + 0.7);
    return sum / 10;
  };
  let tip = start;
  for (let t = start + 2 * out.perMm; t > start - TRACE_LIMIT * out.perMm && tip - t < 3.5 * out.perMm; t -= 0.5) {
    const stands = [-1, -0.5, 0, 0.5, 1].some((side) => {
      const middle = average(t, side), one = middle - average(t, side - half * 2.5), other = middle - average(t, side + half * 2.5);
      return one * other > 0 && Math.min(Math.abs(one), Math.abs(other)) > STREAK;
    });
    if (stands) tip = Math.min(tip, t);
  }
  return tip;
}

// The usual distance from barrel to tip, in mm, from earlier traces. Traces that run on into a
// shadow vary widely while good ones agree, so take the middle of the tightest cluster.
export function usualPointLength(traces) {
  const plausible = traces.filter((mm) => mm > 12 && mm < 35).sort((a, b) => a - b);
  if (plausible.length < 3) return USUAL_POINT;
  let best = [];
  for (let i = 0, j = 0; i < plausible.length; i++) {
    while (j < plausible.length && plausible[j] - plausible[i] < 3) j++;
    if (j - i > best.length) best = plausible.slice(i, j);
  }
  return best[best.length >> 1];
}

// The barrel is easy to place and the point is not, so a traced tip is held close to pointLength.
export function detectDart(before, now, view, pointLength = USUAL_POINT) {
  const { difference, points } = changes(before, now, view);
  const solid = points.filter((p) => p.solid);
  const found = solid.length > 60 && longestLine(solid, view);
  if (!found) return null;
  const { line, start } = settle(found, solid);
  const out = outward(view, { x: line.x + line.dx * start, y: line.y + line.dy * start });
  const barrel = barrelStart({ line, start }, out, points);
  const traced = (barrel - traceTip(line, barrel, out, difference, view)) / out.perMm;
  const length = Math.min(pointLength + SLACK, Math.max(pointLength - SLACK, traced));
  const t = barrel - length * out.perMm;
  const picture = { x: line.x + line.dx * t, y: line.y + line.dy * t };
  const at = apply(view.toBoard, picture.x, picture.y);
  if (Math.hypot(at.x, at.y) > RADIUS.edge) return null;
  return { ...at, picture, tracedLength: traced, hit: hitAt(at.x, at.y) };
}
