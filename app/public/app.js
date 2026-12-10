import { setUpBoardZoom } from "./board-zoom.js";
import { loadHandNumbers, setUpEditMode } from "./edit-mode.js";
import { setUpFindMode } from "./find-mode.js";
import { setUpFinishedSwitch } from "./finished-view.js";
import { setUpNumberPicker } from "./number-picker.js";
import { loadPainting, numbersIn } from "./painting.js";
import { createPictureRenderer } from "./picture-layers.js";

const board = document.querySelector(".board");
const photo = board.querySelector(".photo");
const modeButtons = document.querySelectorAll("[data-page-mode]");
const findPanel = document.querySelector(".find-panel");
const editPanel = document.querySelector(".edit-panel");
const showMissing = document.querySelector(".show-missing");

let mode = null;
showPanels(location.hash === "#edit" ? "edit" : "find");

// Edit mode loads its saved hand edits only when first opened, so Find starts as fast as it can.
const handNumbersRequest = mode === "edit" ? loadHandNumbers() : null;
const painting = await loadPainting();
const picture = createPictureRenderer(photo, painting);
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
const finishedView = setUpFinishedSwitch({ buttons: [...document.querySelectorAll(".view-bar [role=radio]")], onChange: render });
const find = setUpFindMode({ painting, picker, board, isActive: isFinding });
let edit = null;
let editLoading = null;

function openEdit() {
  editLoading ??= (handNumbersRequest ?? loadHandNumbers()).then((saved) => {
    edit = setUpEditMode({ painting, picker, board, saved, isActive: () => !isFinding(), onLabelsChanged });
  });
  return editLoading;
}

function render() {
  picture.draw({ mode, number: picker.selected, finished: finishedView.isShowing(), showMissing: showMissing.checked });
  photo.setAttribute("aria-label", `${finishedView.isShowing() ? "Finished picture" : "Painting"} with the picked number highlighted`);
  find.refreshZoom();
}

function numberChanged() {
  render();
  find.describe();
  edit?.numberChanged();
}

function onLabelsChanged() {
  picture.setLabels(painting.labels);
  painting.numbers = numbersIn(painting.labels);
  find.labelsChanged();
  refreshAvailableNumbers();
  render();
  find.describe();
}

function refreshAvailableNumbers() {
  picker.setAvailable(isFinding() ? painting.numbers : null);
}

function showPanels(next) {
  mode = next;
  document.body.dataset.mode = mode;
  for (const button of modeButtons) button.setAttribute("aria-checked", String(button.dataset.pageMode === mode));
  findPanel.hidden = mode !== "find";
  editPanel.hidden = mode !== "edit";
}

async function selectMode(next) {
  showPanels(next);
  history.replaceState(null, "", next === "edit" ? "#edit" : location.pathname);
  find.leave();
  edit?.leave();
  if (next === "edit") await openEdit();
  if (mode !== next) return;
  if (isFinding()) zoom.fit();
  zoom.sizeBoard();
  refreshAvailableNumbers();
  render();
  find.describe();
}

for (const button of modeButtons) button.addEventListener("click", () => selectMode(button.dataset.pageMode));
addEventListener("hashchange", () => selectMode(location.hash === "#edit" ? "edit" : "find"));
showMissing.addEventListener("change", render);
selectMode(mode);
