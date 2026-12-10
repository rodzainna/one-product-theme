import { afterEach, expect, test } from "vitest";
import { page } from "vitest/browser";
import heroLiquid from "../../sections/hero.liquid?raw";
import imageLiquid from "../../snippets/image.liquid?raw";

const css = (source) =>
  source.match(
    /{%-?\s*stylesheet\s*-?%}([\s\S]*?){%-?\s*endstylesheet\s*-?%}/,
  )?.[1] ?? "";

const pixel =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40'/%3E";

afterEach(() => {
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});

test("an image inside a picture still fills the hero's media box", () => {
  const style = document.createElement("style");
  style.textContent = `${css(imageLiquid)}${css(heroLiquid)}`;
  document.head.append(style);
  document.body.innerHTML = `
    <div class="hero__media" style="position: absolute; inset: 0; width: 300px; height: 500px">
      <div class="image hero__image">
        <picture><source media="(max-width: 899px)" srcset="${pixel}"><img alt="" src="${pixel}" width="40" height="40"></picture>
      </div>
    </div>`;

  const img = document.querySelector("img").getBoundingClientRect();
  expect(getComputedStyle(document.querySelector("picture")).display).toBe(
    "contents",
  );
  expect(img.width).toBe(300);
  expect(img.height).toBe(500);
});

test.each([
  [390, "20% 80%"],
  [899, "20% 80%"],
  [900, "70% 10%"],
])(
  "at %ipx the image is placed at %s, the phone image's focal point only under 900px",
  async (width, position) => {
    await page.viewport(width, 800);
    const style = document.createElement("style");
    style.textContent = css(imageLiquid);
    document.head.append(style);
    document.body.innerHTML = `
      <div class="image image--cropped image--phone" style="--image-ratio: 1; --image-position-phone: 20% 80%;">
        <picture><img alt="" src="${pixel}" width="40" height="40" style="object-position: 70% 10%;"></picture>
      </div>`;

    expect(getComputedStyle(document.querySelector("img")).objectPosition).toBe(
      position,
    );
  },
);

test("a phone image without a focal point is centred, not placed at the main image's", async () => {
  await page.viewport(390, 800);
  const style = document.createElement("style");
  style.textContent = css(imageLiquid);
  document.head.append(style);
  document.body.innerHTML = `
    <div class="image image--cropped image--phone" style="--image-ratio: 1;">
      <picture><img alt="" src="${pixel}" width="40" height="40" style="object-position: 70% 10%;"></picture>
    </div>`;

  expect(getComputedStyle(document.querySelector("img")).objectPosition).toBe(
    "50% 50%",
  );
});
