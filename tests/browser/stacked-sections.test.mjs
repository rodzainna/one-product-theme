import { afterEach, beforeEach, expect, test } from "vitest";
import { page, userEvent } from "vitest/browser";
import { stackSections } from "../../assets/stacked-sections.js";
import criticalCss from "../../assets/critical.css?raw";

let cleanup;
let storage;

// The marker styles live in critical.css, which the test page doesn't load.
const markerStyles = `<style>.snap-marker { position: absolute; inset-inline-start: 0; width: 1px; visibility: hidden; }</style>`;

// sticky: pin sections as critical.css does; footer: page content after main; above: the header group before it.
const render = (sections, { sticky = false, footer = 0, above = 0 } = {}) => {
  const pinned = sticky
    ? `<style>.shopify-section { position: sticky; top: var(--stick-top, 0); margin-block-end: var(--hold, 0); background: white; }</style>`
    : "";
  document.body.innerHTML = `${markerStyles}${pinned}<div style="height:${above}px"></div><main id="MainContent" style="position:relative">${sections
    .map(
      ({ height, full = true, id = "", empty = false }) =>
        `<div class="shopify-section" style="height:${height}px"><div ${full ? 'class="section-full"' : ""} ${id ? `id="${id}"` : ""} ${empty ? "data-empty" : ""}>x</div></div>`,
    )
    .join(
      "",
    )}</main><div style="height:${footer}px"></div><a id="jump" href="#two" style="position:fixed;top:0;left:0">jump</a>`;
  storage = new Map();
  cleanup = stackSections({
    storage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
  });
};

const markers = () => [...document.querySelectorAll(".snap-marker")];
const sections = () => [...document.querySelectorAll(".shopify-section")];
const nextFrame = () => new Promise((done) => requestAnimationFrame(done));

beforeEach(async () => {
  await page.viewport(1366, 800);
});

afterEach(() => {
  cleanup?.();
  document.documentElement.style.removeProperty("--header-offset");
  document.body.innerHTML = "";
  // WebKit allows 100 history changes per 10 seconds across the whole run, so only reset what a test changed.
  if (location.hash || history.state !== null) {
    history.replaceState(null, "", location.pathname + location.search);
  }
  scrollTo(0, 0);
});

// Reports whether the module took the click, then stops the test page from navigating.
const click = (link, init = {}) => {
  let taken;
  addEventListener(
    "click",
    (event) => {
      taken = event.defaultPrevented;
      event.preventDefault();
    },
    { once: true },
  );
  link.dispatchEvent(
    new MouseEvent("click", { bubbles: true, cancelable: true, ...init }),
  );
  return taken;
};

test("adds a marker per section, at its natural place", () => {
  render([{ height: 800 }, { height: 800 }, { height: 50, full: false }]);
  expect(markers().map((m) => [m.style.top, m.style.height])).toEqual([
    ["0px", "800px"],
    ["800px", "800px"],
    ["1600px", "50px"],
  ]);
});

test("marks the first marker and short sections", () => {
  render([{ height: 800 }, { height: 50, full: false }, { height: 800 }]);
  expect(markers().map((m) => m.className)).toEqual([
    "snap-marker snap-marker--first",
    "snap-marker snap-marker--end",
    "snap-marker",
  ]);
});

test("a tall section sticks by its bottom edge", () => {
  render([{ height: 800 }, { height: 1800 }]);
  const stickTops = sections().map((s) =>
    s.style.getPropertyValue("--stick-top"),
  );
  expect(stickTops).toEqual(["0px", `${innerHeight - 1800}px`]);
});

test("sections pin below a sticky header, and a tall one by its bottom edge", () => {
  document.documentElement.style.setProperty("--header-offset", "80px");
  render([{ height: 720 }, { height: 1800 }]);
  expect(
    sections().map((s) => s.style.getPropertyValue("--stick-top")),
  ).toEqual(["80px", `${innerHeight - 1800}px`]);
});

test("an anchor link rests its section below a sticky header", async () => {
  document.documentElement.style.setProperty("--header-offset", "80px");
  render([{ height: 720 }, { height: 720, id: "two" }, { height: 720 }]);
  await userEvent.click(page.getByRole("link", { name: "jump" }));
  await expect.poll(() => Math.round(scrollY)).toBe(640);
});

test("a section almost as tall as the screen rests below a sticky header, not by its end", async () => {
  document.documentElement.style.setProperty("--header-offset", "80px");
  render([
    { height: 720 },
    { height: 720 },
    { height: 750, full: false, id: "two" },
    { height: 720 },
  ]);
  expect(markers()[2].className).not.toContain("snap-marker--end");
  await userEvent.click(page.getByRole("link", { name: "jump" }));
  await expect.poll(() => Math.round(scrollY)).toBe(1440 - 80);
});

test("a short section still rests by its end under a sticky header", async () => {
  document.documentElement.style.setProperty("--header-offset", "80px");
  render([
    { height: 720 },
    { height: 720 },
    { height: 300, full: false, id: "two" },
    { height: 720 },
  ]);
  expect(markers()[2].className).toContain("snap-marker--end");
  await userEvent.click(page.getByRole("link", { name: "jump" }));
  await expect.poll(() => Math.round(scrollY)).toBe(1440 - (800 - 300));
});

test("an anchor to the first section rests at the very top of the page", async () => {
  document.documentElement.style.setProperty("--header-offset", "80px");
  render([{ height: 720, id: "two" }, { height: 720 }, { height: 720 }], {
    above: 120,
  });
  scrollTo(0, 640);
  await userEvent.click(page.getByRole("link", { name: "jump" }));
  await expect.poll(() => Math.round(scrollY)).toBe(0);
});

test("snapping starts after the markers are placed", async () => {
  render([{ height: 800 }]);
  expect(document.documentElement.classList.contains("stack-ready")).toBe(
    false,
  );
  await nextFrame();
  expect(document.documentElement.classList.contains("stack-ready")).toBe(true);
});

test("cleanup before the first frame leaves snapping off", async () => {
  render([{ height: 800 }]);
  cleanup();
  cleanup = null;
  await nextFrame();
  expect(document.documentElement.classList.contains("stack-ready")).toBe(
    false,
  );
});

test("an anchor link to a section replaces the browser's own jump", () => {
  render([{ height: 800 }, { height: 800, id: "two" }]);
  expect(click(document.querySelector("#jump"))).toBe(true);
});

test("leaves modified clicks and other pages' links to the browser", () => {
  render([{ height: 800 }, { height: 800, id: "two" }]);
  const link = document.querySelector("#jump");
  expect(click(link, { metaKey: true })).toBe(false);
  link.target = "_blank";
  expect(click(link)).toBe(false);
  link.removeAttribute("target");
  link.href = "?variant=1#two";
  expect(click(link)).toBe(false);
});

test("Back after an anchor link returns to the section it left", async () => {
  render([{ height: 800 }, { height: 800 }, { height: 800, id: "two" }]);
  scrollTo({ top: 800, behavior: "instant" });
  await userEvent.click(page.getByRole("link", { name: "jump" }));
  await expect.poll(() => Math.round(scrollY)).toBe(1600);
  history.back();
  await expect.poll(() => Math.round(scrollY)).toBe(800);
});

test("ignores a malformed hash", () => {
  history.replaceState(null, "", "#%E0%A4%A");
  expect(() => render([{ height: 800 }])).not.toThrow();
});

test("follows a section's height change", async () => {
  render([{ height: 800 }, { height: 800 }, { height: 800 }]);
  sections()[0].style.height = "900px";
  await expect.poll(() => markers()[1].style.top).toBe("900px");
});

test("an anchor link scrolls to its section's marker and moves focus", async () => {
  render([{ height: 800 }, { height: 800, id: "two" }, { height: 800 }]);
  await userEvent.click(page.getByRole("link", { name: "jump" }));
  await expect.poll(() => Math.round(scrollY)).toBe(800);
  expect(document.activeElement.id).toBe("two");
  expect(location.hash).toBe("#two");
});

test("selecting a section in the theme editor scrolls to it", async () => {
  render([{ height: 800 }, { height: 800 }, { height: 800 }]);
  sections()[2].dispatchEvent(
    new CustomEvent("shopify:section:select", { bubbles: true }),
  );
  expect(Math.round(scrollY)).toBe(1600);
});

test("selecting a block that is already on screen doesn't scroll", async () => {
  render([{ height: 800 }, { height: 800 }, { height: 800 }], { sticky: true });
  const block = document.createElement("div");
  block.style.cssText = "position:absolute;top:100px;height:100px;width:100px";
  sections()[1].append(block);
  scrollTo({ top: 750, behavior: "instant" });
  block.dispatchEvent(
    new CustomEvent("shopify:block:select", { bubbles: true }),
  );
  expect(Math.round(scrollY)).toBe(750);
});

test("selecting a block under the sections covering it scrolls to it", async () => {
  render([{ height: 800 }, { height: 800 }, { height: 800 }], { sticky: true });
  const block = document.createElement("div");
  block.style.cssText = "position:absolute;top:100px;height:100px;width:100px";
  sections()[0].append(block);
  scrollTo({ top: 1600, behavior: "instant" });
  block.dispatchEvent(
    new CustomEvent("shopify:block:select", { bubbles: true }),
  );
  expect(Math.round(scrollY)).toBe(0);
});

test("selecting a block that a section is sliding over scrolls to it", async () => {
  render([{ height: 800 }, { height: 800 }, { height: 800 }], { sticky: true });
  const block = document.createElement("div");
  block.style.cssText = "position:absolute;top:600px;height:150px;width:100px";
  sections()[1].append(block);
  // Section 2 now covers the bottom of the block but not its centre.
  scrollTo({ top: 800 + 100, behavior: "instant" });
  block.dispatchEvent(
    new CustomEvent("shopify:block:select", { bubbles: true }),
  );
  expect(Math.round(scrollY)).toBe(800);
});

test("selecting a hidden block scrolls to its section", async () => {
  render([{ height: 800 }, { height: 800 }, { height: 800 }], { sticky: true });
  const block = document.createElement("div");
  block.style.display = "none";
  sections()[1].append(block);
  scrollTo({ top: 1000, behavior: "instant" });
  block.dispatchEvent(
    new CustomEvent("shopify:block:select", { bubbles: true }),
  );
  expect(Math.round(scrollY)).toBe(800);
});

test("rebuilds when the theme editor re-renders a section", () => {
  render([{ height: 800 }, { height: 800 }]);
  const fresh = sections()[1].cloneNode(true);
  fresh.style.height = "500px";
  sections()[1].replaceWith(fresh);
  fresh.dispatchEvent(
    new CustomEvent("shopify:section:load", { bubbles: true }),
  );
  expect(markers().map((m) => m.style.height)).toEqual(["800px", "500px"]);
});

test("drops a section the theme editor is deleting", () => {
  render([{ height: 800 }, { height: 800 }, { height: 800 }]);
  sections()[1].dispatchEvent(
    new CustomEvent("shopify:section:unload", { bubbles: true }),
  );
  expect(markers().map((m) => m.style.top)).toEqual(["0px", "800px"]);
});

test("a deleted current section stops being marked current", () => {
  render([{ height: 800 }, { height: 800 }]);
  sections()[0].dispatchEvent(
    new CustomEvent("shopify:section:unload", { bubbles: true }),
  );
  expect(sections().map((s) => s.hasAttribute("data-current"))).toEqual([
    false,
    true,
  ]);
});

test("remembers the current section when the page is hidden", () => {
  render([{ height: 800 }, { height: 800 }, { height: 800 }]);
  scrollTo({ top: 1600, behavior: "instant" });
  dispatchEvent(new PageTransitionEvent("pagehide"));
  expect([...storage.values()]).toEqual(["2"]);
});

test("cleanup removes the markers and listeners", async () => {
  render([{ height: 800 }, { height: 800, id: "two" }]);
  cleanup();
  cleanup = null;
  expect(markers()).toHaveLength(0);
  expect(click(document.querySelector("#jump"))).toBe(false);
});

test("an anchor to a short section lands with its bottom at the bottom of the screen", async () => {
  render([
    { height: 800 },
    { height: 800 },
    { height: 300, full: false, id: "two" },
    { height: 800 },
  ]);
  await userEvent.click(page.getByRole("link", { name: "jump" }));
  await expect.poll(() => Math.round(scrollY)).toBe(1100);
});

test("clicking the link for the current hash adds no history entry", async () => {
  render([{ height: 800 }, { height: 800, id: "two" }]);
  const link = page.getByRole("link", { name: "jump" });
  await userEvent.click(link);
  const length = history.length;
  await userEvent.click(link);
  expect(history.length).toBe(length);
});

test("remembers the last section when the footer fills the middle of the screen", () => {
  render([{ height: 800 }, { height: 800 }], { footer: 1000 });
  scrollTo({ top: 1800, behavior: "instant" });
  dispatchEvent(new PageTransitionEvent("pagehide"));
  expect([...storage.values()]).toEqual(["1"]);
});

test("focus moving into a covered section brings it back on screen", async () => {
  render([{ height: 800 }, { height: 800 }, { height: 800 }], { sticky: true });
  const button = document.createElement("button");
  button.textContent = "back";
  sections()[0].append(button);
  scrollTo({ top: 1600, behavior: "instant" });
  button.focus();
  await expect.poll(() => Math.round(scrollY)).toBe(0);
});

test("does nothing on phones", async () => {
  await page.viewport(400, 800);
  render([{ height: 800 }, { height: 800 }]);
  dispatchEvent(new PageTransitionEvent("pagehide"));
  expect(markers().map((m) => m.style.top)).toEqual(["", ""]);
  expect(storage.size).toBe(0);
});

test("works when the browser blocks session storage", () => {
  Object.defineProperty(window, "sessionStorage", {
    configurable: true,
    get() {
      throw new DOMException("Blocked", "SecurityError");
    },
  });
  const errors = [];
  const onError = (event) => {
    errors.push(event.error);
    event.preventDefault();
  };
  addEventListener("error", onError);
  try {
    document.body.innerHTML = `<main id="MainContent"><div class="shopify-section"></div></main>`;
    cleanup = stackSections();
    dispatchEvent(new PageTransitionEvent("pagehide"));
  } finally {
    removeEventListener("error", onError);
    delete window.sessionStorage;
  }
  expect(errors).toEqual([]);
});

test("announces the current section as it changes", async () => {
  render([{ height: 800 }, { height: 800 }, { height: 800 }, { height: 800 }]);
  const seen = [];
  document
    .querySelector("main")
    .addEventListener("stacked-sections:change", ({ detail }) =>
      seen.push(detail.index),
    );
  scrollTo({ top: 1600, behavior: "instant" });
  await expect.poll(() => seen).toEqual([2]);
  scrollTo({ top: 1700, behavior: "instant" });
  await nextFrame();
  await nextFrame();
  expect(seen).toEqual([2]);
});

test("re-announces when section heights change without a scroll", async () => {
  render([{ height: 800 }, { height: 800 }, { height: 800 }]);
  const seen = [];
  document
    .querySelector("main")
    .addEventListener("stacked-sections:change", ({ detail }) =>
      seen.push(detail.index),
    );
  sections()[0].style.height = "300px";
  await expect.poll(() => seen).toEqual([1]);
});

test("marks only the current section, and cleanup clears it", async () => {
  render([{ height: 800 }, { height: 800 }, { height: 800 }]);
  const marked = () => sections().map((s) => s.hasAttribute("data-current"));
  expect(marked()).toEqual([true, false, false]);
  scrollTo({ top: 1600, behavior: "instant" });
  await expect.poll(marked).toEqual([false, false, true]);
  cleanup();
  cleanup = null;
  expect(marked()).toEqual([false, false, false]);
});

test("an empty section is never current and is left out of the announcement", async () => {
  render([{ height: 800 }, { height: 0, full: false }, { height: 800 }]);
  const main = document.querySelector("main");
  const seen = [];
  main.addEventListener("stacked-sections:change", ({ detail }) =>
    seen.push([detail.sections.length, detail.index]),
  );
  main.dispatchEvent(new CustomEvent("stacked-sections:request"));
  expect(seen).toEqual([[2, 0]]);
  scrollTo({ top: 300, behavior: "instant" });
  await nextFrame();
  await nextFrame();
  expect(sections().map((s) => s.hasAttribute("data-current"))).toEqual([
    true,
    false,
    false,
  ]);
});

test("announces when an empty section gains content", async () => {
  render([{ height: 800 }, { height: 0, full: false }, { height: 800 }]);
  const seen = [];
  document
    .querySelector("main")
    .addEventListener("stacked-sections:change", ({ detail }) =>
      seen.push(detail.sections.length),
    );
  sections()[1].style.height = "300px";
  await expect.poll(() => seen).toEqual([3]);
});

test("a section that empties out stops being current", async () => {
  render([{ height: 800 }, { height: 800 }, { height: 800 }]);
  scrollTo({ top: 1600, behavior: "instant" });
  await expect
    .poll(() => sections()[2].hasAttribute("data-current"))
    .toBe(true);
  sections()[2].style.height = "0px";
  await expect
    .poll(() => sections()[1].hasAttribute("data-current"))
    .toBe(true);
});

test("an empty first section takes no snap and is never current", () => {
  render([{ height: 0, full: false }, { height: 800 }, { height: 800 }]);
  const has = (name) => markers().map((m) => m.classList.contains(name));
  expect(has("snap-marker--empty")).toEqual([true, false, false]);
  expect(has("snap-marker--first")).toEqual([true, false, false]);
  expect(sections().map((s) => s.hasAttribute("data-current"))).toEqual([
    false,
    true,
    false,
  ]);
});

test("a section flagged empty passes the first marker to the next section", () => {
  render([{ height: 0, full: false, empty: true }, { height: 800 }]);
  const has = (name) => markers().map((m) => m.classList.contains(name));
  expect(has("snap-marker--first")).toEqual([false, true]);
});

test("a short first section after an empty one rests at the top, not by its end", () => {
  render([
    { height: 0, full: false, empty: true },
    { height: 300, full: false },
    { height: 800 },
  ]);
  const has = (name) => markers().map((m) => m.classList.contains(name));
  expect(has("snap-marker--end")).toEqual([false, false, false]);
});

test("an empty short section is not marked to snap by its end", () => {
  render([
    { height: 800 },
    { height: 0, full: false },
    { height: 300, full: false },
  ]);
  const has = (name) => markers().map((m) => m.classList.contains(name));
  expect(has("snap-marker--end")).toEqual([false, false, true]);
});

test("a page of empty sections marks none current", () => {
  render([
    { height: 0, full: false },
    { height: 0, full: false },
  ]);
  expect(sections().some((s) => s.hasAttribute("data-current"))).toBe(false);
});

test("an anchor to an empty section lands where the next section rests", async () => {
  render([
    { height: 800 },
    { height: 800 },
    { height: 0, full: false, id: "two" },
    { height: 300, full: false },
    { height: 800 },
  ]);
  await userEvent.click(page.getByRole("link", { name: "jump" }));
  await expect.poll(() => Math.round(scrollY)).toBe(1100);
});

test("a page of empty sections announces once, with no current section", () => {
  render([
    { height: 0, full: false },
    { height: 0, full: false },
  ]);
  const main = document.querySelector("main");
  const seen = [];
  main.addEventListener("stacked-sections:change", ({ detail }) =>
    seen.push([detail.sections.length, detail.index]),
  );
  main.dispatchEvent(new CustomEvent("stacked-sections:request"));
  expect(seen).toEqual([[0, -1]]);
});

test("a section left empty clears its dot", async () => {
  render([{ height: 800 }, { height: 800 }]);
  const seen = [];
  document
    .querySelector("main")
    .addEventListener("stacked-sections:change", ({ detail }) =>
      seen.push(detail.sections.length),
    );
  sections().forEach((s) => (s.style.height = "0px"));
  await expect.poll(() => seen).toEqual([0]);
});

test("an anchor to an empty section lands on the section after it", async () => {
  render([
    { height: 800 },
    { height: 0, full: false, id: "two" },
    { height: 800 },
  ]);
  scrollTo({ top: 0, behavior: "instant" });
  await userEvent.click(page.getByRole("link", { name: "jump" }));
  await expect.poll(() => Math.round(scrollY)).toBe(800);
});

test("announces again on request", () => {
  render([{ height: 800 }, { height: 800 }]);
  const main = document.querySelector("main");
  const seen = [];
  main.addEventListener("stacked-sections:change", ({ detail }) =>
    seen.push(detail.index),
  );
  main.dispatchEvent(new CustomEvent("stacked-sections:request"));
  expect(seen).toEqual([0]);
});

// Snapping pauses inside a tall section and is back at both of its ends.
const free = () => document.documentElement.classList.contains("snap-free");
const scrollAndSettle = async (top) => {
  scrollTo({ top, behavior: "instant" });
  await nextFrame();
  await nextFrame();
};

test("scrolls freely from a tall section's top until the end of its hold", async () => {
  render([{ height: 800 }, { height: 2000 }, { height: 800 }], {
    sticky: true,
  });
  const seen = [];
  for (const top of [0, 600, 800, 1500, 2390, 2400, 2410, 2800]) {
    await scrollAndSettle(top);
    seen.push([top, free()]);
  }
  expect(seen).toEqual([
    [0, false],
    [600, false],
    [800, true],
    [1500, true],
    [2390, true],
    [2400, true],
    [2410, false],
    [2800, false],
  ]);
});

test("never frees short sections or the first section", async () => {
  render([{ height: 2000 }, { height: 800 }, { height: 300, full: false }]);
  for (const top of [0, 500, 1500, 2000, 2800]) {
    await scrollAndSettle(top);
    expect(free()).toBe(false);
  }
});

test("leaves room for the header over a tall section", async () => {
  document.documentElement.style.setProperty("--header-offset", "100px");
  render([{ height: 800 }, { height: 2000 }, { height: 800 }], {
    sticky: true,
  });
  await scrollAndSettle(600);
  expect(free()).toBe(false);
  await scrollAndSettle(700);
  expect(free()).toBe(true);
  await scrollAndSettle(2400);
  expect(free()).toBe(true);
  await scrollAndSettle(2410);
  expect(free()).toBe(false);
});

test("drops the free scrolling when the module is cleaned up", async () => {
  render([{ height: 800 }, { height: 2000 }, { height: 800 }], {
    sticky: true,
  });
  await scrollAndSettle(1500);
  expect(free()).toBe(true);
  cleanup();
  expect(free()).toBe(false);
});

// A button placed 'offset' px down inside the tall second section, with a link that points at it.
const addDeepTarget = (offset) => {
  const button = document.createElement("button");
  button.id = "deep";
  button.textContent = "deep";
  button.style.cssText = `position:absolute;top:${offset}px;height:40px`;
  sections()[1].append(button);
  const link = document.createElement("a");
  link.href = "#deep";
  link.textContent = "to deep";
  link.style.cssText = "position:fixed;top:0;left:100px";
  document.body.append(link);
  return { button, link };
};

const onScreen = (element) => {
  const { top, bottom, left, width } = element.getBoundingClientRect();
  return (
    top >= 0 &&
    bottom <= innerHeight &&
    document.elementFromPoint(left + width / 2, (top + bottom) / 2) === element
  );
};

test("an anchor link into a tall section lands on its target, not the section's top", async () => {
  render([{ height: 800 }, { height: 2000 }, { height: 800 }], {
    sticky: true,
  });
  const { button, link } = addDeepTarget(1000);
  await userEvent.click(link);
  await expect
    .poll(() => Math.round(button.getBoundingClientRect().top))
    .toBe(0);
  expect(onScreen(button)).toBe(true);
});

test("an anchor link into a tall section keeps the target's scroll margin", async () => {
  render([{ height: 800 }, { height: 2000 }, { height: 800 }], {
    sticky: true,
  });
  const { button, link } = addDeepTarget(1000);
  button.style.scrollMarginTop = "100px";
  await userEvent.click(link);
  await expect
    .poll(() => Math.round(button.getBoundingClientRect().top))
    .toBe(100);
});

test("a scroll margin never scrolls above the tall section's top", async () => {
  render([{ height: 800 }, { height: 2000 }, { height: 800 }], {
    sticky: true,
  });
  const { button, link } = addDeepTarget(50);
  button.style.scrollMarginTop = "300px";
  await userEvent.click(link);
  await expect.poll(() => Math.round(scrollY)).toBe(800);
});

test("opening a URL with a hash into a tall section lands on the target", async () => {
  history.replaceState(null, "", "#deep");
  document.body.innerHTML = "";
  render([{ height: 800 }, { height: 2000 }, { height: 800 }], {
    sticky: true,
  });
  cleanup();
  const button = document.createElement("button");
  button.id = "deep";
  button.style.cssText = "position:absolute;top:1000px;height:40px";
  sections()[1].append(button);
  cleanup = stackSections({ storage: null });
  await expect
    .poll(() => Math.round(button.getBoundingClientRect().top))
    .toBe(0);
});

test("Back after an anchor link returns to the spot in a tall section, and Forward to the target", async () => {
  render([{ height: 800 }, { height: 2000 }, { height: 800 }], {
    sticky: true,
  });
  const { button, link } = addDeepTarget(1000);
  await scrollAndSettle(1500);
  await userEvent.click(link);
  await expect
    .poll(() => Math.round(button.getBoundingClientRect().top))
    .toBe(0);
  history.back();
  await landsAt(1500);
  history.forward();
  await expect
    .poll(() => Math.round(button.getBoundingClientRect().top))
    .toBe(0);
});

test("Back from a link to another section returns to the spot in the tall section", async () => {
  render([{ height: 800 }, { height: 2000 }, { height: 800, id: "two" }], {
    sticky: true,
  });
  await scrollAndSettle(1500);
  await userEvent.click(page.getByRole("link", { name: "jump" }));
  await landsAt(3200);
  history.back();
  await landsAt(1500);
});

// Telling Forward from Back needs the Navigation API; without it Forward goes where the entry was left.
const testWithHistoryApi = test.skipIf(!("navigation" in window));

testWithHistoryApi(
  "Forward onto an entry already left goes to the link's target, not where it was left",
  async () => {
    render([{ height: 800 }, { height: 2000 }, { height: 800, id: "two" }], {
      sticky: true,
    });
    const { button, link } = addDeepTarget(1000);
    await scrollAndSettle(1500);
    await userEvent.click(link);
    await expect
      .poll(() => Math.round(button.getBoundingClientRect().top))
      .toBe(0);
    await scrollAndSettle(2100);
    await userEvent.click(page.getByRole("link", { name: "jump" }));
    await landsAt(3200);
    history.back();
    await landsAt(2100);
    history.back();
    await landsAt(1500);
    history.forward();
    await expect
      .poll(() => Math.round(button.getBoundingClientRect().top))
      .toBe(0);
  },
);

testWithHistoryApi(
  "Forward to a link's target works when the entry was left from another section",
  async () => {
    render([{ height: 800 }, { height: 2000 }, { height: 800, id: "two" }], {
      sticky: true,
    });
    const { button, link } = addDeepTarget(1000);
    await userEvent.click(link);
    await expect
      .poll(() => Math.round(button.getBoundingClientRect().top))
      .toBe(0);
    await scrollAndSettle(3200);
    await userEvent.click(page.getByRole("link", { name: "jump" }));
    await landsAt(3200);
    history.back();
    await expect.poll(() => location.hash).toBe("#deep");
    history.back();
    await landsAt(0);
    history.forward();
    await expect
      .poll(() => Math.round(button.getBoundingClientRect().top))
      .toBe(0);
  },
);

testWithHistoryApi(
  "Forward works across an entry the script didn't make",
  async () => {
    render([{ height: 800 }, { height: 2000 }, { height: 800, id: "two" }], {
      sticky: true,
    });
    const { button, link } = addDeepTarget(1000);
    await scrollAndSettle(1500);
    await userEvent.click(link);
    await landsAt(1800);
    await scrollAndSettle(2100);
    // An entry with no state of its own, as a native hash change or another script makes.
    history.pushState(null, "", "#two");
    await userEvent.click(link);
    history.back();
    await expect.poll(() => location.hash).toBe("#two");
    history.back();
    await expect.poll(() => location.hash).toBe("#deep");
    history.forward();
    await landsAt(3200);
    history.forward();
    await expect
      .poll(() => Math.round(button.getBoundingClientRect().top))
      .toBe(0);
  },
);

testWithHistoryApi(
  "Forward two entries at once goes to the link's target",
  async () => {
    render([{ height: 800 }, { height: 2000 }, { height: 800, id: "two" }], {
      sticky: true,
    });
    const { button, link } = addDeepTarget(1000);
    await scrollAndSettle(1500);
    await userEvent.click(link);
    await landsAt(1800);
    await scrollAndSettle(2100);
    await userEvent.click(page.getByRole("link", { name: "jump" }));
    await landsAt(3200);
    history.go(-2);
    await landsAt(1500);
    history.go(1);
    await expect
      .poll(() => Math.round(button.getBoundingClientRect().top))
      .toBe(0);
  },
);

test("a target near the end of a tall section stops where the section pins", async () => {
  render([{ height: 800 }, { height: 2000 }, { height: 800 }], {
    sticky: true,
  });
  const { button, link } = addDeepTarget(1900);
  await userEvent.click(link);
  await expect.poll(() => Math.round(scrollY)).toBe(2000);
  expect(onScreen(button)).toBe(true);
});

test("focus returning to a covered tall section lands on the focused element", async () => {
  render([{ height: 800 }, { height: 2000 }, { height: 800 }], {
    sticky: true,
  });
  const { button } = addDeepTarget(1000);
  scrollTo({ top: 2800, behavior: "instant" });
  await nextFrame();
  button.focus();
  await expect.poll(() => onScreen(button)).toBe(true);
});

test("an anchor to the tall section itself still lands on its top", async () => {
  render([{ height: 800 }, { height: 2000, id: "two" }, { height: 800 }], {
    sticky: true,
  });
  await userEvent.click(page.getByRole("link", { name: "jump" }));
  await expect.poll(() => Math.round(scrollY)).toBe(800);
});

test("holds a tall section pinned for half a screen before the next one", async () => {
  render([{ height: 800 }, { height: 2000 }, { height: 800 }], {
    sticky: true,
  });
  expect(markers().map((m) => m.style.top)).toEqual(["0px", "800px", "3200px"]);
  expect(markers().map((m) => m.style.height)).toEqual([
    "800px",
    "2400px",
    "800px",
  ]);
  expect(sections().map((s) => s.style.getPropertyValue("--hold"))).toEqual([
    "0px",
    "400px",
    "0px",
  ]);
  const wall = sections()[1];
  // Its bottom reaches the screen's bottom at 2000, and stays there through the hold.
  for (const top of [2000, 2200, 2400]) {
    scrollTo({ top, behavior: "instant" });
    await nextFrame();
    expect(Math.round(wall.getBoundingClientRect().bottom)).toBe(800);
  }
  scrollTo({ top: 3200, behavior: "instant" });
  await nextFrame();
  expect(sections()[2].getBoundingClientRect().top).toBeLessThanOrEqual(0);
});

test("holds nothing after the last section or for short ones", () => {
  render([{ height: 800 }, { height: 800 }, { height: 2000 }]);
  expect(sections().map((s) => s.style.getPropertyValue("--hold"))).toEqual([
    "0px",
    "0px",
    "0px",
  ]);
});

test("marks tall sections, except the first, so they also snap at their bottom", () => {
  render([{ height: 2000 }, { height: 2000 }, { height: 800 }]);
  expect(
    markers().map((m) => m.classList.contains("snap-marker--tall")),
  ).toEqual([false, true, false]);
});

test("drops the free scrolling when the screen turns narrow", async () => {
  render([{ height: 800 }, { height: 2000 }, { height: 800 }], {
    sticky: true,
  });
  await scrollAndSettle(1500);
  expect(free()).toBe(true);
  await page.viewport(700, 800);
  await nextFrame();
  await nextFrame();
  expect(free()).toBe(false);
});

test("critical.css turns snapping off for free scrolling and gives tall sections a bottom snap point and a hold", () => {
  const css = criticalCss.replace(/\s+/g, " ");
  expect(css).toMatch(/html\.snap\.snap-free \{ scroll-snap-type: none;/);
  expect(css).toMatch(
    /\.snap-marker--tall \.snap-marker__bottom \{ scroll-snap-align: end;/,
  );
  expect(css).toMatch(
    /\.stack main > \.shopify-section \{ margin-block-end: var\(--hold, 0\);/,
  );
});

// A swipe is a burst of wheel events; the quiet before the next one is longer than the module's gap.
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const swipe = async (
  deltaY,
  { count = 12, target = document.body, ...init } = {},
) => {
  const prevented = [];
  await nextFrame();
  for (let i = 0; i < count; i++) {
    const event = new WheelEvent("wheel", {
      deltaY,
      bubbles: true,
      cancelable: true,
      ...init,
    });
    target.dispatchEvent(event);
    prevented.push(event.defaultPrevented);
  }
  await wait(200);
  return prevented;
};
// Smooth scrolling takes longer when the whole suite is running.
const landsAt = (top) =>
  expect.poll(() => Math.round(scrollY), { timeout: 5000 }).toBe(top);
const four = [
  { height: 800 },
  { height: 800 },
  { height: 800 },
  { height: 800 },
];

test("a swipe moves one section and absorbs the rest of its momentum", async () => {
  render(four, { sticky: true, footer: 800 });
  const prevented = await swipe(60);
  expect(prevented.every(Boolean)).toBe(true);
  await landsAt(800);
  await wait(400);
  expect(Math.round(scrollY)).toBe(800);
});

test("each swipe moves one more section, in either direction", async () => {
  render(four, { sticky: true, footer: 800 });
  await swipe(60);
  await landsAt(800);
  await swipe(60);
  await landsAt(1600);
  await swipe(-60);
  await landsAt(800);
});

test("a wheel that reports lines moves one section too", async () => {
  render(four, { sticky: true, footer: 800 });
  await swipe(3, { count: 4, deltaMode: 1 });
  await landsAt(800);
});

test("a tiny nudge moves nothing", async () => {
  render(four, { sticky: true, footer: 800 });
  const prevented = await swipe(1, { count: 3 });
  expect(prevented.every(Boolean)).toBe(true);
  expect(Math.round(scrollY)).toBe(0);
});

test("leaves sideways swipes, zoom and phones alone", async () => {
  render(four, { sticky: true, footer: 800 });
  expect((await swipe(0, { deltaX: 60, count: 3 })).some(Boolean)).toBe(false);
  expect((await swipe(60, { ctrlKey: true, count: 3 })).some(Boolean)).toBe(
    false,
  );
  expect((await swipe(60, { shiftKey: true, count: 3 })).some(Boolean)).toBe(
    false,
  );
  await page.viewport(700, 800);
  await nextFrame();
  expect((await swipe(60, { count: 3 })).some(Boolean)).toBe(false);
});

test("leaves the last section's way down, and the footer, to the browser", async () => {
  render(four, { sticky: true, footer: 800 });
  await scrollAndSettle(2400);
  expect((await swipe(60, { count: 3 })).some(Boolean)).toBe(false);
  await scrollAndSettle(3000);
  expect((await swipe(60, { count: 3 })).some(Boolean)).toBe(false);
});

test("a swipe up from the footer moves back one section, not to the top", async () => {
  render(four, { sticky: true, footer: 800 });
  await scrollAndSettle(3000);
  const prevented = await swipe(-60);
  expect(prevented.every(Boolean)).toBe(true);
  await landsAt(2400);
  await wait(400);
  expect(Math.round(scrollY)).toBe(2400);
  await swipe(-60);
  await landsAt(1600);
});

test("steps on up from a short last section with the footer under it", async () => {
  render([{ height: 800 }, { height: 800 }, { height: 800 }, { height: 400 }], {
    sticky: true,
    footer: 800,
  });
  await scrollAndSettle(document.documentElement.scrollHeight);
  await swipe(-60);
  await landsAt(2400);
  await swipe(-60);
  await landsAt(1600);
});

test("leaves a footer taller than the screen to the browser until its top shows", async () => {
  render(four, { sticky: true, footer: 2000 });
  await scrollAndSettle(document.documentElement.scrollHeight);
  expect((await swipe(-60, { count: 3 })).some(Boolean)).toBe(false);
});

test("leaves the top of a short one-section page to the browser", async () => {
  render([{ height: 400 }], { sticky: true, footer: 800 });
  expect((await swipe(-60, { count: 3 })).some(Boolean)).toBe(false);
});

test("leaves the way up from the first section to the browser", async () => {
  render(four, { sticky: true, footer: 800 });
  expect((await swipe(-60, { count: 3 })).some(Boolean)).toBe(false);
});

test("scrolls freely inside a tall section, even when a swipe ends at its edge", async () => {
  render([{ height: 800 }, { height: 2000 }, { height: 800 }], {
    sticky: true,
    footer: 800,
  });
  await scrollAndSettle(1500);
  expect((await swipe(60, { count: 3 })).some(Boolean)).toBe(false);
});

test("a swipe from the end of a tall section's hold moves on to the next section", async () => {
  render([{ height: 800 }, { height: 2000 }, { height: 800 }], {
    sticky: true,
    footer: 800,
  });
  await scrollAndSettle(2400);
  const prevented = await swipe(60);
  expect(prevented.every(Boolean)).toBe(true);
  await landsAt(3200);
});

test("a swipe up from a tall section's top goes back to the section before it", async () => {
  render([{ height: 800 }, { height: 2000 }, { height: 800 }], {
    sticky: true,
    footer: 800,
  });
  await scrollAndSettle(800);
  await swipe(-60);
  await landsAt(0);
});

test("a tiny sideways wobble at the start doesn't hand the swipe to the browser", async () => {
  render(four, { sticky: true, footer: 800 });
  const first = new WheelEvent("wheel", {
    deltaX: 2,
    deltaY: 1,
    cancelable: true,
    bubbles: true,
  });
  document.body.dispatchEvent(first);
  const rest = await swipe(60, { count: 4 });
  expect(rest.every(Boolean)).toBe(true);
  await landsAt(800);
});

test("a trackpad swipe that starts at 1px is taken from its very first event", async () => {
  render(four, { sticky: true, footer: 800 });
  // Chrome stops letting the page cancel a swipe once it has begun to scroll.
  const prevented = [];
  for (const deltaY of [1, 4, 20, 32, 39, 58, 68, 74]) {
    const event = new WheelEvent("wheel", {
      deltaY,
      cancelable: true,
      bubbles: true,
    });
    document.body.dispatchEvent(event);
    prevented.push(event.defaultPrevented);
  }
  expect(prevented.every(Boolean)).toBe(true);
  await landsAt(800);
});

test("a harder flick after the momentum tail starts a new swipe", async () => {
  render(four, { sticky: true, footer: 800 });
  const send = (deltaY) => {
    const event = new WheelEvent("wheel", {
      deltaY,
      cancelable: true,
      bubbles: true,
    });
    document.body.dispatchEvent(event);
    return event.defaultPrevented;
  };
  send(60);
  await landsAt(800);
  // The tail keeps arriving without a pause, then a harder flick comes.
  await wait(60);
  send(10);
  await wait(100);
  expect(send(80)).toBe(true);
  await landsAt(1600);
});

test("a swipe in the other direction right after another is a new swipe", async () => {
  render(four, { sticky: true, footer: 800 });
  await scrollAndSettle(1600);
  const send = (deltaY) => {
    const event = new WheelEvent("wheel", {
      deltaY,
      cancelable: true,
      bubbles: true,
    });
    document.body.dispatchEvent(event);
  };
  send(60);
  await wait(150);
  send(-60);
  await landsAt(1600);
});

test("a swipe that starts inside a tall section stops where its hold ends", async () => {
  render([{ height: 800 }, { height: 2000 }, { height: 800 }], {
    sticky: true,
    footer: 800,
  });
  await scrollAndSettle(2300);
  const prevented = await swipe(150, { count: 4 });
  expect(prevented).toEqual([true, true, true, true]);
  expect(Math.round(scrollY)).toBe(2400);
});

test("a swipe up inside a tall section stops at its top", async () => {
  render([{ height: 800 }, { height: 2000 }, { height: 800 }], {
    sticky: true,
    footer: 800,
  });
  await scrollAndSettle(900);
  await swipe(-150, { count: 3 });
  expect(Math.round(scrollY)).toBe(800);
});

test("leaves a swipe the page can no longer cancel to the browser", async () => {
  render([{ height: 800 }, { height: 2000 }, { height: 800 }], {
    sticky: true,
    footer: 800,
  });
  await scrollAndSettle(2300);
  const event = new WheelEvent("wheel", {
    deltaY: 1,
    cancelable: true,
    bubbles: true,
  });
  document.body.dispatchEvent(event);
  const late = new WheelEvent("wheel", {
    deltaY: 300,
    cancelable: false,
    bubbles: true,
  });
  document.body.dispatchEvent(late);
  expect(late.defaultPrevented).toBe(false);
  expect(Math.round(scrollY)).toBe(2300);
});

test("coming back up into a tall section rests at its bottom", async () => {
  render([{ height: 800 }, { height: 2000 }, { height: 800 }], {
    sticky: true,
    footer: 800,
  });
  await scrollAndSettle(3200);
  await swipe(-60);
  await landsAt(2400);
});

test("leaves the wheel to an open dialog and to a box that can scroll", async () => {
  render(four, { sticky: true, footer: 800 });
  const box = document.createElement("div");
  box.style.cssText = "height:100px;overflow-y:auto";
  box.innerHTML = '<div style="height:400px">x</div>';
  sections()[0].append(box);
  expect((await swipe(60, { target: box, count: 3 })).some(Boolean)).toBe(
    false,
  );
  const dialog = document.createElement("dialog");
  document.body.append(dialog);
  dialog.showModal();
  expect((await swipe(60, { count: 3 })).some(Boolean)).toBe(false);
});

test("cleanup stops taking the wheel", async () => {
  render(four, { sticky: true, footer: 800 });
  cleanup();
  expect((await swipe(60, { count: 3 })).some(Boolean)).toBe(false);
});
