// Throws simulated visits of three darts and reports how often each is scored correctly.
import { hitAt, polar } from '../src/board.js';
import { LOOKS, cameraMap, createScene, randomFrom } from '../src/sim/scene.js';
import { createView, detectDart, usualPointLength } from '../src/vision/detect.js';
import { boardToPicture, findBoard } from '../src/vision/lineup.js';

export function measure({ visits = 40, seed = 7, width = 1080, height = 1440, spread = 22, verbose = false, onDart, ...camera } = {}) {
  const random = randomFrom(seed);
  const between = (low, high) => low + random() * (high - low);
  const result = { thrown: 0, right: 0, wrong: 0, missed: 0, noBoard: 0, errors: [] };
  const lengths = [[], [], []];
  for (let visit = 0; visit < visits; visit++) {
    const map = cameraMap({ side: random() < 0.5 ? 'left' : 'right', distance: between(400, 480), angle: between(41, 50), drop: between(-40, 40), roll: between(-3, 3), width, height, ...camera });
    const light = { x: between(-1.1, 1.1), y: between(0, 0.7), shade: between(0.3, 0.7) };
    const scene = createScene({ map, width, height, light, seed: seed + visit });
    let before = scene.frame();
    const board = findBoard(before);
    if (!board) { result.noBoard++; if (verbose) console.log('no board', visit); continue; }
    const view = createView(boardToPicture(board.dots), width, height);
    const aim = [polar(103, 0), polar(103, 198), polar(103, 180), { x: 0, y: 0 }, polar(166, 90), polar(110, random() * 360)][Math.floor(random() * 6)];
    const look = Object.values(LOOKS)[visit % 3];
    const darts = [];
    for (let n = 0; n < 3; n++) {
      const around = polar(spread * Math.sqrt(-2 * Math.log(1 - random())), random() * 360);
      const dart = { x: aim.x + around.x, y: aim.y + around.y, leanX: between(-0.12, 0.12), leanY: between(-0.25, 0.1), look };
      darts.push(dart);
      const now = scene.frame(darts, { gain: between(0.96, 1.04) });
      const read = detectDart(before, now, view, usualPointLength(lengths[visit % 3]));
      if (read) lengths[visit % 3].push(read.tracedLength);
      const earlier = before;
      before = now;
      result.thrown++;
      const truth = hitAt(dart.x, dart.y);
      const error = read ? Math.hypot(read.x - dart.x, read.y - dart.y) : null;
      if (!read) result.missed++;
      else { result.errors.push(error); read.hit.label === truth.label ? result.right++ : result.wrong++; }
      onDart?.({ visit, n, dart, truth, read, error, before: earlier, now, view });
      if (verbose && (!read || error > 4)) console.log(`visit ${visit}.${n} look ${visit % 3}: ${truth.label} read as ${read?.hit.label ?? 'nothing'}, off by ${error?.toFixed(1)} mm`);
    }
  }
  result.errors.sort((a, b) => a - b);
  result.pointLengths = lengths.map(usualPointLength);
  return result;
}

if (import.meta.main) {
  const started = Date.now();
  const r = measure({ visits: Number(process.argv[2] ?? 40), seed: Number(process.argv[3] ?? 7), verbose: process.argv.includes('--verbose') });
  const at = (share) => r.errors[Math.floor((r.errors.length - 1) * share)]?.toFixed(1);
  const percent = (n) => `${((100 * n) / r.thrown).toFixed(1)}%`;
  console.log(`${r.thrown} darts: ${percent(r.right)} right, ${percent(r.wrong)} wrong, ${percent(r.missed)} missed, ${r.noBoard} boards not found`);
  console.log(`Tip error: half within ${at(0.5)} mm, 95% within ${at(0.95)} mm. Point lengths: ${r.pointLengths.map((n) => n?.toFixed(0)).join(', ')} (${((Date.now() - started) / 1000).toFixed(0)}s)`);
}
