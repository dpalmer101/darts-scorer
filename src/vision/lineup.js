import { RADIUS, hitAt, polar } from '../board.js';
import { apply, fromPoints } from './homography.js';

// The four dots on the outer double wire: at 20, 6, 3 and 11.
export const DOTS = [0, 90, 180, 270].map((degrees) => polar(RADIUS.doubleOuter, degrees));

export const boardToPicture = (dots) => fromPoints(DOTS, dots);

const isLight = (number) => [1, 4, 6, 15, 17, 19, 16, 11, 9, 5].includes(number);

function expectedColour(x, y) {
  const { number, ring } = hitAt(x, y);
  if (number === 25) return ring === 2 ? 'red' : 'green';
  if (number === 0) return 'black';
  if (ring === 1) return isLight(number) ? 'cream' : 'black';
  return isLight(number) ? 'green' : 'red';
}

const sample = (radius, degrees) => {
  const { x, y } = polar(radius, degrees);
  return { x, y, colour: expectedColour(x, y) };
};
const every = (count, make) => Array.from({ length: count }, (_, i) => make(i));

// Spread over the whole board: forgiving, for finding it.
const COARSE = [5, 11, 30, 50, 70, 90, 96, 101, 105, 110, 125, 145, 159, 164, 168, 173].flatMap((radius) =>
  every(80, (i) => sample(radius, i * 4.5 + 2.25)));

// Just either side of every wire: strict, for lining it up exactly.
const FINE = [
  ...[RADIUS.outerBull, RADIUS.trebleInner, RADIUS.trebleOuter, RADIUS.doubleInner, RADIUS.doubleOuter].flatMap((wire) =>
    [-3, -1.5, 1.5, 3].flatMap((gap) => every(80, (i) => sample(wire + gap, i * 4.5 + 2.25)))),
  ...[45, 60, 75, 90, 103, 115, 130, 145, 157, 166].flatMap((radius) =>
    [-3, -1.5, 1.5, 3].flatMap((gap) => every(20, (i) => sample(radius, i * 18 + 9 + (gap / radius) * (180 / Math.PI)))))
];

function likeness(colour, r, g, b) {
  const light = (r + g + b) / 3;
  const redness = (r - g) / (light + 40);
  if (colour === 'red') return Math.min(redness, 1);
  if (colour === 'green') return Math.min(-redness * 1.5, 1);
  const plain = 0.6 - Math.abs(redness - 0.15);
  return colour === 'cream' ? plain * Math.min(light / 110, 1) : plain * (1 - Math.min(light / 110, 1));
}

// How well the picture's colours match a board drawn at these dots; 1 would be perfect.
export function fit(image, dots, samples = COARSE) {
  const map = boardToPicture(dots);
  let total = 0;
  for (const { x, y, colour } of samples) {
    const p = apply(map, x, y);
    const px = Math.round(p.x), py = Math.round(p.y);
    if (px < 0 || py < 0 || px >= image.width || py >= image.height) continue;
    const i = (py * image.width + px) * 4;
    total += likeness(colour, image.data[i], image.data[i + 1], image.data[i + 2]);
  }
  return total / samples.length / 0.6;
}

export function refine(image, start, reach = 0.01, samples = FINE) {
  let dots = start.map((d) => ({ ...d }));
  let best = fit(image, dots, samples);
  const tryMove = (moved) => {
    const score = fit(image, moved, samples);
    if (score <= best) return false;
    best = score;
    dots = moved;
    return true;
  };
  const size = Math.hypot(start[0].x - start[2].x, start[0].y - start[2].y);
  for (let step = size * reach; step > 0.2; step /= 1.6) {
    for (let improved = true, rounds = 0; improved && rounds < 12; rounds++) {
      improved = false;
      for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
        for (const chosen of [[0, 1, 2, 3], [0, 2], [1, 3], [0], [1], [2], [3]]) {
          if (tryMove(dots.map((d, i) => (chosen.includes(i) ? { x: d.x + dx, y: d.y + dy } : d)))) improved = true;
        }
      }
    }
  }
  return { dots, score: best };
}

// Green is rare in a room, so the green beds give the rough centre and size.
function roughDots(image) {
  const { width, height, data } = image;
  let points = [];
  const step = Math.max(1, Math.round(width / 300));
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const i = (y * width + x) * 4;
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      if (g > 50 && g > r * 1.5 && g > b * 1.15) points.push({ x, y });
    }
  }
  if (points.length < 40) return null;
  let centre, spread;
  for (let pass = 0; pass < 4; pass++) {
    const mean = (f) => points.reduce((sum, p) => sum + f(p), 0) / points.length;
    centre = { x: mean((p) => p.x), y: mean((p) => p.y) };
    spread = { x: Math.sqrt(mean((p) => (p.x - centre.x) ** 2)), y: Math.sqrt(mean((p) => (p.y - centre.y) ** 2)) };
    points = points.filter((p) => Math.hypot((p.x - centre.x) / spread.x, (p.y - centre.y) / spread.y) < 2.2);
  }
  // Ratio of the double wire's radius to the spread of the green beds.
  const across = spread.x * 1.62, up = spread.y * 1.62;
  return [{ x: centre.x, y: centre.y - up }, { x: centre.x + across, y: centre.y }, { x: centre.x, y: centre.y + up }, { x: centre.x - across, y: centre.y }];
}

export function findBoard(image) {
  const rough = roughDots(image);
  if (!rough) return null;
  const [top, right, bottom, left] = rough;
  const across = right.x - left.x, up = bottom.y - top.y;
  let best = null;
  for (const lean of [-0.35, -0.18, 0, 0.18, 0.35]) for (const tilt of [-0.1, 0, 0.1]) for (const size of [0.92, 1, 1.08]) {
    const grow = (p) => ({ x: top.x + (p.x - top.x) * size, y: left.y + (p.y - left.y) * size });
    const start = [
      { x: top.x + lean * across * 0.5, y: top.y },
      { x: right.x, y: right.y + tilt * up },
      { x: bottom.x + lean * across * 0.5, y: bottom.y },
      { x: left.x, y: left.y - tilt * up }
    ].map(grow);
    const found = refine(image, start, 0.04, COARSE);
    if (!best || found.score > best.score) best = found;
  }
  return best.score > 0.7 ? refine(image, best.dots) : null;
}
