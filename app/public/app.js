import { setUpBoardZoom } from "./board-zoom.js";
import { loadHandNumbers, setUpEditMode } from "./edit-mode.js";
import { setUpFindMode } from "./find-mode.js";
import { setUpFinishedSwitch } from "./finished-view.js";
import { setUpNumberPicker } from "./number-picker.js";
import { loadPainting, refreshLabels } from "./painting.js";
import { createPictureRenderer } from "./picture-layers.js";
import { setUpRadioGroup } from "./radio-group.js";

const board = document.querySelector(".board");
const photo = board.querySelector(".photo");
const modeButtons = [...document.querySelectorAll("[data-page-mode]")];
const checkModeButton = setUpRadioGroup(modeButtons, (button) => selectMode(button.dataset.pageMode));
const findPanel = document.querySelector(".find-panel");
const editPanel = document.querySelector(".edit-panel");
const showMissing = document.querySelector(".show-missing");
const editStatus = document.querySelector(".edit-status");

let mode = null;
showPanels(location.hash === "#edit" ? "edit" : "find");

// Edit mode loads its saved hand edits only when first opened, so Find starts as fast as it can.
let handNumbersRequest = mode === "edit" ? loadHandNumbers() : null;
const { painting, picture } = await loadPicture();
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

function takeHandNumbersRequest() {
  const request = handNumbersRequest ?? loadHandNumbers();
  handNumbersRequest = null;
  return request;
}

function openEdit() {
  // Another tab may have saved since this page loaded, so the label map is rechecked alongside the saved edits.
  editLoading ??= Promise.all([takeHandNumbersRequest(), refreshLabels(painting)]).then(([saved, labelsChanged]) => {
    if (labelsChanged) onLabelsChanged();
    edit = setUpEditMode({ painting, picker, board, saved, isActive: () => !isFinding(), onLabelsChanged });
  }).catch((error) => {
    editLoading = null;
    throw error;
  });
  return editLoading;
}

async function loadPicture() {
  try {
    const painting = await loadPainting();
    return { painting, picture: createPictureRenderer(photo, painting, { onRestored: render }) };
  } catch (error) {
    for (const status of document.querySelectorAll(".status")) {
      status.textContent = `The picture could not be shown. ${error.message}`;
      status.classList.add("failed");
      status.setAttribute("role", "alert");
    }
    document.body.dataset.failed = "";
    console.error(error);
    // Never settles, so the rest of the page, which needs the picture, does not start.
    return new Promise(() => {});
  }
}

function showEditFailure(message) {
  editStatus.classList.toggle("failed", message !== null);
  if (message === null) editStatus.removeAttribute("role");
  else {
    editStatus.setAttribute("role", "alert");
    editStatus.textContent = message;
  }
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
  checkModeButton(modeButtons.find((button) => button.dataset.pageMode === mode));
  findPanel.hidden = mode !== "find";
  editPanel.hidden = mode !== "edit";
}

async function selectMode(next) {
  const leaving = next !== mode;
  showPanels(next);
  history.replaceState(null, "", next === "edit" ? "#edit" : location.pathname);
  if (leaving) {
    find.leave();
    edit?.leave();
  }
  if (next === "edit" && !edit) {
    showEditFailure(null);
    editStatus.textContent = "Loading canvas…";
    try {
      await openEdit();
    } catch (error) {
      console.error(error);
      if (mode === "edit") showEditFailure(`Edit could not load. ${error.message} Press Edit to try again.`);
      return;
    }
  }
  if (mode !== next) return;
  if (isFinding()) zoom.fit();
  zoom.sizeBoard();
  refreshAvailableNumbers();
  render();
  find.describe();
}

addEventListener("hashchange", () => selectMode(location.hash === "#edit" ? "edit" : "find"));
showMissing.addEventListener("change", render);
selectMode(mode);
