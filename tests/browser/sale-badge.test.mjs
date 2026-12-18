import { afterEach, describe, expect, test } from "vitest";
import criticalCss from "../../assets/critical.css?raw";
import badgeLiquid from "../../snippets/badge.liquid?raw";
import cardLiquid from "../../snippets/product-card.liquid?raw";
import priceLiquid from "../../snippets/price.liquid?raw";

const styles = (liquid) =>
  liquid.match(
    /{%-?\s*stylesheet\s*-?%}([\s\S]*?){%-?\s*endstylesheet\s*-?%}/,
  )?.[1] ?? "";

// A sale card as Liquid renders it: the badge on the image, the red sale price in the body.
const render = () => {
  document.body.innerHTML = `
    <style>
      :root { --space-xs: 8px; --space-s: 12px; --radius-sm: 6px; --radius-card: 12px;
        --color-background: #fff; --color-foreground: #000; --color-foreground-muted: #666;
        --color-border: #ccc; --color-control-border: #888; --color-hover: #eee;
        --color-button: rgb(143, 61, 22); --color-button-text: #fff; --color-sale: rgb(179, 38, 30);
        --badge-pad: 4px; --badge-pad-x: 8px; --control-pad-y: 4px; --control-pad-xs: 8px;
        --text-body: 16px; --text-caption: 12px; --leading-tight: 1.2; --leading-snug: 1.3; --weight-ui: 600; --weight-body: 400; }
      body { margin: 0; width: 300px; }
      ${criticalCss}
      ${styles(badgeLiquid)}
      ${styles(priceLiquid)}
      ${styles(cardLiquid)}
    </style>
    <article class="product-card linked-card">
      <div class="product-card__media">
        <span class="badge badge--sale badge--corner">Sale</span>
      </div>
      <div class="product-card__body">
        <h3 class="product-card__title"><a class="linked-card__link" href="#sale">Test sale</a></h3>
        <div class="price">
          <span class="price__sale">$15.00</span>
          <s class="price__compare">$20.00</s>
        </div>
      </div>
    </article>`;
};

afterEach(() => {
  document.body.removeAttribute("dir");
  document.body.innerHTML = "";
});

describe("a product card on sale", () => {
  test("shows the Sale badge in the image's top start corner, also right to left", () => {
    render();
    const badge = document.querySelector(".badge").getBoundingClientRect();
    const media = document
      .querySelector(".product-card__media")
      .getBoundingClientRect();
    expect(Math.round(badge.left - media.left)).toBe(8);
    expect(Math.round(badge.top - media.top)).toBe(8);
    document.body.dir = "rtl";
    const flipped = document.querySelector(".badge").getBoundingClientRect();
    const flippedMedia = document
      .querySelector(".product-card__media")
      .getBoundingClientRect();
    expect(Math.round(flippedMedia.right - flipped.right)).toBe(8);
  });

  test("leaves the badge to the card's link, so a click on it opens the card", () => {
    render();
    const badge = document.querySelector(".badge").getBoundingClientRect();
    const hit = document.elementFromPoint(
      badge.left + badge.width / 2,
      badge.top + badge.height / 2,
    );
    expect(hit.closest(".linked-card__link")).not.toBeNull();
  });

  test("turns the sale price red and leaves the old price muted", () => {
    render();
    const color = (selector) =>
      getComputedStyle(document.querySelector(selector)).color;
    expect(color(".price__sale")).toBe("rgb(179, 38, 30)");
    expect(color(".price__compare")).toBe("rgb(102, 102, 102)");
  });
});
