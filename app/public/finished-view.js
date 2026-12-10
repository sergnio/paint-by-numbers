let photo = null;
let finished = null;
let showingFinished = false;

export function shownPicture() {
  return showingFinished ? finished : photo;
}

export function setUpFinishedSwitch({ frame, onChange }) {
  photo = frame.querySelector(".photo");
  finished = frame.querySelector(".finished");
  const bar = document.createElement("div");
  bar.className = "view-bar";
  const group = document.createElement("div");
  group.className = "segmented";
  group.role = "radiogroup";
  group.ariaLabel = "Picture";
  const buttons = ["My canvas", "Finished picture"].map((label, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.role = "radio";
    button.textContent = label;
    button.addEventListener("click", () => select(i === 1));
    return button;
  });
  const select = (isFinished) => {
    showingFinished = isFinished;
    buttons.forEach((button, i) => button.setAttribute("aria-checked", String(i === Number(isFinished))));
    frame.classList.toggle("showing-finished", isFinished);
    onChange();
  };
  group.append(...buttons);
  bar.append(group, keyHint());
  frame.before(bar);
  select(false);
  addEventListener("keydown", (event) => {
    if (event.key.toLowerCase() !== "o" || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    select(!showingFinished);
  });
}

function keyHint() {
  const hint = document.createElement("p");
  hint.className = "view-hint";
  const kbd = document.createElement("kbd");
  kbd.textContent = "O";
  hint.append("Press ", kbd, " to switch");
  return hint;
}
