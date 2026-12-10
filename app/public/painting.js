const EXACT = { colorSpaceConversion: "none", premultiplyAlpha: "none" };

async function readBitmap(url, options) {
  return createImageBitmap(await (await fetch(url)).blob(), options);
}

async function readPixels(url) {
  const bitmap = await readBitmap(url, EXACT);
  const scratch = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
  scratch.drawImage(bitmap, 0, 0);
  return scratch.getImageData(0, 0, bitmap.width, bitmap.height);
}

export async function readLabels() {
  const pixels = (await readPixels("canvas-labels.png")).data;
  const labels = new Uint8Array(pixels.length / 4);
  for (let i = 0; i < labels.length; i++) labels[i] = pixels[i * 4];
  return labels;
}

export async function loadPainting() {
  const meta = await (await fetch("canvas.json")).json();
  const [image, finishedImage, labels] = await Promise.all([
    readBitmap("canvas.jpg", EXACT),
    readBitmap("original.webp"),
    readLabels(),
  ]);
  const numbers = new Set(meta.numbers);
  return { width: meta.width, height: meta.height, scale: meta.scale, image, finishedImage, labels, numbers };
}

export function numbersIn(labels) {
  const seen = new Uint8Array(256);
  for (const label of labels) seen[label] = 1;
  return new Set([...seen.keys()].filter((number) => number > 0 && seen[number]));
}
