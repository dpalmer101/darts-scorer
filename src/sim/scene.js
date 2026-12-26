// Draws a make-believe camera picture of a board, so detection can be tested without one.
import { RADIUS, hitAt } from '../board.js';
import { apply, invert, pose } from '../vision/homography.js';

export function randomFrom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => v.map((n) => n / Math.hypot(...v));

// side is 'left' or 'right' as you face the board; lengths are millimetres.
export function cameraMap({ side = 'left', distance = 450, angle = 45, drop = 0, roll = 0, width = 1080, height = 1440, zoom = 0.73 }) {
  const turn = ((side === 'left' ? -angle : angle) * Math.PI) / 180;
  const from = [distance * Math.sin(turn), drop, -distance * Math.cos(turn)];
  const ahead = unit(from.map((n) => -n));
  const lean = (roll * Math.PI) / 180;
  const across = unit(cross([Math.sin(lean), Math.cos(lean), 0], ahead));
  const down = cross(ahead, across);
  const shift = [across, down, ahead].map((axis) => -(axis[0] * from[0] + axis[1] * from[1] + axis[2] * from[2]));
  const focal = zoom * height;
  const column = (x, y, z) => [focal * x + (width / 2) * z, focal * y + (height / 2) * z, z];
  const [a, b, c] = [column(across[0], down[0], ahead[0]), column(across[1], down[1], ahead[1]), column(...shift)];
  return [a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]];
}

const CREAM = [218, 180, 128], BLACK = [34, 32, 30], RED = [212, 24, 28], GREEN = [0, 150, 86], WIRE = [205, 200, 192];
const RINGS = [RADIUS.bull, RADIUS.outerBull, RADIUS.trebleInner, RADIUS.trebleOuter, RADIUS.doubleInner, RADIUS.doubleOuter];

function boardColour(x, y) {
  const radius = Math.hypot(x, y);
  if (radius > RADIUS.edge) return Math.abs(x) > 300 ? [205, 165, 115] : [28 + ((x * 7) & 15), 27 + ((x * 7) & 15), 28 + ((x * 7) & 15)];
  if (Math.abs(radius - 215) < 1.6) return [225, 220, 215];
  if (radius < 171 && RINGS.some((ring) => Math.abs(radius - ring) < 0.7)) return WIRE;
  const degrees = (Math.atan2(x, -y) * 180) / Math.PI + 360;
  const offWire = Math.abs(((degrees + 9) % 18) - 9 - 9 * Math.sign(((degrees + 9) % 18) - 9));
  if (radius > RADIUS.outerBull && radius < 178 && (offWire * Math.PI * radius) / 180 < 0.6) return WIRE;
  if (radius > 180 && radius < 205 && y < 0 && Math.floor(degrees / 2.5) % 2) return [205, 205, 50];
  const { number, ring } = hitAt(x, y);
  if (number === 0) return BLACK;
  if (number === 25) return ring === 2 ? RED : GREEN;
  const light = Math.round(degrees / 18) % 2 === 1;
  if (ring === 1) return light ? CREAM : BLACK;
  return light ? GREEN : RED;
}

function drawBoard(map, width, height) {
  const back = invert(map);
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      const sum = [0, 0, 0];
      for (const [dx, dy] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) {
        const p = apply(back, x + dx, y + dy);
        boardColour(p.x, p.y).forEach((v, c) => { sum[c] += v; });
      }
      sum.forEach((v, c) => { data[i + c] = v / 4; });
      data[i + 3] = 255;
    }
  }
  return data;
}

const DART_LENGTH = 160;

function dartWidth(out) {
  if (out < 28) return 1.1;
  if (out < 80) return 3.4;
  if (out < 122) return 2.6;
  return out < 128 || out > 154 ? 10 : 17;
}

function dartColour(out, across, look) {
  if (out < 28) return look.point;
  const shine = 1 - 0.5 * across * across;
  if (out < 80) return look.barrel.map((v) => v * shine * (Math.floor(out / 2) % 5 ? 1 : 0.7));
  return out < 122 ? look.shaft : look.flight;
}

export const LOOKS = {
  black: { point: [70, 58, 50], barrel: [205, 178, 125], shaft: [16, 15, 16], flight: [20, 19, 21] },
  silver: { point: [120, 116, 112], barrel: [185, 185, 188], shaft: [30, 60, 140], flight: [40, 80, 190] },
  dark: { point: [45, 42, 40], barrel: [85, 82, 80], shaft: [14, 14, 15], flight: [150, 20, 25] }
};

export function createScene({ width = 1080, height = 1440, light = { x: -0.9, y: 0.25, shade: 0.38 }, noise = 3, seed = 1, map: given, ...camera } = {}) {
  const map = given ?? cameraMap({ width, height, ...camera });
  const back = invert(map);
  const view = pose(map, width, height);
  const board = drawBoard(map, width, height);
  const random = randomFrom(seed);

  const each = (p, radius, visit) => {
    for (let y = Math.max(0, Math.floor(p.y - radius)); y <= Math.min(height - 1, p.y + radius + 1); y++) {
      for (let x = Math.max(0, Math.floor(p.x - radius)); x <= Math.min(width - 1, p.x + radius + 1); x++) visit(x, y, y * width + x);
    }
  };

  // A dart is { x, y, leanX, leanY, look }: where its tip is, and how far it leans per mm out.
  function shadow({ x, y, leanX, leanY }, shaded) {
    for (let out = 0; out < DART_LENGTH; out += 0.7) {
      const sx = x + (leanX + light.x) * out, sy = y + (leanY + light.y) * out, wide = dartWidth(out);
      const p = apply(map, sx, sy);
      const reach = wide * view.project(sx, sy, 0).scale * 1.2 + 1;
      each(p, reach, (px, py, i) => {
        if (shaded[i]) return;
        const q = apply(back, px, py);
        if (Math.hypot(q.x - sx, q.y - sy) < wide) shaded[i] = 1;
      });
    }
  }

  function draw({ x, y, leanX, leanY, look = LOOKS.black }, data) {
    // Tip first: the flight is nearest the camera, so it covers the rest.
    for (let out = 0; out < DART_LENGTH; out += 0.3) {
      const p = view.project(x + leanX * out, y + leanY * out, out);
      const radius = dartWidth(out) * p.scale;
      each(p, radius, (px, py, i) => {
        const away = Math.hypot(px - p.x, py - p.y);
        const cover = Math.min(1, Math.max(0, radius - away + 0.5));
        if (!cover) return;
        dartColour(out, away / radius, look).forEach((v, c) => { data[i * 4 + c] += (v - data[i * 4 + c]) * cover; });
      });
    }
  }

  return {
    width, height, map,
    frame(darts = [], { gain = 1 } = {}) {
      const data = new Uint8ClampedArray(board);
      const shaded = new Uint8Array(width * height);
      darts.forEach((dart) => shadow(dart, shaded));
      for (let i = 0; i < shaded.length; i++) if (shaded[i]) for (let c = 0; c < 3; c++) data[i * 4 + c] *= light.shade;
      const nearness = (dart) => Math.hypot(dart.x - view.camera.x, dart.y - view.camera.y);
      [...darts].sort((a, b) => nearness(b) - nearness(a)).forEach((dart) => draw(dart, data));
      for (let i = 0; i < data.length; i += 4) {
        const grain = (random() + random() + random() - 1.5) * 2 * noise;
        for (let c = 0; c < 3; c++) data[i + c] = data[i + c] * gain + grain;
      }
      return { width, height, data };
    }
  };
}
