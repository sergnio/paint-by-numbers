const MISSING = [255, 0, 200];
const MISSING_TINT = 0.5;
const BRUSH = [255, 210, 63];
const BRUSH_TINT = 0.45;
const MAX_NUMBER = 23;
const MAX_ZOOM = 8;
const BUTTON_ZOOM = 1.5;
const KEY_ZOOM = 1.25;
const HINTS = {
  fill: "Pick a number, then click an area to give it that number. Click a dot to remove it.",
  paint: "Pick a number, then drag over the picture to paint that number where you drag.",
  erase: "Drag over the picture to clear the number from where you drag.",
  shape: "Click to drop points around an area, then fill it with the picked number or erase inside. Backspace removes the last point, Esc clears them.",
};

const numberGrid = document.querySelector(".numbers");
const showMissing = document.querySelector(".show-missing");
const readout = document.querySelector(".readout");
const status = document.querySelector(".status");
const scroller = document.querySelector(".scroller");
const board = document.querySelector(".board");
const dots = document.querySelector(".dots");
const canvas = document.querySelector(".board canvas");
const preview = document.querySelector(".stroke-preview").getContext("2d");
const hint = document.querySelector(".hint");
const modeButtons = document.querySelectorAll("[data-mode]");
const sizeControl = document.querySelector(".size");
const brushSize = document.querySelector(".brush-size");
const brushRing = document.querySelector(".brush-ring");
const undoButton = document.querySelector(".undo");
const shapeActions = document.querySelector(".shape-actions");
const fillShape = document.querySelector(".fill-shape");
const eraseShape = document.querySelector(".erase-shape");
const clearShape = document.querySelector(".clear-shape");
const shapeOutline = document.querySelector(".shape polygon");
const anchorLayer = document.querySelector(".anchors");
const ctx = canvas.getContext("2d");

let brush = null;
let mode = "fill";
let stroke = null;
let anchors = [];
let zoom = 1;
let pointer = null;
let pinchStart = 1;
let handNumbers = [];
let savedVersion = null;
let saving = Promise.resolve();

async function readPixels(url) {
  const blob = await (await fetch(url, { cache: "no-store" })).blob();
  const bitmap = await createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const scratch = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
  scratch.drawImage(bitmap, 0, 0);
  return scratch.getImageData(0, 0, bitmap.width, bitmap.height);
}

async function readLabels() {
  const pixels = (await readPixels("canvas-labels.png")).data;
  const labels = new Uint8Array(pixels.length / 4);
  for (let i = 0; i < labels.length; i++) labels[i] = pixels[i * 4];
  return labels;
}

function blend(dst, src, p, color, amount) {
  for (let c = 0; c < 3; c++) dst[p + c] = src[p + c] * (1 - amount) + color[c] * amount;
}

function render() {
  const out = new ImageData(meta.width, meta.height);
  const src = image.data;
  const dst = out.data;
  for (let i = 0; i < labels.length; i++) {
    const p = i * 4;
    if (labels[i] === 0 && showMissing.checked) blend(dst, src, p, MISSING, MISSING_TINT);
    else if (labels[i] === brush) blend(dst, src, p, BRUSH, BRUSH_TINT);
    else blend(dst, src, p, BRUSH, 0);
    dst[p + 3] = 255;
  }
  ctx.putImageData(out, 0, 0);
}

function renderDots() {
  dots.replaceChildren(
    ...handNumbers.flatMap((entry, index) => {
      if (entry.x === undefined) return [];
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "dot";
      dot.textContent = entry.n;
      dot.setAttribute("aria-label", `Remove the ${entry.n} placed here`);
      dot.style.left = `${((entry.x * meta.scale) / meta.width) * 100}%`;
      dot.style.top = `${((entry.y * meta.scale) / meta.height) * 100}%`;
      dot.addEventListener("click", (event) => {
        event.stopPropagation();
        save(handNumbers.filter((_, i) => i !== index), `Removed a ${entry.n}.`);
      });
      return [dot];
    }),
  );
}

function coverage() {
  let covered = 0;
  for (const label of labels) if (label) covered++;
  return Math.round((covered / labels.length) * 100);
}

function plural(count, word) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function describe(prefix = "") {
  const strokes = handNumbers.filter((entry) => entry.path).length;
  const shapes = handNumbers.filter((entry) => entry.polygon).length;
  const fills = handNumbers.length - strokes - shapes;
  const placed = `${plural(fills, "fill")}, ${plural(strokes, "stroke")} and ${plural(shapes, "shape")} by hand, ${coverage()}% of the canvas has a number.`;
  status.textContent = prefix ? `${prefix} ${placed}` : placed;
}

function save(next, message) {
  handNumbers = next;
  undoButton.disabled = handNumbers.length === 0;
  renderDots();
  status.textContent = "Saving…";
  saving = saving.then(async () => {
    const response = await fetch("api/hand-numbers", {
      method: "PUT",
      headers: { "Content-Type": "application/json", "If-Match": savedVersion },
      body: JSON.stringify(handNumbers),
    }).catch(() => null);
    if (!response) {
      status.textContent = "Could not reach the label server, so that change was not saved.";
      return;
    }
    savedVersion = response.headers.get("ETag") ?? savedVersion;
    const body = await response.json();
    if (response.status === 409) {
      handNumbers = body.entries;
      undoButton.disabled = handNumbers.length === 0;
      renderDots();
      message = "Edits were made in another window, so this page loaded them instead. Redo your last change.";
    } else if (!response.ok) {
      status.textContent = `Could not save: ${body.error ?? response.statusText}`;
      return;
    }
    labels = await readLabels();
    render();
    if (!stroke) preview.clearRect(0, 0, meta.width, meta.height);
    describe(message);
  });
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: Math.floor(((event.clientX - rect.left) / rect.width) * meta.width),
    y: Math.floor(((event.clientY - rect.top) / rect.height) * meta.height),
  };
}

function brushRadius() {
  const screenToCanvas = meta.width / canvas.getBoundingClientRect().width;
  return Math.max(1, Math.round(((brushSize.value / 2) * screenToCanvas) / meta.scale));
}

function selectMode(next) {
  mode = next;
  for (const button of modeButtons) button.setAttribute("aria-checked", String(button.dataset.mode === mode));
  sizeControl.hidden = !isBrushMode();
  shapeActions.hidden = mode !== "shape";
  board.classList.toggle("painting", isBrushMode());
  board.classList.toggle("shaping", mode === "shape");
  hint.textContent = HINTS[mode];
  setAnchors([]);
}

function isBrushMode() {
  return mode === "paint" || mode === "erase";
}

function drawShape(hover = null) {
  const points = hover ? [...anchors, hover] : anchors;
  shapeOutline.setAttribute("points", points.map(({ x, y }) => `${x},${y}`).join(" "));
}

function setAnchors(next) {
  anchors = next;
  drawShape();
  anchorLayer.replaceChildren(
    ...anchors.map(({ x, y }) => {
      const anchor = document.createElement("span");
      anchor.className = "anchor";
      anchor.style.left = `${(x / meta.width) * 100}%`;
      anchor.style.top = `${(y / meta.height) * 100}%`;
      return anchor;
    }),
  );
  updateShapeActions();
}

function updateShapeActions() {
  const closed = anchors.length >= 3;
  fillShape.textContent = brush === null ? "Fill with a number" : `Fill with ${brush}`;
  fillShape.disabled = !closed || brush === null;
  eraseShape.disabled = !closed;
  clearShape.disabled = anchors.length === 0;
}

function applyShape(n) {
  const polygon = anchors.map(({ x, y }) => [Math.round(x / meta.scale), Math.round(y / meta.scale)]);
  setAnchors([]);
  save([...handNumbers, { n, polygon }], n ? `Filled a shape with ${n}.` : "Erased inside the shape.");
}

function moveRing(event) {
  const rect = board.getBoundingClientRect();
  brushRing.hidden = !isBrushMode();
  brushRing.style.width = brushRing.style.height = `${brushSize.value}px`;
  brushRing.style.left = `${event.clientX - rect.left}px`;
  brushRing.style.top = `${event.clientY - rect.top}px`;
}

function drawStrokeTo(point) {
  const last = stroke.points.at(-1);
  preview.strokeStyle = `rgb(${(stroke.n ? BRUSH : MISSING).join()})`;
  preview.lineWidth = 2 * stroke.r * meta.scale;
  preview.lineCap = preview.lineJoin = "round";
  preview.beginPath();
  preview.moveTo(last.x, last.y);
  preview.lineTo(point.x + 0.01, point.y);
  preview.stroke();
  stroke.points.push(point);
}

function selectBrush(number) {
  brush = brush === number ? null : number;
  for (const button of numberGrid.children) {
    const value = Number(button.dataset.number);
    button.setAttribute("aria-checked", String(value === brush));
    button.tabIndex = value === (brush ?? 1) ? 0 : -1;
  }
  updateShapeActions();
  render();
}

function sizeBoard() {
  const style = getComputedStyle(scroller);
  const room = {
    width: scroller.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
    height: scroller.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom),
  };
  const fitWidth = Math.min(room.width, (room.height * meta.width) / meta.height);
  board.style.width = `${fitWidth * zoom}px`;
}

function scrollerCenter() {
  const rect = scroller.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

function setZoom(next, anchor = scrollerCenter()) {
  const before = board.getBoundingClientRect();
  const spot = { x: (anchor.x - before.left) / before.width, y: (anchor.y - before.top) / before.height };
  zoom = Math.min(MAX_ZOOM, Math.max(1, next));
  sizeBoard();
  const after = board.getBoundingClientRect();
  scroller.scrollLeft += after.left + spot.x * after.width - anchor.x;
  scroller.scrollTop += after.top + spot.y * after.height - anchor.y;
}

status.textContent = "Loading canvas…";
const meta = await (await fetch("canvas.json", { cache: "no-store" })).json();
const image = await readPixels("canvas.jpg");
let labels = await readLabels();
const loaded = await fetch("api/hand-numbers", { cache: "no-store" });
savedVersion = loaded.headers.get("ETag");
handNumbers = await loaded.json();
canvas.width = preview.canvas.width = meta.width;
canvas.height = preview.canvas.height = meta.height;
shapeOutline.ownerSVGElement.setAttribute("viewBox", `0 0 ${meta.width} ${meta.height}`);
board.style.aspectRatio = `${meta.width} / ${meta.height}`;

for (let number = 1; number <= MAX_NUMBER; number++) {
  const button = document.createElement("button");
  button.type = "button";
  button.role = "radio";
  button.dataset.number = number;
  button.textContent = number;
  button.addEventListener("click", () => selectBrush(number));
  numberGrid.append(button);
}

numberGrid.addEventListener("keydown", (event) => {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
  if (!step) return;
  event.preventDefault();
  const buttons = [...numberGrid.children];
  const next = buttons[(buttons.indexOf(document.activeElement) + step + buttons.length) % buttons.length];
  next.focus();
  next.click();
});

canvas.addEventListener("click", (event) => {
  if (mode === "shape") return setAnchors([...anchors, canvasPoint(event)]);
  if (mode !== "fill") return;
  if (brush === null) {
    status.textContent = "Pick a number first, then click the area it belongs to.";
    return;
  }
  const { x, y } = canvasPoint(event);
  const entry = { n: brush, x: Math.round(x / meta.scale), y: Math.round(y / meta.scale) };
  save([...handNumbers, entry], `Placed a ${brush}.`);
});

canvas.addEventListener("pointerdown", (event) => {
  if (!isBrushMode() || event.button !== 0) return;
  if (mode === "paint" && brush === null) {
    status.textContent = "Pick a number first, then drag to paint it.";
    return;
  }
  canvas.setPointerCapture(event.pointerId);
  const start = canvasPoint(event);
  stroke = { n: mode === "paint" ? brush : 0, r: brushRadius(), points: [start] };
  drawStrokeTo(start);
});

canvas.addEventListener("pointerup", () => {
  if (!stroke) return;
  const { n, r, points } = stroke;
  stroke = null;
  const path = points.map(({ x, y }) => [Math.round(x / meta.scale), Math.round(y / meta.scale)]);
  const deduped = path.filter((point, i) => i === 0 || point.join() !== path[i - 1].join());
  save([...handNumbers, { n, r, path: deduped }], n ? `Painted a ${n}.` : "Erased.");
});

canvas.addEventListener("pointercancel", () => {
  stroke = null;
  preview.clearRect(0, 0, meta.width, meta.height);
});

canvas.addEventListener("pointermove", (event) => {
  moveRing(event);
  const { x, y } = canvasPoint(event);
  if (mode === "shape" && anchors.length) drawShape({ x, y });
  if (stroke) {
    const last = stroke.points.at(-1);
    if (Math.hypot(x - last.x, y - last.y) >= Math.max(2, stroke.r * meta.scale * 0.3)) drawStrokeTo({ x, y });
  }
  const label = labels[y * meta.width + x];
  readout.textContent = label ? `Under the pointer: ${label}` : "Under the pointer: no number";
});
canvas.addEventListener("pointerleave", () => {
  readout.textContent = "";
  brushRing.hidden = true;
  drawShape();
});

fillShape.addEventListener("click", () => applyShape(brush));
eraseShape.addEventListener("click", () => applyShape(0));
clearShape.addEventListener("click", () => setAnchors([]));

addEventListener("keydown", (event) => {
  if (mode !== "shape" || !anchors.length || event.target instanceof HTMLInputElement) return;
  if (event.key === "Backspace") setAnchors(anchors.slice(0, -1));
  else if (event.key === "Escape") setAnchors([]);
  else return;
  event.preventDefault();
});

for (const button of modeButtons) button.addEventListener("click", () => selectMode(button.dataset.mode));
undoButton.addEventListener("click", () => save(handNumbers.slice(0, -1), "Undid the last change."));

for (const button of document.querySelectorAll("[data-zoom]")) {
  button.addEventListener("click", () => {
    const direction = Number(button.dataset.zoom);
    setZoom(direction === 0 ? 1 : zoom * BUTTON_ZOOM ** direction);
  });
}

scroller.addEventListener("pointermove", (event) => (pointer = { x: event.clientX, y: event.clientY }));
scroller.addEventListener("pointerleave", () => (pointer = null));

scroller.addEventListener(
  "wheel",
  (event) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    setZoom(zoom * Math.exp(-event.deltaY * 0.01), { x: event.clientX, y: event.clientY });
  },
  { passive: false },
);

// Safari reports trackpad pinches as gesture events instead of ctrl+wheel.
scroller.addEventListener("gesturestart", (event) => {
  event.preventDefault();
  pinchStart = zoom;
});
scroller.addEventListener("gesturechange", (event) => {
  event.preventDefault();
  setZoom(pinchStart * event.scale, { x: event.clientX, y: event.clientY });
});

addEventListener("keydown", (event) => {
  const direction = { "=": 1, "+": 1, "-": -1, _: -1, 0: 0 }[event.key];
  if (!pointer || !(event.metaKey || event.ctrlKey) || direction === undefined) return;
  event.preventDefault();
  setZoom(direction === 0 ? 1 : zoom * KEY_ZOOM ** direction, pointer);
});

showMissing.addEventListener("change", render);
addEventListener("resize", sizeBoard);
sizeBoard();
selectBrush(null);
selectMode("fill");
undoButton.disabled = handNumbers.length === 0;
renderDots();
describe();
