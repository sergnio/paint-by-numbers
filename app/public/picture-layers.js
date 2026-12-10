const HIGHLIGHT = [255, 210, 63];
const DIM = 0.3;
const TINT = 0.35;
const MISSING = [255, 0, 200];
const MISSING_TINT = 0.5;
const PICKED_TINT = 0.45;
const BLACK = [0, 0, 0];

function blend(dst, src, p, color, amount) {
  for (let c = 0; c < 3; c++) dst[p + c] = src[p + c] * (1 - amount) + color[c] * amount;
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

export function highlightNumber({ width, height, labels }, image, number) {
  if (number === null) return image;
  const out = new ImageData(width, height);
  const src = image.data;
  const dst = out.data;
  for (let i = 0; i < labels.length; i++) {
    const p = i * 4;
    if (labels[i] !== number) blend(dst, src, p, BLACK, 1 - DIM);
    else if (isEdge(labels, width, i, number)) blend(dst, src, p, HIGHLIGHT, 1);
    else blend(dst, src, p, HIGHLIGHT, TINT);
    dst[p + 3] = 255;
  }
  return out;
}

export function tintForLabeling({ width, height, labels }, image, number, showMissing) {
  const out = new ImageData(width, height);
  const src = image.data;
  const dst = out.data;
  for (let i = 0; i < labels.length; i++) {
    const p = i * 4;
    if (labels[i] === 0 && showMissing) blend(dst, src, p, MISSING, MISSING_TINT);
    else if (labels[i] === number) blend(dst, src, p, HIGHLIGHT, PICKED_TINT);
    else blend(dst, src, p, HIGHLIGHT, 0);
    dst[p + 3] = 255;
  }
  return out;
}

export const STROKE_COLORS = { paint: HIGHLIGHT, erase: MISSING };
