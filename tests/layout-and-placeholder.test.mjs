import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

// The theme editor's empty featured product and the skip link's target only show in
// design mode or by keyboard, so these read the Liquid source.
const read = (path) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("main content", () => {
  test("shows no outline when the skip link focuses it", () => {
    expect(read("assets/critical.css")).toMatch(
      /#MainContent:focus-visible\s*{\s*outline:\s*none;/,
    );
  });
});

describe("featured product with none picked", () => {
  const section = read("sections/featured-product.liquid");

  test("shows the same empty gallery as a product page without media", () => {
    expect(section).toMatch(/render 'product-gallery'/);
    expect(section).not.toMatch(/placeholder_svg_tag/);
  });
});
