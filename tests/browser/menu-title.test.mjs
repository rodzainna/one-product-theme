import { afterEach, expect, test } from "vitest";
import { page } from "vitest/browser";
import dialogLiquid from "../../snippets/dialog.liquid?raw";
import headerLiquid from "../../sections/header.liquid?raw";
import menuLiquid from "../../snippets/menu-links.liquid?raw";

const css = (source) =>
  source.match(
    /{%-?\s*stylesheet\s*-?%}([\s\S]*?){%-?\s*endstylesheet\s*-?%}/,
  )?.[1] ?? "";

afterEach(() => {
  document.body.innerHTML = "";
});

test("the phone menu's title is bigger than its links", async () => {
  await page.viewport(390, 800);
  document.body.innerHTML = `
    <style>
      :root { --text-lg: 18px; --text-h3: 24px; --text-h4: 20px; --control-h: 44px; --space-xs: 8px; --space-2xs: 4px;
        --space-m: 16px; --target-min: 24px; --radius-full: 999px; --duration: 0s; --ease: ease;
        --color-border: #ddd; --color-foreground-muted: #555; --color-accent: #a40; --weight-heading: 700;
        --leading-tight: 1.25; --content-grid: 20px 1fr 20px; }
      ${css(dialogLiquid)}
      ${css(headerLiquid)}
      ${css(menuLiquid)}
    </style>
    <dialog id="MenuDrawer" class="dialog dialog--drawer" open>
      <h2 class="dialog__title">Menu</h2>
      <ul class="menu menu--drawer"><li class="menu__item"><a class="menu__link" href="#">Shop</a></li></ul>
    </dialog>`;
  const size = (selector) =>
    parseFloat(getComputedStyle(document.querySelector(selector)).fontSize);
  expect(size(".dialog__title")).toBe(24);
  expect(size(".dialog__title")).toBeGreaterThan(size(".menu__link"));
});
