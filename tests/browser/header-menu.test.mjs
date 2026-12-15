import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import menuLiquid from "../../snippets/menu-links.liquid?raw";
import { placeMenu } from "../../assets/header-menu.js";

// Playwright's WebKit doesn't Tab onto links, and an iframe resize doesn't fire its media change.
const webkit =
  /AppleWebKit/.test(navigator.userAgent) &&
  !/Chrome/.test(navigator.userAgent);

const stylesheet =
  menuLiquid.match(
    /{%-?\s*stylesheet\s*-?%}([\s\S]*?){%-?\s*endstylesheet\s*-?%}/,
  )?.[1] ?? "";

// What snippets/menu-links.liquid renders for Shop (two levels, then three) and a plain About link.
const menu = (variant, prefix) => `
  <ul class="menu menu--${variant}">
    <li class="menu__item" data-submenu>
      <a class="menu__link" href="#shop">Shop</a>
      <button class="menu__toggle" type="button" aria-expanded="false" aria-controls="${prefix}-1" aria-label="Shop submenu">v</button>
      <div class="menu__panel"><ul class="menu__submenu" id="${prefix}-1">
        <li class="menu__all"><a class="menu__link" href="#shop">View all Shop</a></li>
        <li><a class="menu__link" href="#beans">Beans</a>
          <ul class="menu__sublist"><li><a class="menu__link" href="#decaf">Decaf</a></li></ul>
        </li>
        <li><a class="menu__link" href="#gear">Gear</a></li>
      </ul></div>
    </li>
    <li class="menu__item" data-submenu>
      <a class="menu__link" href="#learn">Learn</a>
      <button class="menu__toggle" type="button" aria-expanded="false" aria-controls="${prefix}-2" aria-label="Learn submenu">v</button>
      <div class="menu__panel"><ul class="menu__submenu" id="${prefix}-2"><li><a class="menu__link" href="#brewing">Brewing</a></li></ul></div>
    </li>
    <li class="menu__item"><a class="menu__link" href="#about">About</a></li>
  </ul>`;

const render = () => {
  document.body.innerHTML = `
    <style>
      * { box-sizing: border-box; }
      :root { --space-xs: 8px; --space-2xs: 4px; --space-s: 12px; --space-m: 16px; --space-l: 24px; --space-xl: 32px; --space-2xl: 48px; --page-margin: 16px; --weight-body: 400; --weight-medium: 500; --text-caption: 13px; --target-min: 24px;
        --radius-full: 999px; --radius-card: 12px; --color-border: #ddd; --color-background: #fff;
        --color-foreground: #000; --color-foreground-muted: #555; --color-hover: #eee; --color-tint: #f4f4f4;
        --duration: 0s; --duration-medium: 0s; --header-group-h: 120px; --ease: ease; --weight-ui: 600; --weight-heading: 700; --color-accent: rgb(168, 65, 15); --font-body: Arial, sans-serif; --font-heading: Georgia, serif; --text-h4: 20px; --text-h5: 18px; --text-h3: 24px; --control-h: 44px; --leading-tight: 1.25; }
      ${stylesheet}
    </style>
    <button id="before" type="button">before</button>
    <div id="header" style="position: relative"><div data-menu-home><nav data-menu-nav>${menu("bar", "Menu")}</nav></div></div>
    <button id="after" type="button" style="margin-block-start: 500px">after</button>
    <dialog id="MenuDrawer"><div data-menu-slot></div></dialog>`;
};

const bar = (name) =>
  document.querySelector(`.menu--bar .menu__toggle[aria-label="${name}"]`);
const drawer = (name) =>
  document.querySelector(`.menu--drawer .menu__toggle[aria-label="${name}"]`);
const panel = (toggle) =>
  document.getElementById(toggle.getAttribute("aria-controls"));
const inBar = (selector) => document.querySelector(`.menu--bar ${selector}`);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const shown = (toggle) => {
  const { display, visibility } = getComputedStyle(panel(toggle));
  return display !== "none" && visibility !== "hidden";
};
const expanded = (toggle) => toggle.getAttribute("aria-expanded");

beforeEach(async () => {
  await page.viewport(1366, 800);
  render();
  // The mouse stays where the last test left it; park it on a neutral spot.
  await userEvent.hover(document.getElementById("after"));
  // Again, so a panel its old spot opened can't linger through the leave delay.
  render();
});

afterEach(() => {
  document.getElementById("MenuDrawer")?.close();
  document.body.innerHTML = "";
});

describe("header row", () => {
  test("the button opens and closes its panel, and says so", async () => {
    const shop = bar("Shop submenu");
    expect(shown(shop)).toBe(false);
    await userEvent.click(shop);
    expect(expanded(shop)).toBe("true");
    expect(shown(shop)).toBe(true);
    await userEvent.click(shop);
    expect(expanded(shop)).toBe("false");
    expect(shown(shop)).toBe(false);
  });

  test("opening one panel closes the other", async () => {
    await userEvent.click(bar("Shop submenu"));
    await userEvent.click(bar("Learn submenu"));
    expect(expanded(bar("Shop submenu"))).toBe("false");
    expect(expanded(bar("Learn submenu"))).toBe("true");
  });

  test("Enter opens it with focus staying on the button, and Tab goes to the first link", async () => {
    const shop = bar("Shop submenu");
    shop.focus();
    await userEvent.keyboard("{Enter}");
    expect(expanded(shop)).toBe("true");
    expect(document.activeElement).toBe(shop);
    if (webkit) return;
    await userEvent.tab();
    expect(document.activeElement.textContent).toBe("Beans");
  });

  test("a tap on another button closes the open panel, where taps bring neither hover nor focus", () => {
    bar("Shop submenu").click();
    expect(expanded(bar("Shop submenu"))).toBe("true");
    bar("Learn submenu").click();
    expect(expanded(bar("Shop submenu"))).toBe("false");
    expect(expanded(bar("Learn submenu"))).toBe("true");
  });

  test("Esc closes it and returns focus to the button", async () => {
    const shop = bar("Shop submenu");
    await userEvent.click(shop);
    document.querySelector("#Menu-1 li:not(.menu__all) a").focus();
    await userEvent.keyboard("{Escape}");
    expect(expanded(shop)).toBe("false");
    expect(document.activeElement).toBe(shop);
  });

  test("Esc closes a panel opened by the mouse without moving focus", async () => {
    await userEvent.hover(document.querySelector(".menu--bar > li"));
    expect(expanded(bar("Shop submenu"))).toBe("true");
    document.getElementById("after").focus();
    await userEvent.keyboard("{Escape}");
    expect(expanded(bar("Shop submenu"))).toBe("false");
    expect(document.activeElement.id).toBe("after");
  });

  test("tabbing out of the panel closes it", async () => {
    const shop = bar("Shop submenu");
    await userEvent.click(shop);
    document.querySelector("#Menu-1 li:last-child a").focus();
    await userEvent.tab();
    await userEvent.tab();
    expect(expanded(shop)).toBe("false");
  });

  test("a click outside closes it, a click inside does not", async () => {
    const shop = bar("Shop submenu");
    await userEvent.click(shop);
    await userEvent.click(inBar('a[href="#gear"]'));
    expect(expanded(shop)).toBe("true");
    await userEvent.click(document.getElementById("after"));
    expect(expanded(shop)).toBe("false");
  });

  test("the mouse opens it on hover and closes it on leaving", async () => {
    const item = document.querySelector(".menu--bar > li");
    await userEvent.hover(item);
    expect(expanded(bar("Shop submenu"))).toBe("true");
    await userEvent.hover(document.getElementById("after"));
    await expect.poll(() => expanded(bar("Shop submenu"))).toBe("false");
  });

  test("passing over another item doesn't switch panels, resting on it does", () => {
    const [shop, learn] = document.querySelectorAll(".menu--bar > li");
    const mouse = (item, type) =>
      item.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerType: "mouse",
          relatedTarget: document.getElementById("after"),
        }),
      );
    vi.useFakeTimers();
    mouse(shop, "pointerover");
    mouse(shop, "pointerout");
    mouse(learn, "pointerover");
    vi.advanceTimersByTime(100);
    mouse(learn, "pointerout");
    mouse(shop, "pointerover");
    vi.advanceTimersByTime(500);
    expect(expanded(bar("Shop submenu"))).toBe("true");
    expect(expanded(bar("Learn submenu"))).toBe("false");
    mouse(shop, "pointerout");
    mouse(learn, "pointerover");
    vi.advanceTimersByTime(200);
    expect(expanded(bar("Shop submenu"))).toBe("false");
    expect(expanded(bar("Learn submenu"))).toBe("true");
    vi.useRealTimers();
  });

  test("a mouse that leaves and comes straight back keeps the panel open", () => {
    const item = document.querySelector(".menu--bar > li");
    const mouse = (type, relatedTarget) =>
      item.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerType: "mouse",
          relatedTarget,
        }),
      );
    const outside = document.getElementById("after");
    vi.useFakeTimers();
    mouse("pointerover", outside);
    mouse("pointerout", outside);
    vi.advanceTimersByTime(150);
    expect(expanded(bar("Shop submenu"))).toBe("true");
    mouse("pointerover", outside);
    vi.advanceTimersByTime(500);
    expect(expanded(bar("Shop submenu"))).toBe("true");
    mouse("pointerout", outside);
    vi.advanceTimersByTime(200);
    expect(expanded(bar("Shop submenu"))).toBe("false");
    vi.useRealTimers();
  });

  test("moving from the link into the panel keeps it open", async () => {
    await userEvent.hover(inBar('a[href="#shop"]'));
    await userEvent.hover(inBar('a[href="#gear"]'));
    expect(expanded(bar("Shop submenu"))).toBe("true");
  });

  test("a panel opened from the keyboard stays when the mouse passes over and away", async () => {
    const shop = bar("Shop submenu");
    shop.focus();
    await userEvent.keyboard("{Enter}");
    await userEvent.hover(document.querySelector(".menu--bar > li"));
    await userEvent.hover(document.getElementById("after"));
    expect(expanded(shop)).toBe("true");
  });

  test("a long menu scrolls inside its panel instead of running off the screen", async () => {
    const panel = document.getElementById("Menu-1");
    for (let i = 0; i < 200; i++) {
      panel.insertAdjacentHTML(
        "beforeend",
        `<li><a class="menu__link" href="#more-${i}">More ${i}</a></li>`,
      );
    }
    await userEvent.click(bar("Shop submenu"));
    const box = panel.getBoundingClientRect();
    expect(box.height).toBeLessThanOrEqual(innerHeight - 120);
    expect(panel.scrollHeight).toBeGreaterThan(panel.clientHeight);
    expect(getComputedStyle(panel).overflowY).toBe("auto");
  });

  test("a mouse drifting over another item does not close the panel the keyboard is in", async () => {
    const shop = bar("Shop submenu");
    shop.focus();
    await userEvent.keyboard("{Enter}");
    const first = document.querySelector("#Menu-1 li:not(.menu__all) a");
    first.focus();
    await userEvent.hover(inBar('a[href="#learn"]'));
    expect(expanded(shop)).toBe("true");
    expect(document.activeElement).toBe(first);
  });

  test("a link without children has no button", () => {
    expect(
      document.querySelector(".menu--bar > li:last-child .menu__toggle"),
    ).toBeNull();
  });

  test("the third level is listed under its column's heading", async () => {
    await userEvent.click(bar("Shop submenu"));
    const decaf = inBar('a[href="#decaf"]');
    expect(decaf.closest(".menu__sublist")).not.toBeNull();
    const beans = inBar('.menu__submenu a[href="#beans"]');
    expect(decaf.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      beans.getBoundingClientRect().bottom,
    );
    expect(decaf.getBoundingClientRect().left).toBeCloseTo(
      beans.getBoundingClientRect().left,
      0,
    );
    expect(getComputedStyle(beans).textTransform).toBe("uppercase");
    expect(getComputedStyle(decaf).textTransform).toBe("none");
  });
});

describe("menu link hover", () => {
  test("a link turns the accent colour on hover with no underline", async () => {
    render();
    const link = inBar('.menu__link[href="#about"]');
    expect(getComputedStyle(link).color).not.toBe("rgb(168, 65, 15)");
    await userEvent.hover(link);
    expect(getComputedStyle(link).color).toBe("rgb(168, 65, 15)");
    expect(getComputedStyle(link).textDecorationLine).toBe("none");
    await userEvent.unhover(link);
  });

  test("a third-level link also turns the accent colour on hover", async () => {
    render();
    await userEvent.click(page.elementLocator(bar("Shop submenu")));
    const link = inBar('.menu__sublist .menu__link[href="#decaf"]');
    await userEvent.hover(link);
    expect(getComputedStyle(link).color).toBe("rgb(168, 65, 15)");
    await userEvent.unhover(link);
  });

  test("the page you are on shows the hover colour and a 2px underline below the text", () => {
    render();
    const link = inBar('.menu__link[href="#about"]');
    link.setAttribute("aria-current", "page");
    const style = getComputedStyle(link);
    expect(style.color).toBe("rgb(168, 65, 15)");
    expect(style.textDecorationLine).toBe("underline");
    expect(style.textDecorationThickness).toBe("2px");
    expect(parseFloat(style.textUnderlineOffset)).toBeCloseTo(
      parseFloat(style.fontSize) * 0.3,
    );
    const other = getComputedStyle(inBar('.menu__link[href="#learn"]'));
    expect(other.color).not.toBe("rgb(168, 65, 15)");
    expect(other.textDecorationLine).toBe("none");
  });

  test.each(["#beans", "#decaf"])(
    "a %s link in a panel for the page you are on shows the accent colour and an underline",
    async (href) => {
      await userEvent.click(bar("Shop submenu"));
      const link = inBar(`.menu__link[href="${href}"]`);
      link.setAttribute("aria-current", "page");
      expect(getComputedStyle(link).color).toBe("rgb(168, 65, 15)");
      expect(getComputedStyle(link).textDecorationLine).toBe("underline");
      expect(
        getComputedStyle(inBar('.menu__link[href="#gear"]')).textDecorationLine,
      ).toBe("none");
    },
  );

  test("every menu link is medium weight, at all three levels", async () => {
    await userEvent.click(bar("Shop submenu"));
    for (const href of ["#about", "#beans", "#decaf"]) {
      const link = inBar(`.menu__link[href="${href}"]`);
      expect(getComputedStyle(link).fontWeight, href).toBe("500");
    }
  });

  test("the panel spans the header, with a column for each item", async () => {
    await userEvent.click(bar("Shop submenu"));
    const header = document.getElementById("header").getBoundingClientRect();
    const box = panel(bar("Shop submenu")).getBoundingClientRect();
    expect(box.left).toBe(header.left);
    expect(box.width).toBe(header.width);
    expect(box.top).toBeCloseTo(header.bottom, 0);
    const [beans, gear] = ["#beans", "#gear"].map((href) =>
      inBar(`.menu__link[href="${href}"]`).getBoundingClientRect(),
    );
    expect(gear.top).toBe(beans.top);
    expect(gear.left).toBeGreaterThan(beans.right);
  });

  test("the open menu's name and chevron are in the accent colour", async () => {
    const link = inBar('.menu__link[href="#shop"]');
    const colour = (element) => getComputedStyle(element).color;
    expect(colour(link)).not.toBe("rgb(168, 65, 15)");
    bar("Shop submenu").click();
    expect(colour(link)).toBe("rgb(168, 65, 15)");
    expect(colour(bar("Shop submenu"))).toBe("rgb(168, 65, 15)");
    expect(colour(inBar('.menu__link[href="#learn"]'))).not.toBe(
      "rgb(168, 65, 15)",
    );
  });

  test("hovering a panel link changes its colour and nothing behind it", async () => {
    await userEvent.click(bar("Shop submenu"));
    const link = inBar('.menu__link[href="#gear"]');
    await userEvent.hover(link);
    expect(getComputedStyle(link).color).toBe("rgb(168, 65, 15)");
    expect(getComputedStyle(link).backgroundColor).toBe("rgba(0, 0, 0, 0)");
  });

  test("in forced colours the page you are on is underlined", () => {
    expect(stylesheet).toMatch(
      /@media \(forced-colors: active\) {\s+\.menu__link\[aria-current\] {\s+text-decoration: underline;/,
    );
  });
});

describe("phone drawer", () => {
  beforeEach(() => placeMenu(true));

  test("a nested link for the page you are on gets the accent colour and the same side bar as the top level", async () => {
    document.getElementById("MenuDrawer").showModal();
    await userEvent.click(drawer("Shop submenu"));
    const link = document.querySelector(
      '.menu--drawer .menu__link[href="#beans"]',
    );
    link.setAttribute("aria-current", "page");
    expect(getComputedStyle(link).color).toBe("rgb(168, 65, 15)");
    const marker = getComputedStyle(link, "::before");
    expect(marker.width).toBe("3px");
    expect(marker.backgroundColor).toBe("rgb(168, 65, 15)");
  });

  test("rows reach the drawer's edges, and only a sub-menu has a chevron", () => {
    document.getElementById("MenuDrawer").showModal();
    const list = document.querySelector(".menu--drawer");
    const link = list.querySelector('a[href="#about"]');
    expect(getComputedStyle(list).marginLeft).toBe("-16px");
    expect(link.getBoundingClientRect().left).toBe(
      list.getBoundingClientRect().left,
    );
    expect(getComputedStyle(link).paddingLeft).toBe("16px");
    expect(getComputedStyle(link, "::after").content).toBe("none");
  });

  test("hovering a row tints it from edge to edge, button included, but not the current page", async () => {
    document.getElementById("MenuDrawer").showModal();
    const tint = "rgb(238, 238, 238)";
    const background = (element) => getComputedStyle(element).backgroundColor;
    const shop = document.querySelector(
      ".menu--drawer [data-submenu] > .menu__link",
    );
    const toggle = drawer("Shop submenu");
    await userEvent.hover(shop);
    expect(background(shop)).toBe(tint);
    expect(background(toggle)).toBe(tint);
    expect(shop.getBoundingClientRect().right).toBeCloseTo(
      toggle.getBoundingClientRect().left,
      1,
    );
    expect(toggle.getBoundingClientRect().right).toBeCloseTo(
      document.querySelector(".menu--drawer").getBoundingClientRect().right,
      1,
    );
    const about = document.querySelector('.menu--drawer a[href="#about"]');
    about.setAttribute("aria-current", "page");
    await userEvent.hover(about);
    expect(background(about)).toBe("rgba(0, 0, 0, 0)");
  });

  test("an open sub-menu is one tinted block, with the current page's row left clear", () => {
    document.getElementById("MenuDrawer").showModal();
    const background = (element) => getComputedStyle(element).backgroundColor;
    const beans = document.querySelector('.menu--drawer a[href="#beans"]');
    const item = beans.closest("[data-submenu]");
    const clear = "rgba(0, 0, 0, 0)";
    beans.setAttribute("aria-current", "page");
    expect(background(item)).toBe(clear);
    drawer("Shop submenu").click();
    expect(background(item)).not.toBe(clear);
    expect(background(beans)).toBe("rgb(255, 255, 255)");
    const indent = (selector) =>
      parseFloat(
        getComputedStyle(document.querySelector(`.menu--drawer ${selector}`))
          .paddingLeft,
      );
    expect(indent('a[href="#beans"]')).toBeGreaterThan(
      indent("[data-submenu] > .menu__link"),
    );
    expect(indent('a[href="#decaf"]')).toBeGreaterThan(
      indent('a[href="#beans"]'),
    );
  });

  test("a parent's row opens its list and has no address of its own", async () => {
    document.getElementById("MenuDrawer").showModal();
    const parent = document.querySelector(
      ".menu--drawer [data-submenu] > .menu__link",
    );
    expect(parent.hasAttribute("href")).toBe(false);
    await userEvent.click(parent);
    expect(expanded(drawer("Shop submenu"))).toBe("true");
    expect(document.getElementById("MenuDrawer").open).toBe(true);
    const all = panel(drawer("Shop submenu")).querySelector(".menu__all a");
    expect(all.getAttribute("href")).toBe("#shop");
    expect(all.checkVisibility()).toBe(true);
    await userEvent.click(parent);
    expect(expanded(drawer("Shop submenu"))).toBe("false");
  });

  test("back in the header row the parent is a link again, without View all", () => {
    placeMenu(false);
    const parent = document.querySelector(
      ".menu--bar [data-submenu] > .menu__link",
    );
    expect(parent.getAttribute("href")).toBe("#shop");
    expect(
      getComputedStyle(document.querySelector(".menu--bar .menu__all")).display,
    ).toBe("none");
  });

  test("the buttons expand their lists in place, and several can stay open", async () => {
    document.getElementById("MenuDrawer").showModal();
    await userEvent.click(drawer("Shop submenu"));
    await userEvent.click(drawer("Learn submenu"));
    expect(shown(drawer("Shop submenu"))).toBe(true);
    expect(shown(drawer("Learn submenu"))).toBe(true);
    await userEvent.click(drawer("Shop submenu"));
    expect(shown(drawer("Shop submenu"))).toBe(false);
    expect(shown(drawer("Learn submenu"))).toBe(true);
    expect(panel(drawer("Shop submenu")).offsetHeight).toBe(0);
  });

  test("a list grows open and shrinks closed", async () => {
    document.body
      .querySelector("style")
      .append(":root { --duration-medium: 1s; }");
    document.getElementById("MenuDrawer").showModal();
    const list = () => panel(drawer("Shop submenu"));
    const sizes = () => list().closest("[data-submenu]").offsetHeight;
    const closed = sizes();
    // No gap left by the closed list: the item is as tall as one without a list.
    const plain = document.querySelector(".menu--drawer > li:last-child");
    expect(closed).toBe(plain.offsetHeight);
    drawer("Shop submenu").click();
    await wait(300);
    const opening = sizes();
    await expect.poll(sizes, { timeout: 3000 }).toBeGreaterThan(opening);
    await wait(1000);
    const open = sizes();
    drawer("Shop submenu").click();
    await wait(300);
    expect(sizes()).toBeGreaterThan(closed);
    expect(sizes()).toBeLessThan(open);
    // Still visible on its way out, then hidden.
    expect(shown(drawer("Shop submenu"))).toBe(true);
    await expect.poll(sizes, { timeout: 3000 }).toBe(closed);
    await expect.poll(() => shown(drawer("Shop submenu"))).toBe(false);
  });

  test("a link closes the drawer; a button does not", async () => {
    const dialog = document.getElementById("MenuDrawer");
    dialog.showModal();
    await userEvent.click(drawer("Shop submenu"));
    expect(dialog.open).toBe(true);
    document.querySelector(".menu--drawer a[href='#about']").click();
    expect(dialog.open).toBe(false);
  });

  test("a jump within the page closes the drawer at once, not after its transition", () => {
    const dialog = document.getElementById("MenuDrawer");
    const style = document.createElement("style");
    style.textContent =
      "#MenuDrawer { transition: opacity 5s } #MenuDrawer[data-closing] { opacity: 0.5 }";
    document.body.append(style);
    dialog.showModal();
    document.querySelector(".menu--drawer a[href='#about']").click();
    expect(dialog.open).toBe(false);
  });

  test("the current parent's chevron stays in its sub-menu's tinted block", () => {
    document.getElementById("MenuDrawer").showModal();
    const toggle = drawer("Shop submenu");
    toggle
      .closest("[data-submenu]")
      .querySelector(":scope > .menu__link")
      .setAttribute("aria-current", "page");
    toggle.click();
    expect(getComputedStyle(toggle).backgroundColor).toBe("rgba(0, 0, 0, 0)");
  });

  test("opening a link in a new tab or window leaves the drawer as it is", () => {
    const dialog = document.getElementById("MenuDrawer");
    dialog.showModal();
    const link = document.querySelector(".menu--drawer a[href='#about']");
    const click = (init) =>
      link.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true, ...init }),
      );
    click({ ctrlKey: true });
    click({ metaKey: true });
    click({ shiftKey: true });
    click({ button: 1 });
    expect(dialog.open).toBe(true);
    link.target = "_blank";
    click({});
    expect(dialog.open).toBe(true);
  });

  test("holds the page's one menu, switched to the drawer layout", () => {
    const nav = document.querySelector("[data-menu-nav]");
    expect(document.querySelectorAll("nav")).toHaveLength(1);
    expect(nav.closest("#MenuDrawer")).not.toBeNull();
    expect(nav.querySelector(".menu--bar")).toBeNull();
    expect(nav.querySelector(".menu--drawer")).not.toBeNull();
  });

  test("goes back to the header row, with its lists closed", async () => {
    document.getElementById("MenuDrawer").showModal();
    await userEvent.click(drawer("Shop submenu"));
    placeMenu(false);
    const nav = document.querySelector("[data-menu-nav]");
    expect(nav.parentElement.hasAttribute("data-menu-home")).toBe(true);
    expect(nav.querySelector(".menu--bar")).not.toBeNull();
    expect(expanded(bar("Shop submenu"))).toBe("false");
    expect(shown(bar("Shop submenu"))).toBe(false);
  });

  test.skipIf(webkit)(
    "resizing moves the menu; widening closes the drawer and keeps focus on its link",
    async () => {
      placeMenu(false);
      await page.viewport(390, 800);
      const dialog = document.getElementById("MenuDrawer");
      await expect
        .poll(() => dialog.contains(document.querySelector("[data-menu-nav]")))
        .toBe(true);
      dialog.showModal();
      const link = document.querySelector(".menu--drawer a[href='#about']");
      link.focus();
      await page.viewport(1366, 800);
      await expect.poll(() => dialog.open, { timeout: 5000 }).toBe(false);
      expect(document.activeElement).toBe(link);
      expect(dialog.contains(document.querySelector("[data-menu-nav]"))).toBe(
        false,
      );
    },
  );

  test("the links are 18px, in a 44px touch row", async () => {
    await page.viewport(390, 800);
    document.getElementById("MenuDrawer").showModal();
    const link = document.querySelector(
      ".menu--drawer .menu__item > .menu__link",
    );
    expect(getComputedStyle(link).fontSize).toBe("18px");
    expect(getComputedStyle(link).fontWeight).toBe("500");
    expect(getComputedStyle(link).fontFamily).toContain("Arial");
    expect(link.getBoundingClientRect().height).toBe(44);
  });
});

describe("where the phone drawer starts", () => {
  const press = () => {
    document.body.insertAdjacentHTML(
      "beforeend",
      '<button type="button" data-dialog-open="MenuDrawer">Menu</button>',
    );
    document.querySelector("[data-dialog-open='MenuDrawer']").click();
    return document
      .getElementById("MenuDrawer")
      .style.getPropertyValue("--menu-top");
  };

  test.each([
    ["on screen", "margin: 0; height: 40px", "40px"],
    ["partly scrolled away", "margin: -25px 0 0; height: 40px", "15px"],
    ["scrolled out of view", "margin: -90px 0 0; height: 40px", "0px"],
  ])("below an announcement bar that is %s", (_, style, top) => {
    document.body.insertAdjacentHTML(
      "afterbegin",
      `<div class="announcement" style="${style}"></div>`,
    );
    document.body.style.margin = "0";
    expect(press()).toBe(top);
    document.body.style.margin = "";
  });

  test("at the top without an announcement bar", () => {
    expect(press()).toBe("0px");
  });

  test("measured again when the screen changes while the drawer is open", () => {
    document.body.insertAdjacentHTML(
      "afterbegin",
      '<div class="announcement" style="margin: 0; height: 60px"></div>',
    );
    document.body.style.margin = "0";
    expect(press()).toBe("60px");
    const dialog = document.getElementById("MenuDrawer");
    dialog.showModal();
    document.querySelector(".announcement").style.height = "30px";
    dispatchEvent(new Event("resize"));
    expect(dialog.style.getPropertyValue("--menu-top")).toBe("30px");
    document.body.style.margin = "";
  });
});
