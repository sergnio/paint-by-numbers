const MISSING = [255, 0, 200];
const MISSING_TINT = 0.5;
const BRUSH = [255, 210, 63];
const BRUSH_TINT = 0.45;
const MAX_NUMBER = 23;
const ZOOM_STEPS = [1, 1.5, 2, 3, 4, 6];

const numberGrid = document.querySelector(".numbers");
const showMissing = document.querySelector(".show-missing");
const readout = document.querySelector(".readout");
const status = document.querySelector(".status");
const scroller = document.querySelector(".scroller");
const board = document.querySelector(".board");
const dots = document.querySelector(".dots");
const canvas = document.querySelector(".board canvas");
const ctx = canvas.getContext("2d");

let brush = null;
let zoomStep = 0;
let handNumbers = [];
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
    ...handNumbers.map((entry, index) => {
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
      return dot;
    }),
  );
}

function coverage() {
  let covered = 0;
  for (const label of labels) if (label) covered++;
  return Math.round((covered / labels.length) * 100);
}

function describe(prefix = "") {
  const placed = `${handNumbers.length} ${handNumbers.length === 1 ? "number" : "numbers"} placed by hand, ${coverage()}% of the canvas has a number.`;
  status.textContent = prefix ? `${prefix} ${placed}` : placed;
}

function save(next, message) {
  handNumbers = next;
  renderDots();
  status.textContent = "Saving…";
  saving = saving.then(async () => {
    const response = await fetch("api/hand-numbers", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(handNumbers),
    });
    if (!response.ok) {
      status.textContent = `Could not save: ${(await response.json()).error ?? response.statusText}`;
      return;
    }
    labels = await readLabels();
    render();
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

function selectBrush(number) {
  brush = brush === number ? null : number;
  for (const button of numberGrid.children) {
    const value = Number(button.dataset.number);
    button.setAttribute("aria-checked", String(value === brush));
    button.tabIndex = value === (brush ?? 1) ? 0 : -1;
  }
  render();
}

function sizeBoard() {
  const style = getComputedStyle(scroller);
  const room = {
    width: scroller.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
    height: scroller.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom),
  };
  const fitWidth = Math.min(room.width, (room.height * meta.width) / meta.height);
  board.style.width = `${fitWidth * ZOOM_STEPS[zoomStep]}px`;
}

function setZoom(step) {
  const before = { x: scroller.scrollLeft + scroller.clientWidth / 2, y: scroller.scrollTop + scroller.clientHeight / 2 };
  const ratio = ZOOM_STEPS[step] / ZOOM_STEPS[zoomStep];
  zoomStep = step;
  sizeBoard();
  scroller.scrollTo(before.x * ratio - scroller.clientWidth / 2, before.y * ratio - scroller.clientHeight / 2);
}

status.textContent = "Loading canvas…";
const meta = await (await fetch("canvas.json", { cache: "no-store" })).json();
const image = await readPixels("canvas.jpg");
let labels = await readLabels();
handNumbers = await (await fetch("api/hand-numbers")).json();
canvas.width = meta.width;
canvas.height = meta.height;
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
  if (brush === null) {
    status.textContent = "Pick a number first, then click the area it belongs to.";
    return;
  }
  const { x, y } = canvasPoint(event);
  const entry = { n: brush, x: Math.round(x / meta.scale), y: Math.round(y / meta.scale) };
  save([...handNumbers, entry], `Placed a ${brush}.`);
});

canvas.addEventListener("pointermove", (event) => {
  const { x, y } = canvasPoint(event);
  const label = labels[y * meta.width + x];
  readout.textContent = label ? `Under the pointer: ${label}` : "Under the pointer: no number";
});
canvas.addEventListener("pointerleave", () => (readout.textContent = ""));

for (const button of document.querySelectorAll("[data-zoom]")) {
  button.addEventListener("click", () => {
    const direction = Number(button.dataset.zoom);
    setZoom(direction === 0 ? 0 : Math.max(0, Math.min(ZOOM_STEPS.length - 1, zoomStep + direction)));
  });
}

showMissing.addEventListener("change", render);
addEventListener("resize", sizeBoard);
sizeBoard();
selectBrush(null);
renderDots();
describe();
