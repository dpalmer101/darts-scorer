// Board geometry in millimetres from the bullseye: x to the right, y down.

export const NUMBERS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];

export const RADIUS = {
  bull: 6.35,
  outerBull: 15.9,
  trebleInner: 99,
  trebleOuter: 107,
  doubleInner: 162,
  doubleOuter: 170,
  edge: 225.5
};

const SECTOR = 360 / NUMBERS.length;

export function polar(radius, degrees) {
  const angle = (degrees * Math.PI) / 180;
  return { x: radius * Math.sin(angle), y: -radius * Math.cos(angle) };
}

function ringAt(radius) {
  if (radius > RADIUS.doubleInner) return 2;
  if (radius > RADIUS.trebleInner && radius <= RADIUS.trebleOuter) return 3;
  return 1;
}

export function hitAt(x, y) {
  const radius = Math.hypot(x, y);
  if (radius <= RADIUS.bull) return { number: 25, ring: 2, score: 50, label: 'Bull' };
  if (radius <= RADIUS.outerBull) return { number: 25, ring: 1, score: 25, label: '25' };
  if (radius > RADIUS.doubleOuter) return { number: 0, ring: 0, score: 0, label: 'Miss' };
  const degrees = (Math.atan2(x, -y) * 180) / Math.PI + 360;
  const number = NUMBERS[Math.round(degrees / SECTOR) % NUMBERS.length];
  const ring = ringAt(radius);
  return { number, ring, score: number * ring, label: ['', '', 'D', 'T'][ring] + number };
}
