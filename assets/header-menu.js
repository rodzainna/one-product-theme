/**
 * Opens and closes the header menu's sub-menus. A button with aria-expanded shows or hides its
 * panel. In the header row a panel also opens on mouse hover (data-hover) and closes when the
 * mouse leaves, unless a click or the keyboard has taken it over; it closes on Esc (focus returns
 * to its button), when focus leaves it, and on a click outside. In the phone drawer the lists
 * expand in place, a parent's row opens its list instead of its page, and a link closes the drawer.
 *
 * The page holds one menu. On phones it is moved into the drawer and its list switches from
 * menu--bar to menu--drawer; on wider screens it goes back to the header row.
 */
import { closeDialog } from "dialog";

const ITEM = ".menu--bar [data-submenu]";
const OPEN = ".menu--bar .menu__toggle[aria-expanded='true']";
// A moment's grace, so a pointer cutting a corner on its way down to the panel keeps it open.
const LEAVE_DELAY = 200;
const leaving = new WeakMap();
let switching;

const toggleOf = (item) => item.querySelector(":scope > .menu__toggle");
const isOpen = (toggle) => toggle.getAttribute("aria-expanded") === "true";
const setOpen = (toggle, open) =>
  toggle.setAttribute("aria-expanded", String(open));

const close = (item) => {
  setOpen(toggleOf(item), false);
  item.removeAttribute("data-hover");
};

const closeBar = (except = null, { keepFocused = false } = {}) => {
  for (const toggle of document.querySelectorAll(OPEN)) {
    const item = toggle.closest("[data-submenu]");
    if (item === except) continue;
    if (keepFocused && item.contains(document.activeElement)) continue;
    close(item);
  }
};

document.addEventListener("click", (event) => {
  const parent = event.target.closest(
    ".menu--drawer [data-submenu] > .menu__link",
  );
  const toggle = parent
    ? toggleOf(parent.parentElement)
    : event.target.closest(".menu__toggle");
  if (toggle) {
    const item = toggle.closest("[data-submenu]");
    if (toggle.closest(".menu--bar")) closeBar(item);
    // A click on a panel the mouse just opened keeps it open instead of closing it again.
    if (item.hasAttribute("data-hover")) item.removeAttribute("data-hover");
    else if (isOpen(toggle)) close(item);
    else setOpen(toggle, true);
    return;
  }
  if (!event.target.closest(ITEM)) closeBar();
  const link = event.target.closest(".menu--drawer a[href]");
  // Opening a link in another tab or window leaves the page, and the drawer, as it is.
  const staysHere =
    !link?.target &&
    event.button === 0 &&
    !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
  if (!link || !staysHere) return;
  const dialog = link.closest("dialog");
  // A jump within the page needs the drawer gone first, or closing it takes the focus back.
  const jumps =
    link.hash && link.href.split("#")[0] === location.href.split("#")[0];
  if (jumps) dialog.close();
  else closeDialog(dialog);
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  const open = document.querySelector(OPEN);
  if (!open) return;
  const hadFocus = open
    .closest("[data-submenu]")
    .contains(document.activeElement);
  closeBar();
  if (hadFocus) open.focus();
});

// Tabbing out of an open panel closes it. A null relatedTarget is a click on something that can't take focus.
document.addEventListener("focusout", (event) => {
  const item = event.target.closest?.(ITEM);
  if (!item || !event.relatedTarget || item.contains(event.relatedTarget))
    return;
  close(item);
});

// Keyboard focus takes a hover-opened panel over; a click's focus must not, or its click would close it.
document.addEventListener("focusin", (event) => {
  if (event.target.matches(":focus-visible")) {
    event.target.closest(ITEM)?.removeAttribute("data-hover");
  }
});

// Mouse only: touch has the button, and a hover that lingers after a tap would hold the panel open.
document.addEventListener("pointerover", (event) => {
  if (event.pointerType !== "mouse") return;
  const item = event.target.closest(ITEM);
  if (!item || item.contains(event.relatedTarget)) return;
  clearTimeout(leaving.get(item));
  const open = () => {
    // A panel the keyboard is inside stays, so a drifting mouse can't take focus away from it.
    closeBar(item, { keepFocused: true });
    if (isOpen(toggleOf(item))) return;
    setOpen(toggleOf(item), true);
    item.setAttribute("data-hover", "");
  };
  // With another panel open, the pointer may only be passing over on its way down to it.
  const other = document.querySelector(OPEN);
  if (other && !item.contains(other)) switching = setTimeout(open, LEAVE_DELAY);
  else open();
});

document.addEventListener("pointerout", (event) => {
  if (event.pointerType !== "mouse") return;
  const item = event.target.closest(ITEM);
  if (!item || item.contains(event.relatedTarget)) return;
  clearTimeout(switching);
  // Opened by a click or the keyboard: it stays until Esc, Tab or a click outside.
  if (!item.hasAttribute("data-hover")) return;
  leaving.set(
    item,
    setTimeout(() => {
      if (item.hasAttribute("data-hover")) close(item);
    }, LEAVE_DELAY),
  );
});

// Where the phone drawer starts: under the announcement bar while that is on screen.
const measureMenuTop = () => {
  const bottoms = Array.from(
    document.querySelectorAll(".announcement"),
    (bar) => bar.getBoundingClientRect().bottom,
  );
  document
    .getElementById("MenuDrawer")
    ?.style.setProperty("--menu-top", `${Math.max(0, ...bottoms)}px`);
};

// Measured as the menu button is pressed, before assets/dialog.js opens the drawer.
document.addEventListener(
  "click",
  (event) => {
    if (event.target.closest?.("[data-dialog-open='MenuDrawer']"))
      measureMenuTop();
  },
  true,
);
// Turning the phone can rewrap the bar while the drawer is open.
addEventListener("resize", () => {
  if (document.getElementById("MenuDrawer")?.open) measureMenuTop();
});

export const placeMenu = (phone) => {
  const nav = document.querySelector("[data-menu-nav]");
  const slot = document.querySelector("[data-menu-slot]");
  const home = document.querySelector("[data-menu-home]");
  const target = phone ? slot : home;
  if (!nav || !target || nav.parentElement === target) return;
  for (const toggle of nav.querySelectorAll(".menu__toggle")) {
    setOpen(toggle, false);
    toggle.closest("[data-submenu]").removeAttribute("data-hover");
  }
  const list = nav.querySelector(".menu");
  list.classList.toggle("menu--bar", !phone);
  list.classList.toggle("menu--drawer", phone);
  // Without its address a parent is plain text in the drawer, not a link that goes nowhere.
  for (const link of list.querySelectorAll("[data-submenu] > .menu__link")) {
    if (phone && link.hasAttribute("href")) {
      link.dataset.href = link.getAttribute("href");
      link.removeAttribute("href");
    } else if (!phone && link.dataset.href !== undefined) {
      link.setAttribute("href", link.dataset.href);
      delete link.dataset.href;
    }
  }
  target.append(nav);
};

// The drawer is for phones; widening the window to the header row closes it.
const phone = matchMedia("(max-width: 899.98px)");
phone.addEventListener("change", ({ matches }) => {
  // Moving a node drops focus from it, so a link that had it gets it back.
  const nav = document.querySelector("[data-menu-nav]");
  const focused = nav?.contains(document.activeElement)
    ? document.activeElement
    : null;
  if (!matches) document.getElementById("MenuDrawer")?.close();
  placeMenu(matches);
  // A closed drawer can't hold focus, so on a phone it goes to the menu button.
  if (focused) {
    const button = document.querySelector("[data-dialog-open='MenuDrawer']");
    (matches ? button : focused).focus();
  }
});
// The theme editor swaps in a fresh header, which starts in the header row.
document.addEventListener("shopify:section:load", ({ target }) => {
  if (target.querySelector?.("[data-menu-nav]")) placeMenu(phone.matches);
});
placeMenu(phone.matches);
