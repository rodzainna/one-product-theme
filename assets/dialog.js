/**
 * Opens the <dialog> named by a [data-dialog-open] button or link as a modal, closes it from its
 * [data-dialog-close] button, and from a click outside when it has data-close-outside.
 * The browser handles Esc, the focus trap and returning focus to the opener.
 */
const root = document.documentElement;

// Measured while the scrollbar is still there, so the locked page can keep its width.
const measureScrollbar = () => {
  if (document.querySelector("dialog:modal")) return;
  root.style.setProperty(
    "--scrollbar-width",
    `${innerWidth - root.clientWidth}px`,
  );
};

const isOutside = (dialog, event) => {
  const box = dialog.getBoundingClientRect();
  return (
    event.clientX < box.left ||
    event.clientX > box.right ||
    event.clientY < box.top ||
    event.clientY > box.bottom
  );
};

// Press and release must both land outside, so dragging out while selecting text doesn't close it.
let pressedOutside = null;

const onPointerDown = (event) => {
  const dialog = event.target.closest?.("dialog[open][data-close-outside]");
  // While it is still sliding in, "outside" its box isn't where the person sees it.
  pressedOutside =
    dialog &&
    event.target === dialog &&
    !dialog.getAnimations().length &&
    isOutside(dialog, event)
      ? dialog
      : null;
};

/** Opens a <dialog> as a modal, keeping the page's width while its scrollbar is hidden. */
export const openDialog = (dialog) => {
  if (!dialog) return;
  dialog.removeAttribute("data-closing");
  if (dialog.open) return;
  measureScrollbar();
  dialog.showModal();
};

// The latest close of each dialog, so one that was reopened over can't end the next early.
const closes = new WeakMap();

/** Closes a <dialog> once its closing transition has run, or at once when there is none. */
export const closeDialog = (dialog) => {
  if (!dialog?.open || dialog.hasAttribute("data-closing")) return;
  dialog.setAttribute("data-closing", "");
  const close = Symbol();
  closes.set(dialog, close);
  const finish = () => {
    // Opened again in the meantime.
    if (!dialog.hasAttribute("data-closing") || closes.get(dialog) !== close)
      return;
    dialog.close();
    dialog.removeAttribute("data-closing");
  };
  const running = dialog.getAnimations().map(({ finished }) => finished);
  if (running.length) Promise.allSettled(running).then(finish);
  else finish();
};

// Esc leaves the same way. When the browser won't let it be cancelled, the dialog just closes.
const onCancel = (event) => {
  if (!event.cancelable || !event.target.matches?.("dialog.dialog")) return;
  event.preventDefault();
  closeDialog(event.target);
};

const onClick = (event) => {
  const opener = event.target.closest("[data-dialog-open]");
  if (opener) {
    const dialog = document.getElementById(opener.dataset.dialogOpen);
    // A link opens its dialog on a plain click, and goes to its page when there's no dialog
    // (the script is missing) or for a click meant to open a new tab.
    const newTab =
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey;
    if (!dialog || (opener.matches("a[href]") && newTab)) return;
    event.preventDefault();
    openDialog(dialog);
    return;
  }
  const closer = event.target.closest("[data-dialog-close]");
  if (closer) {
    closeDialog(closer.closest("dialog"));
    return;
  }
  if (
    pressedOutside &&
    event.target === pressedOutside &&
    isOutside(pressedOutside, event)
  ) {
    closeDialog(pressedOutside);
  }
  pressedOutside = null;
};

// A module runs once per page, however many dialogs load it.
document.addEventListener("pointerdown", onPointerDown);
document.addEventListener("click", onClick);
// cancel doesn't bubble.
document.addEventListener("cancel", onCancel, true);
