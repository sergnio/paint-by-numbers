const HIGHLIGHT = [255, 210, 63];
const DIM = 0.3;
const TINT = 0.35;
const MAX_NUMBER = 23;

const numberGrid = document.querySelector(".numbers");
const status = document.querySelector(".status");
const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");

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

function render({ width, height, image, labels }) {
  if (selectedNumber === null) {
    ctx.putImageData(image, 0, 0);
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
  ctx.putImageData(out, 0, 0);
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
  render(painting);
  status.textContent = describe(painting);
}

status.textContent = "Loading canvas…";
const meta = await (await fetch("canvas.json")).json();
const [image, labelImage] = await Promise.all([readPixels("canvas.jpg"), readPixels("canvas-labels.png")]);
const labels = new Uint8Array(meta.width * meta.height);
for (let i = 0; i < labels.length; i++) labels[i] = labelImage.data[i * 4];
const painting = { width: meta.width, height: meta.height, image, labels, regionCounts: new Map() };
canvas.width = meta.width;
canvas.height = meta.height;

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
