import { shownPicture } from "./finished-view.js";

const ZOOM_PIXELS_PER_CANVAS_PIXEL = 1.4;
const ZOOM_MIN_MAGNIFICATION = 3;
const ZOOM_GAP = 16;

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

export function setUpFindMode({ painting, picker, board, isActive }) {
  const status = document.querySelector(".find-status");
  const canvas = board.querySelector(".photo");
  const lens = board.querySelector(".lens");
  const zoomView = document.querySelector(".zoom");
  const zoomCtx = zoomView.getContext("2d");
  let regionCounts = new Map();
  let zoomOn = false;
  let pointer = null;

  function describe() {
    const number = picker.selected;
    if (number === null) {
      status.textContent = "Pick a number to highlight every spot that uses it.";
      return;
    }
    if (!regionCounts.has(number)) regionCounts.set(number, countRegions(painting.labels, painting.width, number));
    const regions = regionCounts.get(number);
    status.textContent = `${regions} ${regions === 1 ? "area" : "areas"} marked ${number}.`;
  }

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
    board.classList.toggle("zooming", zoomOn);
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
    zoomCtx.drawImage(shownPicture(board), lensLeft * canvasPerScreen, lensTop * canvasPerScreen, source, source, 0, 0, pixels, pixels);
  }

  function setZoomOn(on) {
    zoomOn = on;
    refreshZoom();
  }

  function trackPointer(event) {
    const rect = canvas.getBoundingClientRect();
    pointer = { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height };
  }

  canvas.addEventListener("click", (event) => {
    if (!isActive()) return;
    trackPointer(event);
    setZoomOn(!zoomOn);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!isActive() || !zoomOn) return;
    trackPointer(event);
    refreshZoom();
  });
  canvas.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "mouse") return;
    pointer = null;
    refreshZoom();
  });
  addEventListener("keydown", (event) => {
    if (event.key === "Escape" && zoomOn) setZoomOn(false);
  });
  addEventListener("resize", refreshZoom);
  addEventListener("scroll", refreshZoom, { passive: true });

  return {
    describe,
    refreshZoom,
    leave: () => setZoomOn(false),
    labelsChanged: () => (regionCounts = new Map()),
  };
}
