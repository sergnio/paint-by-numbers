const EXACT = { colorSpaceConversion: "none", premultiplyAlpha: "none" };

async function decode(response, options) {
  if (!response.ok) throw new Error(`${new URL(response.url).pathname.slice(1)} could not be loaded (HTTP ${response.status}).`);
  return createImageBitmap(await response.blob(), options);
}

async function readBitmap(url, options) {
  return decode(await fetch(url), options);
}

function unpackLabels(pixels) {
  const labels = new Uint8Array(pixels.length / 4);
  const seen = new Uint8Array(256);
  let covered = 0;
  for (let i = 0; i < labels.length; i++) {
    const label = pixels[i * 4];
    labels[i] = label;
    seen[label] = 1;
    if (label) covered++;
  }
  const numbers = new Set([...seen.keys()].filter((number) => number > 0 && seen[number]));
  return { labels, numbers, coverage: covered / labels.length };
}

async function readLabelMap(response) {
  const bitmap = await decode(response, EXACT);
  const scratch = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
  scratch.drawImage(bitmap, 0, 0);
  const { data } = scratch.getImageData(0, 0, bitmap.width, bitmap.height);
  return { ...unpackLabels(data), labelsTag: response.headers.get("ETag") };
}

// Rereads the label map into the painting and returns whether it changed. An unchanged map is a cheap 304 and skips decoding.
export async function refreshLabels(painting) {
  const response = await fetch("canvas-labels.png");
  if (response.headers.get("ETag") && response.headers.get("ETag") === painting.labelsTag) return false;
  Object.assign(painting, await readLabelMap(response));
  return true;
}

export async function loadPainting() {
  const meta = await (await fetch("canvas.json")).json();
  const [image, finishedImage, labelMap] = await Promise.all([
    readBitmap("canvas.jpg", EXACT),
    readBitmap("original.webp"),
    fetch("canvas-labels.png").then(readLabelMap),
  ]);
  return { width: meta.width, height: meta.height, scale: meta.scale, image, finishedImage, ...labelMap };
}
