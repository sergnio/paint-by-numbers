import { setUpBoardZoom } from "./board-zoom.js";
import { loadHandNumbers, setUpEditMode } from "./edit-mode.js";
import { setUpFindMode } from "./find-mode.js";
import { setUpFinishedSwitch } from "./finished-view.js";
import { setUpNumberPicker } from "./number-picker.js";
import { loadPainting, numbersIn } from "./painting.js";
import { highlightNumber, tintForLabeling } from "./picture-layers.js";

const board = document.querySelector(".board");
const photo = board.querySelector(".photo");
const finished = board.querySelector(".finished");
const modeButtons = document.querySelectorAll("[data-page-mode]");
const findPanel = document.querySelector(".find-panel");
const editPanel = document.querySelector(".edit-panel");
const showMissing = document.querySelector(".show-missing");

let mode = null;
showPanels(location.hash === "#edit" ? "edit" : "find");

const [painting, saved] = await Promise.all([loadPainting(), loadHandNumbers()]);
photo.width = finished.width = painting.width;
photo.height = finished.height = painting.height;
board.style.aspectRatio = `${painting.width} / ${painting.height}`;
document.documentElement.style.setProperty("--picture-height-per-width", painting.height / painting.width);

const isFinding = () => mode === "find";
const picker = setUpNumberPicker(document.querySelector(".numbers"), numberChanged);
const zoom = setUpBoardZoom({
  scroller: document.querySelector(".scroller"),
  board,
  aspect: painting.width / painting.height,
  isEnabled: () => !isFinding(),
});
const find = setUpFindMode({ painting, picker, board, isActive: isFinding });
const edit = setUpEditMode({ painting, picker, board, saved, isActive: () => !isFinding(), onLabelsChanged });

function render() {
  for (const [target, image] of [[photo, painting.image], [finished, painting.finishedImage]]) {
    const layer = isFinding()
      ? highlightNumber(painting, image, picker.selected)
      : tintForLabeling(painting, image, picker.selected, showMissing.checked);
    target.getContext("2d").putImageData(layer, 0, 0);
  }
  find.refreshZoom();
}

function numberChanged() {
  render();
  find.describe();
  edit.numberChanged();
}

function onLabelsChanged() {
  find.labelsChanged();
  refreshAvailableNumbers();
  render();
  find.describe();
}

function refreshAvailableNumbers() {
  picker.setAvailable(isFinding() ? numbersIn(painting.labels) : null);
}

function showPanels(next) {
  mode = next;
  document.body.dataset.mode = mode;
  for (const button of modeButtons) button.setAttribute("aria-checked", String(button.dataset.pageMode === mode));
  findPanel.hidden = mode !== "find";
  editPanel.hidden = mode !== "edit";
}

function selectMode(next) {
  showPanels(next);
  history.replaceState(null, "", next === "edit" ? "#edit" : location.pathname);
  find.leave();
  edit.leave();
  if (isFinding()) zoom.fit();
  zoom.sizeBoard();
  refreshAvailableNumbers();
  render();
  find.describe();
}

for (const button of modeButtons) button.addEventListener("click", () => selectMode(button.dataset.pageMode));
addEventListener("hashchange", () => selectMode(location.hash === "#edit" ? "edit" : "find"));
showMissing.addEventListener("change", render);
setUpFinishedSwitch({ board, buttons: [...document.querySelectorAll(".view-bar [role=radio]")], onChange: find.refreshZoom });
selectMode(mode);
