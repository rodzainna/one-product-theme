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

describe("hero phone image", () => {
  const hero = read("sections/hero.liquid");
  const image = read("snippets/image.liquid");
  const locale = JSON.parse(read("locales/en.default.schema.json"));

  test("is an optional picker that the hero passes to the image snippet", () => {
    expect(hero).toMatch(
      /"type": "image_picker",\s+"id": "phone_image",\s+"label": "t:labels\.phone_image",\s+"info": "t:info\.phone_image"/,
    );
    expect(hero).toMatch(/render 'image',[^%]*mobile_image: phone_image/);
    expect(locale.labels.phone_image).toBeTruthy();
    expect(locale.info.phone_image).toBeTruthy();
  });

  test("shows it in a picture source under the theme's 900px breakpoint", () => {
    expect(image).toMatch(/<source\s+media="\(max-width: 899px\)"/);
    expect(image).toMatch(/if mobile_image != blank/);
    expect(image).toMatch(/<\/picture>/);
  });

  test("passes the phone image's own focal point to the wrapper", () => {
    expect(image).toMatch(
      /assign mobile_position = mobile_image\.presentation\.focal_point/,
    );
    expect(image).toMatch(
      /if mobile_position != blank\s+assign wrapper_style = wrapper_style \| append: ' --image-position-phone: ' \| append: mobile_position/,
    );
    expect(image).toMatch(/style="{{ wrapper_style \| strip \| escape }}"/);
  });

  test("keeps the first-image priority but drops the preload, which cannot tell the two images apart", () => {
    expect(image).toMatch(
      /if mobile_image != blank\s+assign link_preload = false/,
    );
    expect(image).toMatch(/preload: link_preload/);
    expect(image).toMatch(/if preload\s+assign image_loading = 'eager'/);
  });
});
