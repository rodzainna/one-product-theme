import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

// Shopify lazy-loads an image by itself only far down a template, so the footer logo and
// a features background near the top load at once. These read the Liquid source, since
// the default test store has neither image.
const read = (path) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("images below the fold", () => {
  test("loads the footer logo lazily", () => {
    expect(read("blocks/_footer-about.liquid")).toMatch(
      /render 'image',[^%]*loading: 'lazy'/,
    );
  });

  test("preloads the features background when first, loads it lazily from the third section, and leaves the second alone", () => {
    const source = read("sections/features.liquid");
    expect(source).toMatch(/if section\.index == 1\s+assign preload = true/);
    expect(source).toMatch(
      /elsif section\.index > 2\s+assign image_loading = 'lazy'/,
    );
    expect(source).toMatch(
      /render 'image',[^%]*preload: preload, loading: image_loading/,
    );
  });
});
