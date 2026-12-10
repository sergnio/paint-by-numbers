const MAX_NUMBER = 23;

export function setUpNumberPicker(grid, onChange) {
  let selected = null;
  for (let number = 1; number <= MAX_NUMBER; number++) {
    const button = document.createElement("button");
    button.type = "button";
    button.role = "radio";
    button.dataset.number = number;
    button.textContent = number;
    button.addEventListener("click", () => {
      selected = selected === number ? null : number;
      refresh();
      onChange(selected);
    });
    grid.append(button);
  }

  function refresh() {
    const buttons = [...grid.children];
    const focusable = buttons.find((b) => Number(b.dataset.number) === selected) ?? buttons.find((b) => !b.disabled);
    for (const button of buttons) {
      button.setAttribute("aria-checked", String(Number(button.dataset.number) === selected));
      button.tabIndex = button === focusable ? 0 : -1;
    }
  }

  grid.addEventListener("keydown", (event) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const enabled = [...grid.children].filter((b) => !b.disabled);
    const next = enabled[(enabled.indexOf(document.activeElement) + step + enabled.length) % enabled.length];
    next.focus();
    next.click();
  });

  refresh();
  return {
    get selected() {
      return selected;
    },
    // Numbers outside `available` are greyed out; null makes every number pickable.
    setAvailable(available) {
      for (const button of grid.children) button.disabled = available !== null && !available.has(Number(button.dataset.number));
      const selectedGone = selected !== null && available !== null && !available.has(selected);
      if (selectedGone) selected = null;
      refresh();
      if (selectedGone) onChange(selected);
    },
  };
}
