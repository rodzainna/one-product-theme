import { afterEach, describe, expect, test } from "vitest";
import criticalCss from "../../assets/critical.css?raw";
import buyBox from "../../snippets/buy-box.liquid?raw";
import pillGroup from "../../snippets/pill-group.liquid?raw";

const css = (liquid) =>
  liquid.match(
    /{%-?\s*stylesheet\s*-?%}([\s\S]*?){%-?\s*endstylesheet\s*-?%}/,
  )[1];

const render = (styles, html) => {
  document.body.innerHTML = `<style>${criticalCss} :root { --space-s: 12px; --space-xs: 8px; --field-gap: 8px; } ${styles}</style>${html}`;
};

afterEach(() => {
  document.body.innerHTML = "";
});

describe("the cursor", () => {
  test.each([
    ["a button", `<button type="button">Go</button>`, "button"],
    ["a summary", `<details><summary>Open</summary></details>`, "summary"],
    ["a dropdown", `<select><option>One</option></select>`, "select"],
    ["a checkbox", `<input type="checkbox">`, "input"],
    [
      "a checkbox's label",
      `<label><input type="checkbox"> Yes</label>`,
      "label",
    ],
    ["a label for a field", `<label for="name">Name</label>`, "label"],
    ["a suggestion", `<div role="option">Tea</div>`, "div"],
  ])("is a pointer over %s", (_, html, selector) => {
    render("", html);
    expect(getComputedStyle(document.querySelector(selector)).cursor).toBe(
      "pointer",
    );
  });

  test("is not a pointer over a disabled button", () => {
    render("", `<button type="button" disabled>Go</button>`);
    expect(getComputedStyle(document.querySelector("button")).cursor).not.toBe(
      "pointer",
    );
  });
});

describe("the product details column", () => {
  test("a block with nothing to show takes no gap", () => {
    render(
      css(buyBox),
      `<div class="buy-box__info">
        <div class="shopify-block" id="title">Text from an app, with no element of its own</div>
        <div class="shopify-block"><div data-block-empty hidden></div></div>
        <div class="shopify-block"><variant-picker hidden></variant-picker></div>
        <div class="shopify-block"><div data-variant-region></div><script></script></div>
        <div class="shopify-block" id="price"><div data-variant-region>$8.00</div></div>
      </div>`,
    );
    const box = (id) => document.getElementById(id).getBoundingClientRect();
    expect(box("price").top - box("title").bottom).toBe(12);
  });

  test("an option's guide button follows its name instead of sitting at the far end", () => {
    render(
      css(pillGroup),
      `<div style="width: 500px"><fieldset class="pill-group pill-group--aside">
        <legend>Flavor</legend>
        <div class="pill-group__aside"><button type="button" class="link-button">Flavor guide</button></div>
        <div class="pill-group__row"></div>
      </fieldset></div>`,
    );
    const legend = document.querySelector("legend").getBoundingClientRect();
    const guide = document.querySelector("button").getBoundingClientRect();
    expect(guide.left - legend.right).toBeCloseTo(12, 0);
    expect(guide.top).toBeLessThan(legend.bottom);
  });
});
