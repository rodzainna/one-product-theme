/**
 * Each section pins and the next slides over it. Sticky boxes can't be snap targets,
 * so invisible markers sit at each section's natural place; anchors and reloads use them.
 * On desktop, marks the current section with `data-current` and fires `stacked-sections:change`
 * on main with `{ sections, index }` when it changes, and again on `stacked-sections:request`.
 * Empty sections are never current and are left out of `sections`.
 * On desktop a wheel or trackpad swipe moves one section at a time; the rest of its momentum is absorbed.
 * While the screen is inside a section taller than itself, or in the hold after it, it adds `snap-free` to the root, so the page scrolls freely.
 */
const DESKTOP = "(min-width: 900px) and (pointer: fine)";
const EDITOR_CHANGES = [
  "shopify:section:load",
  "shopify:section:unload",
  "shopify:section:reorder",
];
const EDITOR_SELECTS = ["shopify:section:select", "shopify:block:select"];
// Wheel events closer together than this (ms) belong to one swipe.
const SWIPE_GAP = 120;
// A swipe counts once it has travelled this far (px).
const SWIPE_START = 6;
// How long a step's smooth scroll is assumed to run (ms).
const STEP_TIME = 700;

// Reading sessionStorage throws when the browser blocks site storage.
const sessionStore = () => {
  try {
    return sessionStorage;
  } catch {
    return null;
  }
};

const sameList = (a, b) =>
  a.length === b.length && a.every((item, n) => item === b[n]);

const withoutHash = (url) => url.split("#")[0];

const targetOf = (hash) => {
  try {
    return hash.length > 1
      ? document.getElementById(decodeURIComponent(hash.slice(1)))
      : null;
  } catch {
    return null;
  }
};

export function stackSections({
  main = document.querySelector("#MainContent"),
  header = document.querySelector(".header-group"),
  root = document.documentElement,
  storage = sessionStore(),
} = {}) {
  const desktop = matchMedia(DESKTOP);
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const storageKey = `stacked-section:${location.pathname}`;
  const controller = new AbortController();
  const { signal } = controller;
  let sections = [];
  let markers = [];
  let full = [];
  let first = 0;
  let filled = [];
  let focusing = false;
  // Back and Forward fire the same event; the history position tells which one it was.
  let forward = false;
  let current = null;
  let stale = true;
  let frame = 0;
  let lastWheel = -Infinity;
  let swipe = { mode: "native", travel: 0 };
  let stepped = { to: -1, at: -Infinity };

  const shown = () => sections.filter((_, index) => filled[index]);

  // A sticky header covers the top of the screen; sections pin and rest below it.
  const headerOffset = () =>
    parseFloat(getComputedStyle(root).getPropertyValue("--header-offset")) || 0;

  // offsetTop reports the pinned position of a sticky box, so add up heights instead.
  const place = () => {
    if (!desktop.matches) {
      root.classList.remove("snap-free");
      sections.forEach((section) => section.style.removeProperty("--hold"));
      return;
    }
    const covered = headerOffset();
    const heights = sections.map((section) => section.offsetHeight);
    const before = filled;
    filled = heights.map((height) => height > 0);
    let top = 0;
    sections.forEach((section, index) => {
      // A tall section scrolls to its bottom before it pins.
      section.style.setProperty(
        "--stick-top",
        `${Math.min(covered, innerHeight - heights[index])}px`,
      );
      // A couple of pixels over isn't tall: rounding shouldn't add a hold.
      const tall =
        index !== first && heights[index] > innerHeight - covered + 2;
      // Then it stays pinned for half a screen more, so its last rows aren't covered at once.
      const hold =
        tall && filled.indexOf(true, index + 1) > 0
          ? Math.round(innerHeight / 2)
          : 0;
      section.style.setProperty("--hold", `${hold}px`);
      const marker = markers[index];
      marker.style.top = `${top}px`;
      marker.style.height = `${heights[index] + hold}px`;
      marker.classList.toggle("snap-marker--empty", !filled[index]);
      marker.classList.toggle("snap-marker--tall", tall);
      // A section too tall for the room under the header pins by its bottom and rests at its top, like a full one.
      marker.classList.toggle(
        "snap-marker--end",
        index !== first && filled[index] && !full[index] && !tall,
      );
      top += heights[index] + hold;
    });
    if (!sameList(before, filled)) stale = true;
    announce();
  };

  const observer = new ResizeObserver(place);

  // The theme editor replaces a section's element when it re-renders, so rebuild from the DOM.
  const build = (event) => {
    const leaving =
      event?.type === "shopify:section:unload" ? event.target : null;
    observer.disconnect();
    swipe = { mode: "native", travel: 0 };
    markers.forEach((marker) => marker.remove());
    leaving?.removeAttribute("data-current");
    sections = [...main.children].filter(
      (el) => el.classList.contains("shopify-section") && el !== leaving,
    );
    full = sections.map((section) => !!section.querySelector(".section-full"));
    // Same "first section" rule as critical.css, so the CSS and markers agree.
    first = sections.findIndex(
      (section) => !section.querySelector(":scope > [data-empty]"),
    );
    filled = [];
    stale = true;
    markers = sections.map((section, index) => {
      const marker = document.createElement("div");
      marker.className = "snap-marker";
      marker.setAttribute("aria-hidden", "true");
      if (index === first) marker.classList.add("snap-marker--first");
      // A tall section also rests with its bottom on screen; some browsers only snap to the top of a box that tall.
      marker.append(
        Object.assign(document.createElement("div"), {
          className: "snap-marker__bottom",
        }),
      );
      main.append(marker);
      return marker;
    });
    sections.forEach((section) => observer.observe(section));
    if (header) observer.observe(header);
    place();
  };

  const indexOf = (element) =>
    element ? sections.findIndex((section) => section.contains(element)) : -1;

  const scrollToSection = (index, behavior, target) => {
    place();
    // An empty section has no place of its own, so go to the next one that does.
    const next = filled.findIndex((isFilled, n) => n >= index && isFilled);
    const marker = markers[next >= 0 ? next : index];
    if (marker.classList.contains("snap-marker--first")) {
      // The first section rests with the whole header group above it.
      scrollTo({ top: 0, behavior });
      return;
    }
    const { top, height } = marker.getBoundingClientRect();
    const section = sections[index];
    if (
      target &&
      target !== section &&
      section.contains(target) &&
      target.getClientRects().length &&
      marker === markers[index] &&
      marker.classList.contains("snap-marker--tall")
    ) {
      // Inside a tall section the target itself needs to be on screen, not the section's top.
      const covered = headerOffset();
      const start = top + scrollY - covered;
      const pinned = top + scrollY + section.offsetHeight - innerHeight;
      const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
      const offset =
        target.getBoundingClientRect().top -
        section.getBoundingClientRect().top;
      scrollTo({
        top: Math.min(Math.max(start + offset - margin, start), pinned),
        behavior,
      });
      return;
    }
    // A short section rests with its bottom at the bottom of the screen, as it snaps.
    const gap = marker.classList.contains("snap-marker--end")
      ? innerHeight - height
      : headerOffset();
    scrollTo({ top: top + scrollY - gap, behavior });
  };

  // The last section past the middle of the screen, or a short one that has fully arrived.
  const currentIndex = () => {
    const index = markers.findLastIndex((marker, n) => {
      if (!filled[n]) return false;
      const { top, bottom } = marker.getBoundingClientRect();
      return top <= innerHeight / 2 || Math.round(bottom) <= innerHeight;
    });
    return index >= 0 ? index : filled.indexOf(true);
  };

  // The tall section the screen is inside, from its top to the end of its hold, both ends included, so a scroll that starts there isn't snapped.
  const tallZone = () => {
    const covered = headerOffset();
    return markers.find((marker) => {
      if (!marker.classList.contains("snap-marker--tall")) return false;
      const { top, bottom } = marker.getBoundingClientRect();
      return top <= covered + 1 && bottom >= innerHeight - 1;
    });
  };

  const freeScroll = () => {
    root.classList.toggle("snap-free", !!tallZone());
  };

  const announce = () => {
    if (!desktop.matches) return;
    freeScroll();
    const section = sections[currentIndex()] ?? null;
    if (!stale && section === current) return;
    stale = false;
    current = section;
    sections.forEach((s) => s.toggleAttribute("data-current", s === section));
    const list = shown();
    main.dispatchEvent(
      new CustomEvent("stacked-sections:change", {
        detail: { sections: list, index: list.indexOf(section) },
      }),
    );
  };

  const onScroll = () => {
    if (!desktop.matches) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(announce);
  };

  // A pinned section looks already on screen, so the browser won't scroll to it.
  const onClick = (event) => {
    if (!desktop.matches || event.defaultPrevented || event.button !== 0)
      return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    const link = event.target.closest("a[href*='#']");
    if (!link || (link.target && link.target !== "_self")) return;
    if (withoutHash(link.href) !== withoutHash(location.href)) return;
    const target = targetOf(link.hash);
    const index = indexOf(target);
    if (index < 0) return;

    event.preventDefault();
    if (link.hash !== location.hash) {
      const here = currentIndex();
      history.replaceState(
        {
          ...history.state,
          stackedSection: here,
          // Where the visitor was inside the section, for a tall one they were reading.
          stackedOffset: Math.round(
            -(markers[here]?.getBoundingClientRect().top ?? 0),
          ),
        },
        "",
      );
      history.pushState({ stackedSection: index }, "", link.hash);
    }
    scrollToSection(
      index,
      reducedMotion.matches ? "instant" : "smooth",
      target,
    );
    if (!target.matches("a, button, input, select, textarea, [tabindex]")) {
      target.setAttribute("tabindex", "-1");
    }
    focusing = true;
    target.focus({ preventScroll: true });
    focusing = false;
  };

  // Focus moving into a pinned section can stay hidden under the sections covering it, or above the screen.
  const onFocusIn = ({ target }) => {
    if (!desktop.matches || focusing) return;
    requestAnimationFrame(() => {
      const index = indexOf(target);
      if (index < 0 || !target.getClientRects().length) return;
      const { left, top, bottom, width, height } =
        target.getBoundingClientRect();
      // Below the screen the browser's own focus scroll still gets it into view.
      const above = bottom <= headerOffset();
      const hit = document.elementFromPoint(left + width / 2, top + height / 2);
      if (above || (hit && !sections[index].contains(hit))) {
        scrollToSection(index, "instant", target);
      }
    });
  };

  // Manual scroll restoration also stops Back and Forward from moving between hash entries.
  const onPopState = ({ state }) => {
    const wasForward = forward;
    forward = false;
    if (!desktop.matches) return;
    const target = targetOf(location.hash);
    // A left entry keeps the section it was left from, which a Forward to its target must not use.
    const toTarget = wasForward && indexOf(target) >= 0;
    const index = toTarget
      ? indexOf(target)
      : (state?.stackedSection ?? indexOf(target));
    if (!sections[index]) return;
    if (
      !toTarget &&
      typeof state?.stackedOffset === "number" &&
      markers[index].classList.contains("snap-marker--tall")
    ) {
      // Back to the spot in a tall section where the visitor left from, kept inside the section.
      place();
      const { top, height } = markers[index].getBoundingClientRect();
      const start = top + scrollY;
      scrollTo({
        top: Math.min(
          start + state.stackedOffset,
          start + height - innerHeight,
        ),
        behavior: "instant",
      });
      return;
    }
    // Forward goes to the link's target; an entry with no saved spot goes to its section.
    scrollToSection(
      index,
      "instant",
      toTarget || state?.stackedOffset === undefined ? target : null,
    );
  };

  // The editor's own scroll can't reach a pinned section either.
  const onEditorSelect = (event) => {
    const { target } = event;
    const index = indexOf(target);
    if (!desktop.matches || index < 0) return;
    // A block already fully on screen and uncovered stays where it is, so picking blocks one after another doesn't jump.
    if (target !== sections[index] && target.getClientRects().length) {
      const { left, top, bottom, width } = target.getBoundingClientRect();
      const clear = [top + 1, (top + bottom) / 2, bottom - 1].every((y) => {
        const hit = document.elementFromPoint(left + width / 2, y);
        return hit && sections[index].contains(hit);
      });
      if (top >= headerOffset() && bottom <= innerHeight && clear) return;
    }
    scrollToSection(index, "instant", target);
  };

  const onPageHide = () => {
    if (desktop.matches) storage?.setItem(storageKey, String(currentIndex()));
  };

  // Fonts and images can still change section heights, so land again at load unless the visitor moved.
  const restore = (index, target) => {
    scrollToSection(index, "instant", target);
    if (document.readyState === "complete") return;
    const landed = scrollY;
    addEventListener(
      "load",
      () => {
        if (scrollY === landed) scrollToSection(index, "instant", target);
      },
      { once: true, signal },
    );
  };

  // Whether the wheel would scroll something inside the page, such as a menu or a text box, instead of the page.
  const scrollsInside = (element, down) => {
    for (let el = element; el && el !== root; el = el.parentElement) {
      if (el === document.body) continue;
      if (!/auto|scroll/.test(getComputedStyle(el).overflowY)) continue;
      const room = down
        ? el.scrollTop + el.clientHeight < el.scrollHeight - 1
        : el.scrollTop > 0;
      if (el.scrollHeight > el.clientHeight && room) return true;
    }
    return false;
  };

  // The section a step up or down would go to, or -1 when there is none; from the footer only up has one, back to the last section.
  const stepTarget = (down) => {
    const last = markers.findLastIndex((_, n) => filled[n]);
    if (last < 0) return -1;
    const { top, bottom } = markers[last].getBoundingClientRect();
    const footer = bottom < innerHeight - 1;
    // A footer taller than the screen scrolls on its own until its top is on screen.
    if (footer && (down || bottom < headerOffset())) return -1;
    // A swipe during the last step's scroll goes on from where that step is heading.
    const from =
      performance.now() - stepped.at < STEP_TIME
        ? stepped.to
        : footer && top < headerOffset() - 1
          ? last + 1
          : currentIndex();
    let to = from + (down ? 1 : -1);
    while (sections[to] && !filled[to]) to += down ? 1 : -1;
    return to < first || !sections[to] ? -1 : to;
  };

  const stepTo = (to, down) => {
    stepped = { to, at: performance.now() };
    const behavior = reducedMotion.matches ? "instant" : "smooth";
    if (!down && markers[to].classList.contains("snap-marker--tall")) {
      // Coming back up into a tall section, it rests with its bottom (and hold) on screen.
      const { bottom } = markers[to].getBoundingClientRect();
      scrollTo({ top: bottom + scrollY - innerHeight, behavior });
    } else {
      scrollToSection(to, behavior);
    }
  };

  // Resting at a tall section's top or at the end of its hold, so the swipe goes on to the next section.
  const atEdge = (zone, down) => {
    const { top, bottom } = zone.getBoundingClientRect();
    return down
      ? Math.abs(bottom - innerHeight) <= 2
      : Math.abs(top - headerOffset()) <= 2;
  };

  // Keeps a swipe that began inside a tall section from carrying past its ends; true when it stopped it.
  const clampToZone = (dy) => {
    const zone = markers[swipe.zone];
    if (!zone?.isConnected) {
      swipe.mode = "native";
      return false;
    }
    const { top, bottom } = zone.getBoundingClientRect();
    const room = dy > 0 ? bottom - innerHeight : top - headerOffset();
    if (dy > 0 ? dy <= room : dy >= room) return false;
    scrollTo({ top: scrollY + room, behavior: "instant" });
    swipe.mode = "stepped";
    return true;
  };

  // Chrome only lets a page cancel a swipe's first wheel events, before it starts scrolling, so a swipe is taken or left from its first event.
  const onWheel = (event) => {
    if (
      !desktop.matches ||
      event.ctrlKey ||
      event.shiftKey ||
      event.defaultPrevented
    )
      return;
    const { target, deltaX, deltaY, deltaMode } = event;
    // Wheels that report lines or pages instead of pixels.
    const dy =
      deltaY * (deltaMode === 1 ? 16 : deltaMode === 2 ? innerHeight : 1);
    const gap = event.timeStamp - lastWheel;
    lastWheel = event.timeStamp;
    // A swipe ends in a pause, or when the wheel turns round or a new flick is much harder than the tail it follows.
    const again =
      swipe.mode === "stepped" &&
      Math.abs(dy) >= SWIPE_START &&
      (Math.sign(dy) !== Math.sign(swipe.lastDy) ||
        (Math.abs(dy) > 1.5 * Math.abs(swipe.lastDy) &&
          event.timeStamp - swipe.start > 200));
    if (gap > SWIPE_GAP || again) {
      swipe = { mode: "new", travel: 0, across: 0, start: event.timeStamp };
    }
    swipe.lastDy = dy;
    // Where the page can't cancel the rest of a swipe (Chrome), it carries on and the next snap point catches it.
    if (swipe.mode === "free" && event.cancelable && clampToZone(dy)) {
      event.preventDefault();
      return;
    }
    if (swipe.mode === "new") {
      if (dy === 0 && deltaX === 0) return;
      const down = dy > 0;
      const zone = root.classList.contains("snap-free") && tallZone();
      const other =
        Math.abs(deltaX) - Math.abs(dy) >= SWIPE_START ||
        document.querySelector("dialog:modal") ||
        scrollsInside(target, down);
      if (other) {
        swipe.mode = "native";
      } else if (zone && !atEdge(zone, down)) {
        // Inside a tall section the page scrolls on its own, until it rests at one of its ends.
        swipe.mode = "free";
        swipe.zone = markers.indexOf(zone);
        if (event.cancelable && clampToZone(dy)) event.preventDefault();
      } else {
        swipe.mode = stepTarget(down) < 0 ? "native" : "gate";
      }
    }
    if (swipe.mode === "native" || swipe.mode === "free") return;
    // Held back until it has travelled far enough to count; a nudge that stops short moves nothing.
    event.preventDefault();
    if (swipe.mode === "gate") {
      swipe.travel += dy;
      swipe.across += Math.abs(deltaX);
      // Sideways after all, such as a carousel: let the browser have it.
      if (swipe.across - Math.abs(swipe.travel) >= SWIPE_START) {
        swipe.mode = "native";
        return;
      }
      if (Math.abs(swipe.travel) < SWIPE_START) return;
      const down = swipe.travel > 0;
      const to = stepTarget(down);
      if (to < 0) {
        swipe.mode = "native";
        return;
      }
      stepTo(to, down);
      swipe.mode = "stepped";
    }
  };

  build();
  // Sticky and marker snapping wait until the markers are placed; until then sections snap as usual.
  const ready = requestAnimationFrame(() => root.classList.add("stack-ready"));

  addEventListener("resize", place, { signal });
  desktop.addEventListener("change", place, { signal });
  addEventListener("scroll", onScroll, { passive: true, signal });
  addEventListener("scrollend", () => (stepped.at = -Infinity), { signal });
  // Only desktop takes the wheel; a non-passive listener makes every wheel event wait for the page.
  const syncWheel = () => {
    if (desktop.matches) {
      addEventListener("wheel", onWheel, { passive: false, signal });
    } else {
      removeEventListener("wheel", onWheel, { passive: false });
      swipe = { mode: "native", travel: 0 };
    }
  };
  syncWheel();
  desktop.addEventListener("change", syncWheel, { signal });
  main.addEventListener(
    "stacked-sections:request",
    () => {
      stale = true;
      announce();
    },
    { signal },
  );
  addEventListener("pagehide", onPageHide, { signal });
  addEventListener("popstate", onPopState, { signal });
  window.navigation?.addEventListener(
    "currententrychange",
    (event) => {
      forward =
        event.navigationType === "traverse" &&
        event.from.index >= 0 &&
        window.navigation.currentEntry.index > event.from.index;
    },
    { signal },
  );
  document.addEventListener("click", onClick, { signal });
  document.addEventListener("focusin", onFocusIn, { signal });
  EDITOR_CHANGES.forEach((type) =>
    document.addEventListener(type, build, { signal }),
  );
  EDITOR_SELECTS.forEach((type) =>
    document.addEventListener(type, onEditorSelect, { signal }),
  );

  // Restore the section, not the pixel offset: pixels come back before sections have their height.
  if (desktop.matches) {
    history.scrollRestoration = "manual";
    const navigation = performance.getEntriesByType("navigation")[0]?.type;
    const saved = Number(storage?.getItem(storageKey));
    const hashTarget = targetOf(location.hash);
    const hashIndex = indexOf(hashTarget);
    if (hashIndex >= 0) restore(hashIndex, hashTarget);
    else if (navigation !== "navigate" && saved > 0 && sections[saved]) {
      restore(saved);
    }
  }

  return () => {
    cancelAnimationFrame(ready);
    cancelAnimationFrame(frame);
    controller.abort();
    observer.disconnect();
    markers.forEach((marker) => marker.remove());
    sections.forEach((section) => {
      section.removeAttribute("data-current");
      section.style.removeProperty("--hold");
      section.style.removeProperty("--stick-top");
    });
    root.classList.remove("stack-ready", "snap-free");
    history.scrollRestoration = "auto";
  };
}
