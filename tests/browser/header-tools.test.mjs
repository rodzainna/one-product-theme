import { afterEach, expect, test } from "vitest";
import { page, userEvent } from "vitest/browser";
import headerLiquid from "../../sections/header.liquid?raw";

const stylesheet =
  headerLiquid.match(
    /{%-?\s*stylesheet\s*-?%}([\s\S]*?){%-?\s*endstylesheet\s*-?%}/,
  )?.[1] ?? "";

// Shopify's account script also puts an empty <shopify-store> element between the icons.
const render = () => {
  document.body.innerHTML = `
    <style>
      :root { --space-2xs: 4px; --space-xs: 8px; --space-m: 16px; --text-h4: 22px; --weight-heading: 700;
        --leading-none: 1; --font-heading: serif; --color-border: #ddd; --content-grid: 20px 1fr 20px; }
      body { margin: 0; font-family: Arial, sans-serif; }
      ${stylesheet}
    </style>
    <header class="site-header"><div class="site-header__inner">
      <span class="site-header__menu-button"><button style="width:44px;height:44px">m</button></span>
      <a class="site-header__logo site-header__name" href="/">Shop</a>
      <div class="site-header__tools">
        <span class="icon" style="width:44px;height:44px"></span>
        <shopify-store style="display:block"></shopify-store>
        <span class="icon" style="width:44px;height:44px"></span>
        <span class="icon" style="width:44px;height:44px"></span>
      </div>
    </div></header>`;
  return [...document.querySelectorAll(".site-header__tools .icon")].map((el) =>
    el.getBoundingClientRect(),
  );
};

afterEach(() => {
  document.body.innerHTML = "";
});

test("on a phone the search, account and cart icons sit edge to edge, evenly", async () => {
  await page.viewport(390, 800);
  const [search, account, cart] = render();
  expect(account.left - search.right).toBe(0);
  expect(cart.left - account.right).toBe(0);
});

test("the account icon turns the accent colour on hover, like the other icons", async () => {
  await page.viewport(390, 800);
  // The theme hides the account component until Shopify's script defines it.
  if (!customElements.get("shopify-account")) {
    customElements.define("shopify-account", class extends HTMLElement {});
  }
  document.body.innerHTML = `
    <style>
      :root { --color-accent: rgb(168, 65, 15); --control-h: 44px; --space-2xs: 4px; --space-xs: 8px; --space-m: 16px; --content-grid: 20px 1fr 20px; }
      ${stylesheet}
    </style>
    <header class="site-header"><div class="site-header__inner"><div class="site-header__tools">
      <shopify-account class="site-header__account"><span slot="signed-out-avatar" class="site-header__account-avatar">a</span></shopify-account>
    </div></div></header>`;
  const avatar = document.querySelector(".site-header__account-avatar");
  expect(getComputedStyle(avatar).color).not.toBe("rgb(168, 65, 15)");
  await userEvent.hover(avatar);
  expect(getComputedStyle(avatar).color).toBe("rgb(168, 65, 15)");
  await userEvent.unhover(avatar);
});

test("on a desktop the icons keep a small gap", async () => {
  await page.viewport(1366, 800);
  const [search, account] = render();
  expect(account.left - search.right).toBeGreaterThan(0);
});
