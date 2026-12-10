import { setUpFinishedView, pictureAt } from "./finished-view.js";

const HIGHLIGHT = [255, 210, 63];
const DIM = 0.3;
const TINT = 0.35;
const MAX_NUMBER = 23;

const numberGrid = document.querySelector(".numbers");
const status = document.querySelector(".status");
const canvas = document.querySelector(".frame .photo");
const ctx = canvas.getContext("2d");
const finished = document.querySelector(".frame .finished");
const finishedCtx = finished.getContext("2d");

let selectedNumber = null;

async function readPixels(url) {
  const blob = await (await fetch(url)).blob();
  const bitmap = await createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const scratch = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
  scratch.drawImage(bitmap, 0, 0);
  return scratch.getImageData(0, 0, bitmap.width, bitmap.height);
}

function countRegions(labels, width, number) {
  const seen = new Uint8Array(labels.length);
  const stack = [];
  let regions = 0;
  for (let start = 0; start < labels.length; start++) {
    if (labels[start] !== number || seen[start]) continue;
    regions++;
    seen[start] = 1;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop();
      const x = i % width;
      for (const j of [i - width, i + width, x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1]) {
        if (j >= 0 && j < labels.length && !seen[j] && labels[j] === number) {
          seen[j] = 1;
          stack.push(j);
        }
      }
    }
  }
  return regions;
}

function isEdge(labels, width, i, number) {
  const x = i % width;
  return (
    (x > 0 && labels[i - 1] !== number) ||
    (x < width - 1 && labels[i + 1] !== number) ||
    labels[i - width] !== number ||
    labels[i + width] !== number
  );
}

function render({ width, height, labels }, image, target) {
  if (selectedNumber === null) {
    target.putImageData(image, 0, 0);
    return;
  }
  const out = new ImageData(width, height);
  const src = image.data;
  const dst = out.data;
  for (let i = 0; i < labels.length; i++) {
    const p = i * 4;
    if (labels[i] !== selectedNumber) {
      dst[p] = src[p] * DIM;
      dst[p + 1] = src[p + 1] * DIM;
      dst[p + 2] = src[p + 2] * DIM;
    } else if (isEdge(labels, width, i, selectedNumber)) {
      dst[p] = HIGHLIGHT[0];
      dst[p + 1] = HIGHLIGHT[1];
      dst[p + 2] = HIGHLIGHT[2];
    } else {
      for (let c = 0; c < 3; c++) dst[p + c] = src[p + c] * (1 - TINT) + HIGHLIGHT[c] * TINT;
    }
    dst[p + 3] = 255;
  }
  target.putImageData(out, 0, 0);
}

function describe(painting) {
  if (selectedNumber === null) return "Pick a number to highlight every spot that uses it.";
  const counts = painting.regionCounts;
  if (!counts.has(selectedNumber)) counts.set(selectedNumber, countRegions(painting.labels, painting.width, selectedNumber));
  const regions = counts.get(selectedNumber);
  return `${regions} ${regions === 1 ? "area" : "areas"} marked ${selectedNumber}.`;
}

function update(painting) {
  for (const button of numberGrid.children) {
    const number = Number(button.dataset.number);
    button.setAttribute("aria-checked", String(number === selectedNumber));
    button.tabIndex = number === (selectedNumber ?? 1) ? 0 : -1;
  }
  render(painting, painting.image, ctx);
  render(painting, painting.finishedImage, finishedCtx);
  status.textContent = describe(painting);
  refreshZoom();
}

const frame = document.querySelector(".frame");
const lens = document.querySelector(".lens");
const zoomView = document.querySelector(".zoom");
const zoomCtx = zoomView.getContext("2d");
const ZOOM_PIXELS_PER_CANVAS_PIXEL = 1.4;
const ZOOM_MIN_MAGNIFICATION = 3;
const ZOOM_GAP = 16;
let zoomOn = false;
let pointer = null;

function zoomPlacement(rect) {
  const beside = Math.min(480, innerWidth - rect.right - 2 * ZOOM_GAP);
  const over = Math.round(Math.min(rect.width, rect.height) * 0.45);
  const pointerX = rect.left + pointer.x * rect.width;
  const pointerY = rect.top + pointer.y * rect.height;
  const size = Math.max(beside, over);
  // Beside the picture when there is room, otherwise over the half the pointer is not on.
  const left = beside >= over ? rect.right + ZOOM_GAP : pointer.x < 0.5 ? rect.right - size - 8 : rect.left + 8;
  const top = Math.max(8, Math.min(pointerY - size / 2, rect.bottom - size, innerHeight - size - 8));
  return { size, left, top, pointerX, pointerY };
}

function refreshZoom() {
  frame.classList.toggle("zooming", zoomOn);
  const visible = zoomOn && pointer !== null;
  lens.hidden = zoomView.hidden = !visible;
  if (!visible) return;
  const rect = canvas.getBoundingClientRect();
  const { size, left, top, pointerX, pointerY } = zoomPlacement(rect);
  const canvasPerScreen = canvas.width / rect.width;
  const magnification = Math.max(ZOOM_MIN_MAGNIFICATION, canvasPerScreen * ZOOM_PIXELS_PER_CANVAS_PIXEL);
  const lensSize = Math.min(size / magnification, rect.width, rect.height);
  const lensLeft = Math.max(0, Math.min(pointerX - rect.left - lensSize / 2, rect.width - lensSize));
  const lensTop = Math.max(0, Math.min(pointerY - rect.top - lensSize / 2, rect.height - lensSize));
  Object.assign(lens.style, { left: `${lensLeft}px`, top: `${lensTop}px`, width: `${lensSize}px`, height: `${lensSize}px` });
  Object.assign(zoomView.style, { left: `${left}px`, top: `${top}px`, width: `${size}px`, height: `${size}px` });
  const pixels = Math.round(size * devicePixelRatio);
  if (zoomView.width !== pixels) zoomView.width = zoomView.height = pixels;
  zoomCtx.imageSmoothingQuality = "high";
  const source = lensSize * canvasPerScreen;
  zoomCtx.drawImage(pictureAt(pointer), lensLeft * canvasPerScreen, lensTop * canvasPerScreen, source, source, 0, 0, pixels, pixels);
}

function trackPointer(event) {
  const rect = canvas.getBoundingClientRect();
  pointer = { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height };
}

canvas.addEventListener("click", (event) => {
  zoomOn = !zoomOn;
  trackPointer(event);
  refreshZoom();
});
canvas.addEventListener("pointermove", (event) => {
  if (!zoomOn) return;
  trackPointer(event);
  refreshZoom();
});
canvas.addEventListener("pointerleave", (event) => {
  if (event.pointerType !== "mouse") return;
  pointer = null;
  refreshZoom();
});
addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !zoomOn) return;
  zoomOn = false;
  refreshZoom();
});
addEventListener("resize", refreshZoom);
addEventListener("scroll", refreshZoom, { passive: true });

async function readStretched(url, width, height) {
  const bitmap = await createImageBitmap(await (await fetch(url)).blob());
  const scratch = new OffscreenCanvas(width, height).getContext("2d");
  scratch.imageSmoothingQuality = "high";
  scratch.drawImage(bitmap, 0, 0, width, height);
  return scratch.getImageData(0, 0, width, height);
}

status.textContent = "Loading canvas…";
const meta = await (await fetch("canvas.json")).json();
// The kit printed the finished picture stretched to the 4:5 canvas, so stretching it the same way lines it up.
const [image, labelImage, finishedImage] = await Promise.all([
  readPixels("canvas.jpg"),
  readPixels("canvas-labels.png"),
  readStretched("original.webp", meta.width, meta.height),
]);
const labels = new Uint8Array(meta.width * meta.height);
for (let i = 0; i < labels.length; i++) labels[i] = labelImage.data[i * 4];
const painting = { width: meta.width, height: meta.height, image, finishedImage, labels, regionCounts: new Map() };
canvas.width = finished.width = meta.width;
canvas.height = finished.height = meta.height;

for (let number = 1; number <= MAX_NUMBER; number++) {
  const button = document.createElement("button");
  button.type = "button";
  button.role = "radio";
  button.dataset.number = number;
  button.textContent = number;
  button.disabled = !meta.numbers.includes(number);
  button.addEventListener("click", () => {
    selectedNumber = selectedNumber === number ? null : number;
    update(painting);
  });
  numberGrid.append(button);
}

numberGrid.addEventListener("keydown", (event) => {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
  if (!step) return;
  event.preventDefault();
  const enabled = [...numberGrid.children].filter((b) => !b.disabled);
  const index = enabled.indexOf(document.activeElement);
  const next = enabled[(index + step + enabled.length) % enabled.length];
  next.focus();
  next.click();
});

update(painting);
setUpFinishedView({ frame, finished, onChange: refreshZoom });
