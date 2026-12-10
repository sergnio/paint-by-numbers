import { setUpRadioGroup } from "./radio-group.js";

export function setUpFinishedSwitch({ buttons, onChange }) {
  let showingFinished = false;
  const checkButton = setUpRadioGroup(buttons, (button) => select(button === buttons[1]));
  const select = (isFinished) => {
    showingFinished = isFinished;
    checkButton(buttons[Number(isFinished)]);
    onChange();
  };
  addEventListener("keydown", (event) => {
    if (event.key.toLowerCase() !== "o" || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target instanceof HTMLInputElement) return;
    const focusWasInSwitch = buttons.includes(document.activeElement);
    select(!showingFinished);
    if (focusWasInSwitch) buttons[Number(showingFinished)].focus();
  });
  checkButton(buttons[0]);
  return { isShowing: () => showingFinished };
}
