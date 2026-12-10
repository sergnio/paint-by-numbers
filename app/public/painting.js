async function readPixels(url) {
  const blob = await (await fetch(url, { cache: "no-store" })).blob();
  const bitmap = await createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const scratch = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
  scratch.drawImage(bitmap, 0, 0);
  return scratch.getImageData(0, 0, bitmap.width, bitmap.height);
}

async function readStretched(url, width, height) {
  const bitmap = await createImageBitmap(await (await fetch(url)).blob());
  const scratch = new OffscreenCanvas(width, height).getContext("2d");
  scratch.imageSmoothingQuality = "high";
  scratch.drawImage(bitmap, 0, 0, width, height);
  return scratch.getImageData(0, 0, width, height);
}

export async function readLabels() {
  const pixels = (await readPixels("canvas-labels.png")).data;
  const labels = new Uint8Array(pixels.length / 4);
  for (let i = 0; i < labels.length; i++) labels[i] = pixels[i * 4];
  return labels;
}

export async function loadPainting() {
  const meta = await (await fetch("canvas.json", { cache: "no-store" })).json();
  // The kit printed the finished picture stretched to the 4:5 canvas, so stretching it the same way lines it up.
  const [image, finishedImage, labels] = await Promise.all([
    readPixels("canvas.jpg"),
    readStretched("original.webp", meta.width, meta.height),
    readLabels(),
  ]);
  return { width: meta.width, height: meta.height, scale: meta.scale, image, finishedImage, labels };
}

export function numbersIn(labels) {
  const seen = new Uint8Array(256);
  for (const label of labels) seen[label] = 1;
  return new Set([...seen.keys()].filter((number) => number > 0 && seen[number]));
}
