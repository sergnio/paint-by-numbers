let showingFinished = false;

export function shownPicture(board) {
  return board.querySelector(showingFinished ? ".finished" : ".photo");
}

export function setUpFinishedSwitch({ board, buttons, onChange }) {
  const select = (isFinished) => {
    showingFinished = isFinished;
    buttons.forEach((button, i) => button.setAttribute("aria-checked", String(i === Number(isFinished))));
    board.classList.toggle("showing-finished", isFinished);
    onChange();
  };
  buttons.forEach((button, i) => button.addEventListener("click", () => select(i === 1)));
  addEventListener("keydown", (event) => {
    if (event.key.toLowerCase() !== "o" || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target instanceof HTMLInputElement) return;
    select(!showingFinished);
  });
  select(false);
}
