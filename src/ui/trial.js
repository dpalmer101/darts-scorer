import { NUMBERS, RADIUS, hitAt, polar } from '../board.js';
import { createView } from '../vision/detect.js';
import { apply } from '../vision/homography.js';
import { boardToPicture, findBoard } from '../vision/lineup.js';
import { createWatcher } from '../vision/watcher.js';
import { cameraSource, fileSource, simulatedSource } from './sources.js';

const PAUSE = 120; // ms between pictures
const VISIT = 3;

const $ = (id) => document.getElementById(id);
const screen = $('screen').getContext('2d');
const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent');

let source, dots, see, darts = [], thrown = [], timer, dragging = -1;
const pointLengths = [];

const say = (text) => { $('status').textContent = text; };

function drawPath(points) {
  screen.beginPath();
  points.forEach(({ x, y }) => screen.lineTo(x, y));
  screen.stroke();
}

function drawLines() {
  const map = boardToPicture(dots);
  const spot = ({ x, y }) => apply(map, x, y);
  screen.strokeStyle = accent;
  screen.lineWidth = 2;
  const rings = [RADIUS.bull, RADIUS.outerBull, RADIUS.trebleInner, RADIUS.trebleOuter, RADIUS.doubleInner, RADIUS.doubleOuter];
  rings.forEach((radius) => drawPath(Array.from({ length: 73 }, (_, i) => spot(polar(radius, i * 5)))));
  NUMBERS.forEach((_, i) => drawPath([RADIUS.outerBull, RADIUS.doubleOuter].map((radius) => spot(polar(radius, i * 18 + 9)))));
  screen.fillStyle = accent;
  dots.forEach(({ x, y }) => { screen.beginPath(); screen.arc(x, y, source.width / 45, 0, 7); screen.fill(); });
}

function drawDarts() {
  const size = source.width / 28;
  screen.font = `800 ${size}px system-ui`;
  screen.lineWidth = 4;
  for (const { picture: { x, y }, hit } of darts) {
    screen.strokeStyle = '#fff';
    screen.beginPath();
    screen.arc(x, y, size / 2.5, 0, 7);
    screen.stroke();
    screen.strokeStyle = '#000';
    screen.fillStyle = '#fff';
    screen.strokeText(hit.label, x - size, y - size);
    screen.fillText(hit.label, x - size, y - size);
  }
}

function showDarts() {
  $('darts').replaceChildren(...Array.from({ length: VISIT }, (_, i) => {
    const slot = document.createElement('li');
    const dart = darts[i];
    slot.textContent = dart ? dart.hit.label : '·';
    if (thrown[i]) {
      const really = document.createElement('small');
      really.textContent = `Really ${hitAt(thrown[i].x, thrown[i].y).label}`;
      slot.append(really);
    }
    return slot;
  }));
}

function startWatching(picture) {
  see = createWatcher(createView(boardToPicture(dots), source.width, source.height), picture, { pointLengths });
}

function lineUp() {
  const found = findBoard(source.read());
  const { width: w, height: h } = source;
  dots = found?.dots ?? [{ x: w / 2, y: h * 0.25 }, { x: w * 0.75, y: h / 2 }, { x: w / 2, y: h * 0.75 }, { x: w * 0.25, y: h / 2 }];
  darts = [];
  showDarts();
  startWatching(source.read());
  say(found ? 'Board found. The yellow lines should sit on the wires.' : 'Board not found. Drag the four dots onto the outer double wire at 20, 6, 3 and 11.');
}

function react(event) {
  if (!event) return;
  if (event.type === 'pulled') {
    darts = [];
    thrown = [];
    say('Darts pulled. Ready for the next throw.');
  } else if (event.type === 'dart') {
    darts.push(event.dart);
    say(`Dart ${darts.length}: ${event.dart.hit.label}`);
  } else {
    say('Something changed, but no dart was recognised.');
  }
  showDarts();
}

function tick() {
  const picture = source.read();
  if (dragging < 0) react(see(picture));
  screen.putImageData(picture, 0, 0);
  if ($('lines').checked) drawLines();
  if ($('found').checked) drawDarts();
  timer = setTimeout(tick, PAUSE);
}

async function use(open, simulated = false) {
  clearTimeout(timer);
  source?.stop();
  source = null;
  say('Starting…');
  try {
    source = await open();
  } catch (error) {
    say(error.name === 'NotAllowedError' ? 'The camera is blocked. Allow it in your browser settings, then try again.' : `That didn’t open: ${error.message}`);
    return;
  }
  $('screen').width = source.width;
  $('screen').height = source.height;
  thrown = [];
  $('view').hidden = false;
  $('simulated').hidden = !simulated;
  lineUp();
  tick();
}

$('camera').onclick = () => use(cameraSource);
$('left').onclick = () => use(async () => simulatedSource('left'), true);
$('right').onclick = () => use(async () => simulatedSource('right'), true);
$('file').onchange = ({ target }) => { if (target.files[0]) use(() => fileSource(target.files[0])); };
$('line-up').onclick = lineUp;
$('throw').onclick = () => { if (thrown.length < VISIT) thrown.push(source.throwDart()); };
$('pull').onclick = () => source.pullDarts();
$('save').onclick = () => {
  const canvas = new OffscreenCanvas(source.width, source.height);
  canvas.getContext('2d').putImageData(source.read(), 0, 0);
  canvas.convertToBlob({ type: 'image/png' }).then((blob) => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `darts-${Date.now()}.png`;
    link.click();
    URL.revokeObjectURL(link.href);
  });
};

const pointerAt = (event) => {
  const box = $('screen').getBoundingClientRect();
  return { x: ((event.clientX - box.left) / box.width) * source.width, y: ((event.clientY - box.top) / box.height) * source.height };
};
$('screen').onpointerdown = (event) => {
  if (!$('lines').checked) return;
  const at = pointerAt(event);
  const gaps = dots.map((dot) => Math.hypot(dot.x - at.x, dot.y - at.y));
  const nearest = gaps.indexOf(Math.min(...gaps));
  if (gaps[nearest] > source.width / 9) return;
  dragging = nearest;
  $('screen').setPointerCapture(event.pointerId);
};
$('screen').onpointermove = (event) => { if (dragging >= 0) dots[dragging] = pointerAt(event); };
$('screen').onpointerup = $('screen').onpointercancel = () => {
  if (dragging < 0) return;
  dragging = -1;
  startWatching(source.read());
};
showDarts();
