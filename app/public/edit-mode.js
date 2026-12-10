import { refreshLabels } from "./painting.js";
import { STROKE_COLORS } from "./picture-layers.js";
import { setUpRadioGroup } from "./radio-group.js";

const HINTS = {
  fill: "Pick a number, then click an area to give it that number. Click a dot to remove it.",
  paint: "Pick a number, then drag over the picture to paint that number where you drag.",
  erase: "Drag over the picture to clear the number from where you drag.",
  shape: "Click to drop points around an area, then fill it with the picked number or erase inside. Backspace removes the last point, Esc clears them.",
};

function plural(count, word) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

// Returns the saved hand edits and their version, or null when no label server is answering.
export async function loadHandNumbers() {
  const response = await fetch("api/hand-numbers", { cache: "no-store" }).catch(() => null);
  if (!response?.ok || !response.headers.get("Content-Type")?.includes("application/json")) return null;
  return { entries: await response.json(), version: response.headers.get("ETag") };
}

export function setUpEditMode({ painting, picker, board, saved, isActive, onLabelsChanged }) {
  const panel = document.querySelector(".edit-panel");
  const status = panel.querySelector(".edit-status");
  const readout = panel.querySelector(".readout");
  const hint = panel.querySelector(".hint");
  const toolButtons = [...panel.querySelectorAll("[data-tool]")];
  const checkToolButton = setUpRadioGroup(toolButtons, (button) => selectTool(button.dataset.tool));
  const sizeControl = panel.querySelector(".size");
  const brushSize = panel.querySelector(".brush-size");
  const undoButton = panel.querySelector(".undo");
  const shapeActions = panel.querySelector(".shape-actions");
  const fillShape = panel.querySelector(".fill-shape");
  const eraseShape = panel.querySelector(".erase-shape");
  const clearShape = panel.querySelector(".clear-shape");
  const canvas = board.querySelector(".photo");
  const preview = board.querySelector(".stroke-preview").getContext("2d");
  const shapeOutline = board.querySelector(".shape polygon");
  const anchorLayer = board.querySelector(".anchors");
  const dots = board.querySelector(".dots");
  const brushRing = board.querySelector(".brush-ring");
  const { width, height, scale } = painting;

  let tool = "fill";
  let stroke = null;
  let anchors = [];
  let handNumbers = saved?.entries ?? [];
  let savedVersion = saved?.version ?? null;
  let saving = Promise.resolve();

  preview.canvas.width = width;
  preview.canvas.height = height;
  shapeOutline.ownerSVGElement.setAttribute("viewBox", `0 0 ${width} ${height}`);

  function renderDots() {
    dots.replaceChildren(
      ...handNumbers.flatMap((entry, index) => {
        if (entry.x === undefined) return [];
        const dot = document.createElement("button");
        dot.type = "button";
        dot.className = "dot";
        dot.textContent = entry.n;
        dot.setAttribute("aria-label", `Remove the ${entry.n} placed here`);
        dot.style.left = `${((entry.x * scale) / width) * 100}%`;
        dot.style.top = `${((entry.y * scale) / height) * 100}%`;
        dot.addEventListener("click", (event) => {
          event.stopPropagation();
          save(handNumbers.filter((_, i) => i !== index), `Removed a ${entry.n}.`);
        });
        return [dot];
      }),
    );
  }

  function coverage() {
    return Math.round(painting.coverage * 100);
  }

  function describe(prefix = "") {
    const strokes = handNumbers.filter((entry) => entry.path).length;
    const shapes = handNumbers.filter((entry) => entry.polygon).length;
    const fills = handNumbers.length - strokes - shapes;
    const placed = `${plural(fills, "fill")}, ${plural(strokes, "stroke")} and ${plural(shapes, "shape")} by hand, ${coverage()}% of the canvas has a number.`;
    showStatus(prefix ? `${prefix} ${placed}` : placed);
  }

  function showStatus(text, { failed = false } = {}) {
    status.textContent = text;
    status.classList.toggle("failed", failed);
    if (failed) status.setAttribute("role", "alert");
    else status.removeAttribute("role");
  }

  function showEntries(entries) {
    handNumbers = entries;
    undoButton.disabled = handNumbers.length === 0;
    renderDots();
  }

  function save(next, message) {
    showEntries(next);
    showStatus("Saving…");
    saving = saving.then(async () => {
      const response = await fetch("api/hand-numbers", {
        method: "PUT",
        headers: { "Content-Type": "application/json", "If-Match": savedVersion },
        body: JSON.stringify(handNumbers),
      }).catch(() => null);
      if (!response) {
        showStatus("Could not reach the label server, so that change was not saved.", { failed: true });
        return;
      }
      savedVersion = response.headers.get("ETag") ?? savedVersion;
      const body = await response.json();
      const rejected = response.status === 409;
      if (rejected) {
        showEntries(body.entries);
        message = "Edits were made in another window, so this page loaded them instead. Redo your last change.";
      } else if (!response.ok) {
        showStatus(`Could not save: ${body.error ?? response.statusText}`, { failed: true });
        return;
      }
      try {
        await refreshLabels(painting);
      } catch (error) {
        console.error(error);
        const message = rejected
          ? `Edits were made in another window, so your last change was not saved, and the updated picture could not be loaded. ${error.message} Reload the page, then redo your change.`
          : `Saved, but the updated picture could not be loaded. ${error.message} Reload the page to see it.`;
        showStatus(message, { failed: true });
        return;
      }
      onLabelsChanged();
      if (!stroke) preview.clearRect(0, 0, width, height);
      describe(message);
    });
  }

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.floor(((event.clientX - rect.left) / rect.width) * width),
      y: Math.floor(((event.clientY - rect.top) / rect.height) * height),
    };
  }

  function brushRadius() {
    const screenToCanvas = width / canvas.getBoundingClientRect().width;
    return Math.max(1, Math.round(((brushSize.value / 2) * screenToCanvas) / scale));
  }

  function isBrushTool() {
    return tool === "paint" || tool === "erase";
  }

  function selectTool(next) {
    tool = next;
    checkToolButton(toolButtons.find((button) => button.dataset.tool === tool));
    sizeControl.hidden = !isBrushTool();
    shapeActions.hidden = tool !== "shape";
    board.classList.toggle("painting", isBrushTool());
    board.classList.toggle("shaping", tool === "shape");
    hint.textContent = HINTS[tool];
    setAnchors([]);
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
        anchor.style.left = `${(x / width) * 100}%`;
        anchor.style.top = `${(y / height) * 100}%`;
        return anchor;
      }),
    );
    updateShapeActions();
  }

  function updateShapeActions() {
    const closed = anchors.length >= 3;
    const number = picker.selected;
    fillShape.textContent = number === null ? "Fill with a number" : `Fill with ${number}`;
    fillShape.disabled = !closed || number === null;
    eraseShape.disabled = !closed;
    clearShape.disabled = anchors.length === 0;
  }

  function applyShape(n) {
    const polygon = anchors.map(({ x, y }) => [Math.round(x / scale), Math.round(y / scale)]);
    setAnchors([]);
    save([...handNumbers, { n, polygon }], n ? `Filled a shape with ${n}.` : "Erased inside the shape.");
  }

  function moveRing(event) {
    const rect = board.getBoundingClientRect();
    brushRing.hidden = !isBrushTool();
    brushRing.style.width = brushRing.style.height = `${brushSize.value}px`;
    brushRing.style.left = `${event.clientX - rect.left}px`;
    brushRing.style.top = `${event.clientY - rect.top}px`;
  }

  function drawStrokeTo(point) {
    const last = stroke.points.at(-1);
    preview.strokeStyle = `rgb(${(stroke.n ? STROKE_COLORS.paint : STROKE_COLORS.erase).join()})`;
    preview.lineWidth = 2 * stroke.r * scale;
    preview.lineCap = preview.lineJoin = "round";
    preview.beginPath();
    preview.moveTo(last.x, last.y);
    preview.lineTo(point.x + 0.01, point.y);
    preview.stroke();
    stroke.points.push(point);
  }

  const canEdit = () => isActive() && saved !== null;

  canvas.addEventListener("click", (event) => {
    if (!canEdit()) return;
    if (tool === "shape") return setAnchors([...anchors, canvasPoint(event)]);
    if (tool !== "fill") return;
    const number = picker.selected;
    if (number === null) {
      showStatus("Pick a number first, then click the area it belongs to.");
      return;
    }
    const { x, y } = canvasPoint(event);
    save([...handNumbers, { n: number, x: Math.round(x / scale), y: Math.round(y / scale) }], `Placed a ${number}.`);
  });

  canvas.addEventListener("pointerdown", (event) => {
    if (!canEdit() || !isBrushTool() || event.button !== 0) return;
    if (tool === "paint" && picker.selected === null) {
      showStatus("Pick a number first, then drag to paint it.");
      return;
    }
    canvas.setPointerCapture(event.pointerId);
    const start = canvasPoint(event);
    stroke = { n: tool === "paint" ? picker.selected : 0, r: brushRadius(), points: [start] };
    drawStrokeTo(start);
  });

  canvas.addEventListener("pointerup", () => {
    if (!stroke) return;
    const { n, r, points } = stroke;
    stroke = null;
    const path = points.map(({ x, y }) => [Math.round(x / scale), Math.round(y / scale)]);
    const deduped = path.filter((point, i) => i === 0 || point.join() !== path[i - 1].join());
    save([...handNumbers, { n, r, path: deduped }], n ? `Painted a ${n}.` : "Erased.");
  });

  canvas.addEventListener("pointercancel", () => {
    stroke = null;
    preview.clearRect(0, 0, width, height);
  });

  canvas.addEventListener("pointermove", (event) => {
    if (!isActive()) return;
    moveRing(event);
    const { x, y } = canvasPoint(event);
    if (tool === "shape" && anchors.length) drawShape({ x, y });
    if (stroke) {
      const last = stroke.points.at(-1);
      if (Math.hypot(x - last.x, y - last.y) >= Math.max(2, stroke.r * scale * 0.3)) drawStrokeTo({ x, y });
    }
    const label = painting.labels[y * width + x];
    readout.textContent = label ? `Under the pointer: ${label}` : "Under the pointer: no number";
  });

  canvas.addEventListener("pointerleave", () => {
    readout.textContent = "";
    brushRing.hidden = true;
    drawShape();
  });

  fillShape.addEventListener("click", () => applyShape(picker.selected));
  eraseShape.addEventListener("click", () => applyShape(0));
  clearShape.addEventListener("click", () => setAnchors([]));
  undoButton.addEventListener("click", () => save(handNumbers.slice(0, -1), "Undid the last change."));

  addEventListener("keydown", (event) => {
    if (!isActive() || tool !== "shape" || !anchors.length || event.target instanceof HTMLInputElement) return;
    if (event.key === "Backspace") setAnchors(anchors.slice(0, -1));
    else if (event.key === "Escape") setAnchors([]);
    else return;
    event.preventDefault();
  });

  selectTool("fill");
  showEntries(handNumbers);
  if (saved === null) {
    panel.querySelector(".save-unavailable").hidden = false;
    for (const control of panel.querySelectorAll(".tools button, .undo")) control.disabled = true;
    hint.textContent = "";
    showStatus(`${coverage()}% of the canvas has a number.`);
  } else describe();

  return {
    numberChanged: updateShapeActions,
    leave: () => setAnchors([]),
  };
}
