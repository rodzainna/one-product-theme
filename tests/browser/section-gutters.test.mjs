import { afterEach, describe, expect, test } from "vitest";
import { page } from "vitest/browser";
import compare from "../../sections/compare-table.liquid?raw";
import features from "../../sections/features.liquid?raw";
import reviewWall from "../../sections/review-wall.liquid?raw";
import testimonials from "../../sections/testimonials.liquid?raw";

const css = (source) =>
  source.match(
    /{%-?\s*stylesheet\s*-?%}([\s\S]*?){%-?\s*endstylesheet\s*-?%}/,
  )?.[1] ?? "";

// The section dots only show from 900px with a mouse, so a phone's page margin is the same on both sides.
const sections = [
  ["testimonials", testimonials, "testimonials"],
  ["review wall", reviewWall, "review-wall"],
  ["features", features, "features"],
  ["comparison table", compare, "compare"],
];

afterEach(() => {
  document.body.innerHTML = "";
});

describe.each(sections)("the %s content on a phone", (_name, source, root) => {
  test.each([320, 390, 600])("has equal margins at %ipx", async (width) => {
    await page.viewport(width, 800);
    document.body.innerHTML = `
      <style>
        :root { --space-xs: 8px; --space-s: 12px; --space-m: 16px; --space-l: 24px; --space-xl: 32px; --space-2xl: 48px;
          --content-grid: 20px 1fr 20px; --features-overlay: 50%; }
        body { margin: 0; }
        ${css(source)}
      </style>
      <section class="${root}"><div class="${root === "compare" ? "compare__content" : `${root}__content`}"><p>Content</p></div></section>`;
    const box = document
      .querySelector(`.${root} > [class$="__content"] > p`)
      .getBoundingClientRect();
    expect(box.left).toBe(20);
    expect(innerWidth - box.right).toBe(20);
  });
});
