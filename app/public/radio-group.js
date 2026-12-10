const ARROW_STEPS = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

// A button radio group with one tab stop on the checked button, where arrow keys move to and pick the next button.
export function setUpRadioGroup(buttons, onPick) {
  for (const button of buttons) button.addEventListener("click", () => onPick(button));
  buttons[0].parentElement.addEventListener("keydown", (event) => {
    const step = ARROW_STEPS[event.key];
    const enabled = buttons.filter((button) => !button.disabled);
    const at = enabled.indexOf(document.activeElement);
    if (!step || at < 0) return;
    event.preventDefault();
    const next = enabled[(at + step + enabled.length) % enabled.length];
    next.focus();
    next.click();
  });

  return function check(picked) {
    for (const button of buttons) {
      button.setAttribute("aria-checked", String(button === picked));
      button.tabIndex = button === picked ? 0 : -1;
    }
  };
}
