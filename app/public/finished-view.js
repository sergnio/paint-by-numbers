export function setUpFinishedSwitch({ buttons, onChange }) {
  let showingFinished = false;
  const select = (isFinished) => {
    showingFinished = isFinished;
    buttons.forEach((button, i) => button.setAttribute("aria-checked", String(i === Number(isFinished))));
    onChange();
  };
  buttons.forEach((button, i) => button.addEventListener("click", () => select(i === 1)));
  addEventListener("keydown", (event) => {
    if (event.key.toLowerCase() !== "o" || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target instanceof HTMLInputElement) return;
    select(!showingFinished);
  });
  buttons[0].setAttribute("aria-checked", "true");
  return { isShowing: () => showingFinished };
}
