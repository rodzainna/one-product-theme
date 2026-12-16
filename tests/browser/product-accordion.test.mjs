import { afterEach, describe, expect, test } from "vitest";
import "../../assets/accordion.js";
import criticalCss from "../../assets/critical.css?raw";
import blockLiquid from "../../blocks/_product-accordion.liquid?raw";
import featuredLiquid from "../../sections/featured-product.liquid?raw";
import productLiquid from "../../sections/product.liquid?raw";
import buyBoxLiquid from "../../snippets/buy-box.liquid?raw";
import iconLiquid from "../../snippets/icon.liquid?raw";
import itemLiquid from "../../snippets/accordion-item.liquid?raw";
import faqLiquid from "../../sections/faq.liquid?raw";
import faqCategoryLiquid from "../../blocks/_faq-category.liquid?raw";
import schemaLocale from "../../locales/en.default.schema.json";

const css = (liquid) =>
  liquid.match(
    /{%-?\s*stylesheet\s*-?%}([\s\S]*?){%-?\s*endstylesheet\s*-?%}/,
  )?.[1] ?? "";
const schema = JSON.parse(
  blockLiquid.match(/{%\s*schema\s*%}([\s\S]*?){%\s*endschema\s*%}/)[1],
);

const row = (title, icon = "") => `
  <details class="accordion__item details-slide" name="ProductInfo">
    <summary class="accordion__trigger">
      ${icon ? `<span class="accordion__lead">${icon}</span>` : ""}
      <h2 class="accordion__heading">${title}</h2>
      <span class="accordion__icon"><svg class="icon icon--sm" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></span>
    </summary>
    <div class="accordion__content"><p>Text</p></div>
  </details>`;
const leaf = `<svg class="icon" viewBox="0 0 24 24"><path d="M12 7v14"/></svg>`;

const render = (html) => {
  document.body.innerHTML = `
    <style>
      :root { --color-foreground: #222; --color-foreground-muted: #666; --color-accent: #35774f; --color-border: #ddd;
        --weight-ui: 600; --font-body: Arial, sans-serif; --text-body: 16px; --leading-tight: 1.2;
        --control-pad-m: 16px; --control-pad-xs: 8px; --radius-xs: 4px; --duration-medium: 0s; --ease: ease; --focus-offset: 2px; }
      body { margin: 0; font: 16px/1.5 Arial, sans-serif; }
      ${criticalCss}
      ${css(iconLiquid)}
      ${css(itemLiquid)}
    </style>${html}`;
};
const style = (selector, index = 0) =>
  getComputedStyle(document.querySelectorAll(selector)[index]);

afterEach(() => {
  document.body.innerHTML = "";
});

describe("the product accordion block", () => {
  test("is the shared accordion item, one open at a time, with a heading level that follows the h1", () => {
    expect(blockLiquid).toContain("render 'accordion-item'");
    expect(blockLiquid).toMatch(/group: group/);
    expect(blockLiquid).toContain("heading_level: 2");
    expect(blockLiquid).toContain("icon_html: icon_html");
    // Its look comes from the shared item, so every accordion in the theme matches.
    expect(css(blockLiquid)).toBe("");
  });

  test("can be added to the product and the featured product sections", () => {
    for (const section of [productLiquid, featuredLiquid]) {
      expect(section).toContain('{ "type": "_product-accordion" }');
    }
  });

  test("offers only icons the theme has, each with an editor label", () => {
    const setting = schema.settings.find((s) => s.id === "icon");
    for (const { value, label } of setting.options) {
      if (value !== "none") expect(iconLiquid).toContain(`when '${value}'`);
      const key = label.replace("t:", "").split(".");
      expect(schemaLocale[key[0]][key[1]][key[2]]).toBeTruthy();
    }
    expect(setting.options.map((o) => o.value)).toContain(setting.default);
  });

  test("takes an uploaded icon as well, and starts open or closed", () => {
    const ids = schema.settings.map((s) => s.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        "title",
        "content",
        "icon",
        "custom_icon",
        "open",
      ]),
    );
  });

  test("a blank title shows nothing, so it takes no space in the buy box", () => {
    expect(blockLiquid).toMatch(/title != blank[\s\S]*data-block-empty hidden/);
    expect(buyBoxLiquid).toContain(":has(> [data-block-empty])");
  });
});

describe("every accordion in the theme", () => {
  test("draws only its bottom line, on the last one too, with nothing above the first", () => {
    render(row("First") + row("Second"));
    for (let index = 0; index < 2; index++) {
      const item = style(".accordion__item", index);
      expect(item.borderTopWidth).toBe("0px");
      expect(item.borderBottomWidth).toBe("1px");
    }
    // No section overrides the shared item's lines.
    for (const liquid of [faqLiquid, faqCategoryLiquid, buyBoxLiquid]) {
      expect(css(liquid)).not.toMatch(/accordion__item\s*\{[^}]*border/);
    }
  });

  test("the buy box only adds a little space above its first accordion", () => {
    expect(css(buyBoxLiquid)).toMatch(
      /product-accordion\)\s*\{\s*margin-block-start: var\(--control-pad-xs\)/,
    );
  });
});

describe("the theme editor", () => {
  test("selecting a product accordion block opens it, wrapper and all", () => {
    document.body.innerHTML = `<div class="shopify-block"><div class="product-accordion">${row("Benefits")}</div></div>`;
    const block = document.querySelector(".shopify-block");
    block.dispatchEvent(
      new CustomEvent("shopify:block:select", { bubbles: true }),
    );
    expect(document.querySelector("details").open).toBe(true);
  });
});

describe("an accordion with an icon", () => {
  test("looks the same as one without: size, weight, colour and padding", () => {
    render(row("Benefits", leaf) + row("Shipping"));
    for (const property of [
      "fontSize",
      "fontWeight",
      "color",
      "paddingTop",
      "paddingBottom",
      "lineHeight",
    ]) {
      expect(style(".accordion__heading", 0)[property]).toBe(
        style(".accordion__heading", 1)[property],
      );
    }
    expect(style(".accordion__trigger", 0).paddingTop).toBe(
      style(".accordion__trigger", 1).paddingTop,
    );
  });

  test("puts a 20px icon before the title, level with it, and keeps the chevron at the end", () => {
    render(row("Benefits", leaf));
    const lead = document
      .querySelector(".accordion__lead .icon")
      .getBoundingClientRect();
    const heading = document
      .querySelector(".accordion__heading")
      .getBoundingClientRect();
    const chevron = document
      .querySelector(".accordion__icon")
      .getBoundingClientRect();
    const trigger = document
      .querySelector(".accordion__trigger")
      .getBoundingClientRect();
    expect(lead.width).toBe(20);
    // 0.5rem between the icon and the title.
    expect(heading.left - lead.right).toBeCloseTo(8, 0);
    expect(lead.top + lead.height / 2).toBeCloseTo(
      heading.top + heading.height / 2,
      0,
    );
    expect(trigger.right - chevron.right).toBeLessThanOrEqual(1);
  });
});
