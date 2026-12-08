const HIGHLIGHT = [255, 210, 63];
const DIM = 0.3;
const TINT = 0.35;
const MAX_NUMBER = 23;

const tabs = document.querySelector(".photo-tabs");
const numberGrid = document.querySelector(".numbers");
const status = document.querySelector(".status");
const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");

const photos = await (await fetch("photos/photos.json")).json();
const loaded = new Map();
let currentPhoto = photos[0];
let selectedNumber = null;

async function readPixels(url) {
  const blob = await (await fetch(url)).blob();
  const bitmap = await createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const scratch = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
  scratch.drawImage(bitmap, 0, 0);
  return scratch.getImageData(0, 0, bitmap.width, bitmap.height);
}

async function loadPhoto(photo) {
  if (!loaded.has(photo.id)) {
    const [image, labelImage] = await Promise.all([
      readPixels(`photos/photo${photo.id}.jpg`),
      readPixels(`photos/photo${photo.id}-labels.png`),
    ]);
    const labels = new Uint8Array(photo.width * photo.height);
    for (let i = 0; i < labels.length; i++) labels[i] = labelImage.data[i * 4];
    loaded.set(photo.id, { image, labels, regionCounts: new Map() });
  }
  return loaded.get(photo.id);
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

function render({ image, labels }) {
  const { width, height } = currentPhoto;
  canvas.width = width;
  canvas.height = height;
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

function describe(photoData) {
  if (selectedNumber === null) return "Pick a number to highlight every spot that uses it.";
  const counts = photoData.regionCounts;
  if (!counts.has(selectedNumber)) {
    counts.set(selectedNumber, countRegions(photoData.labels, currentPhoto.width, selectedNumber));
  }
  const regions = counts.get(selectedNumber);
  const elsewhere = photos.filter((p) => p !== currentPhoto && p.numbers.includes(selectedNumber)).map((p) => p.id);
  const here = regions
    ? `${regions} ${regions === 1 ? "area" : "areas"} marked ${selectedNumber} in photo ${currentPhoto.id}.`
    : `No areas marked ${selectedNumber} found in photo ${currentPhoto.id}.`;
  const there = elsewhere.length ? ` Also in ${elsewhere.length === 1 ? "photo" : "photos"} ${elsewhere.join(", ")}.` : "";
  return here + there;
}

async function update() {
  for (const tab of tabs.children) tab.setAttribute("aria-pressed", String(Number(tab.dataset.id) === currentPhoto.id));
  for (const button of numberGrid.children) {
    const number = Number(button.dataset.number);
    button.setAttribute("aria-checked", String(number === selectedNumber));
    button.tabIndex = number === (selectedNumber ?? 1) ? 0 : -1;
  }
  status.textContent = "Loading photo…";
  const photo = currentPhoto;
  const photoData = await loadPhoto(photo);
  if (photo !== currentPhoto) return;
  render(photoData);
  status.textContent = describe(photoData);
}

for (const photo of photos) {
  const tab = document.createElement("button");
  tab.type = "button";
  tab.dataset.id = photo.id;
  tab.textContent = `Photo ${photo.id}`;
  tab.addEventListener("click", () => {
    currentPhoto = photo;
    update();
  });
  tabs.append(tab);
}

const usedNumbers = new Set(photos.flatMap((p) => p.numbers));
for (let number = 1; number <= MAX_NUMBER; number++) {
  const button = document.createElement("button");
  button.type = "button";
  button.role = "radio";
  button.dataset.number = number;
  button.textContent = number;
  button.disabled = !usedNumbers.has(number);
  button.addEventListener("click", () => {
    selectedNumber = selectedNumber === number ? null : number;
    update();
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

update();
