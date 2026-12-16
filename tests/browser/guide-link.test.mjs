import { afterEach, describe, expect, test } from "vitest";
import criticalCss from "../../assets/critical.css?raw";
import iconLiquid from "../../snippets/icon.liquid?raw";
import pillGroupLiquid from "../../snippets/pill-group.liquid?raw";
import variantPickerLiquid from "../../blocks/_variant-picker.liquid?raw";

const css = (liquid) =>
  liquid.match(
    /{%-?\s*stylesheet\s*-?%}([\s\S]*?){%-?\s*endstylesheet\s*-?%}/,
  )?.[1] ?? "";

const book = `<svg class="icon icon--sm" viewBox="0 0 24 24"><path d="M12 7v14"/></svg>`;

const render = () => {
  document.body.innerHTML = `
    <style>
      :root { --color-foreground: #222; --color-accent: #35774f; --weight-ui: 700; --weight-body: 400;
        --text-small: 14px; --space-2xs: 4px; --space-xs: 8px; --space-s: 12px; --field-gap: 4px;
        --target-min: 24px; --control-h: 44px; --control-pad-y: 4px; --control-pad-m: 16px;
        --duration-medium: 0s; --ease: ease; font: 16px/1.5 Arial, sans-serif; }
      body { margin: 0; }
      legend { font-weight: 700; }
      ${criticalCss}
      ${css(iconLiquid)}
      ${css(pillGroupLiquid)}
    </style>
    <fieldset class="pill-group pill-group--aside">
      <legend>Flavor</legend>
      <div class="pill-group__aside">
        <button type="button" class="link-button link-button--quiet">${book}Flavor guide</button>
      </div>
      <div class="pill-group__row"></div>
    </fieldset>`;
  const box = (selector) =>
    document.querySelector(selector).getBoundingClientRect();
  return { box, style: (s) => getComputedStyle(document.querySelector(s)) };
};

afterEach(() => {
  document.body.innerHTML = "";
});

describe("the guide link beside an option label", () => {
  test("the variant picker builds it as a quiet link with the book icon", () => {
    expect(variantPickerLiquid).toContain(
      'class="link-button link-button--quiet"',
    );
    expect(variantPickerLiquid).toContain("render 'icon', name: 'book-open'");
    expect(iconLiquid).toContain("when 'book-open'");
  });

  test("is small and regular weight, in the accent colour, so it doesn't compete with the label", () => {
    const ui = render();
    const link = ui.style(".link-button");
    expect(link.fontSize).toBe("14px");
    expect(link.fontWeight).toBe("400");
    expect(link.color).toBe("rgb(53, 119, 79)");
    expect(ui.style("legend").fontWeight).toBe("700");
  });

  test("sits on the label's line with a gap, centred with it, and meets the 24px target", () => {
    const ui = render();
    const legend = ui.box("legend");
    const link = ui.box(".link-button");
    expect(link.left - legend.right).toBeGreaterThanOrEqual(12);
    expect(link.height).toBeGreaterThanOrEqual(24);
    expect(link.top + link.height / 2).toBeCloseTo(
      legend.top + legend.height / 2,
      0,
    );
  });

  test("keeps the icon beside the text, 16px", () => {
    const ui = render();
    expect(ui.box(".icon").width).toBe(16);
    const icon = ui.box(".icon");
    const link = ui.box(".link-button");
    expect(icon.top + icon.height / 2).toBeCloseTo(
      link.top + link.height / 2,
      0,
    );
  });
});
