const VARIANTS = {
  a: { name: "Switch", setUp: setUpSwitch },
  b: { name: "Hold to peek", setUp: setUpPeek },
  c: { name: "Slider", setUp: setUpSlider },
};
const SLIDER_STEP = 0.05;

const requested = new URLSearchParams(location.search).get("variant");
const variant = requested in VARIANTS ? requested : "a";
let photo = null;
let finished = null;
let showingFinished = false;
let split = 0.5;

export function pictureAt(pointer) {
  if (variant === "c") return pointer.x >= split ? finished : photo;
  return showingFinished ? finished : photo;
}

export function setUpFinishedView({ frame, finished: finishedCanvas, onChange }) {
  photo = frame.querySelector(".photo");
  finished = finishedCanvas;
  addPreviewLinks();
  const bar = document.createElement("div");
  bar.className = "view-bar";
  frame.before(bar);
  VARIANTS[variant].setUp({ frame, bar, onChange });
}

function addPreviewLinks() {
  const nav = document.createElement("nav");
  nav.className = "variants";
  nav.setAttribute("aria-label", "Design preview");
  nav.append("Preview:");
  for (const [key, { name }] of Object.entries(VARIANTS)) {
    const link = document.createElement("a");
    link.href = `?variant=${key}`;
    link.textContent = `${key.toUpperCase()} ${name}`;
    if (key === variant) link.setAttribute("aria-current", "page");
    nav.append(link);
  }
  document.querySelector("header").append(nav);
}

function showFinished(show, frame, onChange) {
  showingFinished = show;
  frame.classList.toggle("showing-finished", show);
  onChange();
}

function typingIntoField(event) {
  return event.metaKey || event.ctrlKey || event.altKey || event.target.closest?.("input, textarea");
}

function setUpSwitch({ frame, bar, onChange }) {
  const group = document.createElement("div");
  group.className = "segmented";
  group.role = "radiogroup";
  group.ariaLabel = "Picture";
  const buttons = [
    ["My canvas", false],
    ["Finished picture", true],
  ].map(([label, isFinished]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.role = "radio";
    button.textContent = label;
    button.addEventListener("click", () => select(isFinished));
    return button;
  });
  const select = (isFinished) => {
    buttons.forEach((button, i) => button.setAttribute("aria-checked", String(i === Number(isFinished))));
    showFinished(isFinished, frame, onChange);
  };
  group.append(...buttons);
  bar.append(group, keyHint("Press", "O", "to switch"));
  select(false);
  addEventListener("keydown", (event) => {
    if (event.key.toLowerCase() !== "o" || event.repeat || typingIntoField(event)) return;
    select(!showingFinished);
  });
}

function setUpPeek({ frame, bar, onChange }) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "peek";
  button.textContent = "Hold to see the finished picture";
  const badge = document.createElement("span");
  badge.className = "badge";
  badge.textContent = "Finished picture";
  frame.append(badge);
  const peek = (show) => {
    if (show === showingFinished) return;
    button.classList.toggle("held", show);
    showFinished(show, frame, onChange);
  };
  button.addEventListener("pointerdown", (event) => {
    button.setPointerCapture(event.pointerId);
    peek(true);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) button.addEventListener(type, () => peek(false));
  button.addEventListener("contextmenu", (event) => event.preventDefault());
  bar.append(button, keyHint("or hold", "Space", ""));
  // Space would also press whichever number button has focus, so take it over completely.
  addEventListener("keydown", (event) => {
    if (event.key !== " " || typingIntoField(event)) return;
    event.preventDefault();
    peek(true);
  });
  addEventListener("keyup", (event) => {
    if (event.key !== " ") return;
    event.preventDefault();
    peek(false);
  });
  addEventListener("blur", () => peek(false));
}

function setUpSlider({ frame, bar, onChange }) {
  frame.classList.add("comparing");
  const handle = document.createElement("div");
  handle.className = "divider";
  handle.role = "slider";
  handle.tabIndex = 0;
  handle.ariaLabel = "Split between my canvas and the finished picture";
  handle.ariaValueMin = "0";
  handle.ariaValueMax = "100";
  const left = document.createElement("span");
  left.className = "badge left";
  left.textContent = "My canvas";
  const right = document.createElement("span");
  right.className = "badge";
  right.textContent = "Finished";
  frame.append(handle, left, right);
  const hint = document.createElement("p");
  hint.className = "view-hint";
  hint.textContent = "Drag the line to compare. The zoom box shows whichever side the pointer is on.";
  bar.append(hint);

  const place = (value) => {
    split = Math.min(1, Math.max(0, value));
    const percent = `${(split * 100).toFixed(2)}%`;
    frame.style.setProperty("--split", percent);
    handle.ariaValueNow = String(Math.round(split * 100));
    handle.ariaValueText = `${Math.round(split * 100)}% my canvas`;
    left.hidden = split < 0.15;
    right.hidden = split > 0.85;
    onChange();
  };
  const fromPointer = (event) => {
    const rect = photo.getBoundingClientRect();
    place((event.clientX - rect.left) / rect.width);
  };
  handle.addEventListener("pointerdown", (event) => {
    handle.setPointerCapture(event.pointerId);
    fromPointer(event);
  });
  handle.addEventListener("pointermove", (event) => {
    if (handle.hasPointerCapture(event.pointerId)) fromPointer(event);
  });
  handle.addEventListener("keydown", (event) => {
    const next = { ArrowLeft: split - SLIDER_STEP, ArrowRight: split + SLIDER_STEP, Home: 0, End: 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    place(next);
  });
  place(0.5);
}

function keyHint(before, key, after) {
  const hint = document.createElement("p");
  hint.className = "view-hint";
  const kbd = document.createElement("kbd");
  kbd.textContent = key;
  hint.append(`${before} `, kbd, after && ` ${after}`);
  return hint;
}
