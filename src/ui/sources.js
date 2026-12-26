// Where pictures come from. Each source has an element to show, width, height, read() and stop().
import { polar } from '../board.js';
import { LOOKS, createScene } from '../sim/scene.js';

const LONGEST = 1440;

function fromElement(element, fullWidth, fullHeight, stop) {
  const shrink = Math.min(1, LONGEST / Math.max(fullWidth, fullHeight));
  const width = Math.round(fullWidth * shrink), height = Math.round(fullHeight * shrink);
  const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
  return {
    element, width, height, stop,
    read() {
      context.drawImage(element, 0, 0, width, height);
      return context.getImageData(0, 0, width, height);
    }
  };
}

async function playing(video) {
  video.muted = true;
  video.playsInline = true;
  await video.play();
  if (!video.videoWidth) await new Promise((resolve) => video.addEventListener('loadeddata', resolve, { once: true }));
  return video;
}

export async function cameraSource() {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1440 } }
  });
  const video = document.createElement('video');
  video.srcObject = stream;
  await playing(video);
  return fromElement(video, video.videoWidth, video.videoHeight, () => stream.getTracks().forEach((track) => track.stop()));
}

export async function fileSource(file) {
  if (file.type.startsWith('image/')) {
    const image = new Image();
    image.src = URL.createObjectURL(file);
    await image.decode();
    return fromElement(image, image.naturalWidth, image.naturalHeight, () => URL.revokeObjectURL(image.src));
  }
  const video = document.createElement('video');
  video.src = URL.createObjectURL(file);
  await playing(video);
  return fromElement(video, video.videoWidth, video.videoHeight, () => { video.pause(); URL.revokeObjectURL(video.src); });
}

export function simulatedSource(side) {
  const scene = createScene({ side, seed: Date.now() });
  const darts = [];
  const element = document.createElement('canvas');
  element.width = scene.width;
  element.height = scene.height;
  let picture;
  const redraw = () => {
    const { data } = scene.frame(darts);
    picture = new ImageData(data, scene.width, scene.height);
    element.getContext('2d').putImageData(picture, 0, 0);
  };
  redraw();
  return {
    element, width: scene.width, height: scene.height,
    read: () => picture,
    stop() {},
    throwDart() {
      const spot = polar(Math.sqrt(Math.random()) * 165, Math.random() * 360);
      darts.push({ ...spot, leanX: (Math.random() - 0.5) * 0.2, leanY: Math.random() * -0.25, look: LOOKS.black });
      redraw();
      return spot;
    },
    pullDarts() { darts.length = 0; redraw(); }
  };
}
