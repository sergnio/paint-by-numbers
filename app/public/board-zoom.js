const MAX_ZOOM = 8;
const BUTTON_ZOOM = 1.5;
const KEY_ZOOM = 1.25;

export function setUpBoardZoom({ scroller, board, aspect, isEnabled }) {
  let zoom = 1;
  let pointer = null;
  let pinchStart = 1;

  function sizeBoard() {
    const style = getComputedStyle(scroller);
    const room = {
      width: scroller.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
      height: scroller.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom),
    };
    board.style.width = `${Math.min(room.width, room.height * aspect) * zoom}px`;
  }

  function scrollerCenter() {
    const rect = scroller.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }

  function setZoom(next, anchor = scrollerCenter()) {
    const before = board.getBoundingClientRect();
    const spot = { x: (anchor.x - before.left) / before.width, y: (anchor.y - before.top) / before.height };
    zoom = Math.min(MAX_ZOOM, Math.max(1, next));
    sizeBoard();
    const after = board.getBoundingClientRect();
    scroller.scrollLeft += after.left + spot.x * after.width - anchor.x;
    scroller.scrollTop += after.top + spot.y * after.height - anchor.y;
  }

  for (const button of document.querySelectorAll("[data-zoom]")) {
    button.addEventListener("click", () => {
      const direction = Number(button.dataset.zoom);
      setZoom(direction === 0 ? 1 : zoom * BUTTON_ZOOM ** direction);
    });
  }

  scroller.addEventListener("pointermove", (event) => (pointer = { x: event.clientX, y: event.clientY }));
  scroller.addEventListener("pointerleave", () => (pointer = null));
  scroller.addEventListener(
    "wheel",
    (event) => {
      if (!isEnabled() || (!event.ctrlKey && !event.metaKey)) return;
      event.preventDefault();
      setZoom(zoom * Math.exp(-event.deltaY * 0.01), { x: event.clientX, y: event.clientY });
    },
    { passive: false },
  );
  // Safari reports trackpad pinches as gesture events instead of ctrl+wheel.
  scroller.addEventListener("gesturestart", (event) => {
    if (!isEnabled()) return;
    event.preventDefault();
    pinchStart = zoom;
  });
  scroller.addEventListener("gesturechange", (event) => {
    if (!isEnabled()) return;
    event.preventDefault();
    setZoom(pinchStart * event.scale, { x: event.clientX, y: event.clientY });
  });
  addEventListener("keydown", (event) => {
    const direction = { "=": 1, "+": 1, "-": -1, _: -1, 0: 0 }[event.key];
    if (!isEnabled() || !pointer || !(event.metaKey || event.ctrlKey) || direction === undefined) return;
    event.preventDefault();
    setZoom(direction === 0 ? 1 : zoom * KEY_ZOOM ** direction, pointer);
  });
  addEventListener("resize", sizeBoard);

  sizeBoard();
  return { fit: () => setZoom(1), sizeBoard };
}
