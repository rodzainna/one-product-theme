import { afterEach, describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { ProductSelectEvent } from "@shopify/standard-events";
import badgeLiquid from "../../snippets/badge.liquid?raw";
import galleryLiquid from "../../snippets/product-gallery.liquid?raw";
import "../../assets/product-gallery.js";

const styles = (liquid) =>
  liquid.match(
    /{%-?\s*stylesheet\s*-?%}([\s\S]*?){%-?\s*endstylesheet\s*-?%}/,
  )?.[1] ?? "";
const stylesheet = styles(galleryLiquid) + styles(badgeLiquid);

const MEDIA = ["red", "blue", "video", "youtube"];
const TYPE = {
  red: "image",
  blue: "image",
  video: "video",
  youtube: "external_video",
};

const controls = `<div class="gallery__controls" data-gallery-controls>
  <div id="Gallery-sale" data-variant-region><span class="badge badge--sale badge--corner">Sale</span></div>
  <div class="gallery__buttons" data-gallery-buttons hidden>  <button type="button" class="icon-button gallery__control gallery__prev" aria-label="Previous media" data-gallery-prev></button>
  <button type="button" class="icon-button gallery__control gallery__next" aria-label="Next media" data-gallery-next></button>
  <button type="button" class="icon-button gallery__control gallery__zoom" aria-label="View full screen" data-gallery-zoom></button>
  </div>
</div>`;

const viewer = (
  slides = 2,
) => `<dialog class="dialog dialog--viewer" id="Viewer"><div class="dialog__body">
  <ul class="viewer__track">
    ${["red", "blue", "green"]
      .slice(0, slides)
      .map(
        (id) =>
          `<li class="viewer__slide" data-media-id="${id}"><div class="image" style="width: 300px; height: 200px; background: ${id}"></div></li>`,
      )
      .join("")}
  </ul>
  <button type="button" class="gallery__control viewer__prev" aria-label="Previous image" data-viewer-prev></button>
  <button type="button" class="gallery__control viewer__next" aria-label="Next image" data-viewer-next></button>
  <p class="viewer__count" data-viewer-count="__index__ / ${slides}"></p>
</div></dialog>`;

// The gallery as Liquid renders it, starting on `current`, marking `variantMedia` as the variant's.
const gallery = ({
  current = "red",
  variantMedia = "red",
  startFirst = false,
  slides = 2,
} = {}) => `
  <product-gallery class="gallery" id="Gallery" data-variant-media="${variantMedia}">
    <div class="gallery__stage">
    <ul class="gallery__track" aria-label="Product media">
      ${(startFirst
        ? [current, ...MEDIA.filter((id) => id !== current)]
        : MEDIA
      )
        .map((id) => {
          const body =
            id === "video"
              ? `<video src="data:video/mp4,"></video>`
              : id === "youtube"
                ? `<iframe src="about:blank?youtube" title="YouTube"></iframe>`
                : `<div class="image" style="aspect-ratio: 1; background: ${id}"></div>`;
          return `<li class="gallery__item" data-media-id="${id}" data-media-type="${TYPE[id]}" data-order="${MEDIA.indexOf(id)}" ${id === current ? "data-current" : ""}>${body}</li>`;
        })
        .join("")}
    </ul>
    ${controls}
    </div>
    <ul class="gallery__thumbs">
      ${MEDIA.map((id) => `<li><button type="button" class="gallery__thumb" data-media-id="${id}" aria-label="Show ${id}" aria-current="${id === current}"></button></li>`).join("")}
    </ul>
    ${viewer(slides)}
  </product-gallery>
`;

const render = (options) => {
  document.body.innerHTML = `
    <style>
      :root { --space-xs: 8px; --space-s: 12px; --space-xl: 32px; --radius-sm: 6px; --radius-card: 12px;
        --radius-full: 999px; --badge-pad: 4px; --duration: 0s; --ease: ease;
        --color-foreground: rgb(34, 34, 34); --color-background: rgb(255, 255, 255);
        --color-control-border: rgb(120, 120, 120); --color-button: rgb(143, 61, 22); --color-button-text: #fff;
        --badge-pad-x: 8px; --text-caption: 12px; --leading-tight: 1.2; --weight-ui: 600; --focus-ring: 2px solid blue; --focus-offset: 2px; }
      * { box-sizing: border-box; }
      body { margin: 0; }
      dialog.dialog--viewer { width: 400px; height: 300px; margin: auto; padding: 0; }
      .icon-button { width: 32px; height: 32px; padding: 0; }
      ${stylesheet}
    </style>
    <div class="shopify-section">${gallery(options)}<div id="Picker"></div></div>
  `;
  return document.getElementById("Gallery");
};

const current = () =>
  document.querySelector(".gallery__item[data-current]")?.dataset.mediaId;
const currentThumb = () =>
  document.querySelector('.gallery__thumb[aria-current="true"]')?.dataset
    .mediaId;

// Fires the picker's standard event; the promise resolves with the re-rendered section.
const pick = (variantMedia, { variant = {} } = {}) => {
  const { promise, resolve } = ProductSelectEvent.createPromise();
  document.getElementById("Picker").dispatchEvent(
    new ProductSelectEvent({
      product: { id: 1 },
      selectedOptions: [],
      promise,
    }),
  );
  const doc = new DOMParser().parseFromString(
    gallery({ variantMedia }),
    "text/html",
  );
  resolve({ variant, doc });
  return promise;
};

afterEach(async () => {
  document.body.removeAttribute("dir");
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  await page.viewport(414, 896);
});

describe("product-gallery on desktop", () => {
  const desktop = () => page.viewport(1200, 800);

  test("only the current media can be reached, and the row sits on it", async () => {
    await desktop();
    render({ current: "blue" });
    const items = [...document.querySelectorAll(".gallery__item")];
    expect(
      items.filter((item) => !item.inert).map((item) => item.dataset.mediaId),
    ).toEqual(["blue"]);
    const track = document.querySelector(".gallery__track");
    const blue = document.querySelector('[data-media-id="blue"]');
    expect(
      Math.abs(
        blue.getBoundingClientRect().left - track.getBoundingClientRect().left,
      ),
    ).toBeLessThan(2);
  });

  test("another media slides in: the row scrolls to it instead of swapping", async () => {
    await desktop();
    render();
    const track = document.querySelector(".gallery__track");
    expect(track.scrollLeft).toBe(0);
    document.getElementById("Gallery").show("blue");
    await expect.poll(() => track.scrollLeft).toBeGreaterThan(0);
    const blue = document.querySelector('[data-media-id="blue"]');
    await expect
      .poll(() =>
        Math.abs(
          blue.getBoundingClientRect().left -
            track.getBoundingClientRect().left,
        ),
      )
      .toBeLessThan(2);
    expect(blue.inert).toBe(false);
    expect(document.querySelector('[data-media-id="red"]').inert).toBe(true);
  });

  test("the media sit in the thumbnails' order even when the starting media is first in the markup", async () => {
    await desktop();
    render({ current: "video", startFirst: true });
    const left = (id) =>
      document.querySelector(`[data-media-id="${id}"]`).getBoundingClientRect()
        .left;
    expect(left("red")).toBeLessThan(left("blue"));
    expect(left("blue")).toBeLessThan(left("video"));
    expect(left("video")).toBeLessThan(left("youtube"));
    // The row opens on the starting media, not the first in order.
    const track = document.querySelector(".gallery__track");
    expect(
      Math.abs(left("video") - track.getBoundingClientRect().left),
    ).toBeLessThan(2);
    // Next goes by that order: from the video to the YouTube media.
    document.querySelector("[data-gallery-next]").click();
    expect(current()).toBe("youtube");
  });

  test("a thumbnail makes its media current and marks itself", async () => {
    await desktop();
    render();
    await userEvent.click(page.getByRole("button", { name: "Show blue" }));
    expect(current()).toBe("blue");
    expect(currentThumb()).toBe("blue");
    expect(
      document.querySelectorAll('.gallery__thumb[aria-current="true"]'),
    ).toHaveLength(1);
  });

  test("picking a variant jumps to the media the server marks as the variant's", async () => {
    await desktop();
    render();
    await pick("blue");
    await expect.poll(current).toBe("blue");
    expect(currentThumb()).toBe("blue");
  });

  test("a variant without its own media leaves the gallery where it is", async () => {
    await desktop();
    render({ current: "video" });
    await pick("");
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(current()).toBe("video");
  });

  test("a picker in another section doesn't move this gallery", async () => {
    await desktop();
    render();
    const other = document.createElement("div");
    other.className = "shopify-section";
    other.innerHTML = `<div id="Other"></div>`;
    document.body.append(other);
    const { promise, resolve } = ProductSelectEvent.createPromise();
    document
      .getElementById("Other")
      .dispatchEvent(new ProductSelectEvent({ product: { id: 2 }, promise }));
    resolve({
      variant: {},
      doc: new DOMParser().parseFromString(
        gallery({ variantMedia: "blue" }),
        "text/html",
      ),
    });
    await promise;
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(current()).toBe("red");
  });

  test("leaving a video pauses it", async () => {
    await desktop();
    render({ current: "video" });
    const pause = vi.spyOn(HTMLMediaElement.prototype, "pause");
    await userEvent.click(page.getByRole("button", { name: "Show red" }));
    expect(pause).toHaveBeenCalledTimes(1);
  });

  test("leaving a YouTube video asks its player to pause", async () => {
    await desktop();
    render({ current: "youtube" });
    const frame = document.querySelector("iframe");
    const post = vi.spyOn(frame.contentWindow, "postMessage");
    await userEvent.click(page.getByRole("button", { name: "Show red" }));
    expect(JSON.parse(post.mock.calls[0][0])).toMatchObject({
      func: "pauseVideo",
    });
  });

  test("the row doesn't scroll, so it isn't a tab stop", async () => {
    await desktop();
    render();
    await expect
      .poll(() =>
        document.querySelector(".gallery__track").hasAttribute("tabindex"),
      )
      .toBe(false);
  });
});

describe("product-gallery players", () => {
  const poster = (id, player) => `
    <li class="gallery__item" data-media-id="${id}" data-current>
      <div class="product-media">
        <button type="button" class="product-media__poster" aria-label="Play ${id}"></button>
        <template>${player}</template>
      </div>
    </li>`;
  const renderPoster = (player) => {
    document.body.innerHTML = `<div class="shopify-section"><product-gallery id="Gallery"><ul class="gallery__track">${poster("clip", player)}</ul></product-gallery></div>`;
  };

  test("a pressed poster becomes the player, which starts and takes focus", async () => {
    const play = vi
      .spyOn(HTMLMediaElement.prototype, "play")
      .mockResolvedValue(undefined);
    renderPoster(`<video controls src="data:video/mp4,"></video>`);
    await userEvent.click(page.getByRole("button", { name: "Play clip" }));
    expect(document.querySelector(".product-media__poster")).toBeNull();
    expect(document.querySelector("template")).toBeNull();
    expect(play).toHaveBeenCalledTimes(1);
    await expect.poll(() => document.activeElement.localName).toBe("video");
  });

  test("a YouTube poster becomes its iframe", async () => {
    renderPoster(
      `<iframe src="about:blank?youtube&autoplay=1" title="Clip"></iframe>`,
    );
    await userEvent.click(page.getByRole("button", { name: "Play clip" }));
    expect(document.querySelector("iframe").title).toBe("Clip");
    await expect.poll(() => document.activeElement.localName).toBe("iframe");
  });

  test("a tapped poster that isn't current becomes current", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    document.body.innerHTML = `<div class="shopify-section"><product-gallery id="Gallery"><ul class="gallery__track">
      <li class="gallery__item" data-media-id="a" data-current><div></div></li>
      <li class="gallery__item" data-media-id="clip"><div class="product-media">
        <button type="button" class="product-media__poster" aria-label="Play clip"></button>
        <template><video src="data:video/mp4,"></video></template></div></li>
    </ul></product-gallery></div>`;
    await userEvent.click(page.getByRole("button", { name: "Play clip" }));
    expect(current()).toBe("clip");
  });

  test("a 3D viewer takes focus on its keyboard control once defined, unless the shopper moved on", async () => {
    const model = (id, isCurrent) => `
      <li class="gallery__item" data-media-id="${id}" ${isCurrent ? "data-current" : ""}><div class="product-media">
        <button type="button" class="product-media__poster" aria-label="Load ${id}"></button>
        <template><model-viewer id="${id}"></model-viewer></template></div></li>`;
    document.body.innerHTML = `<div class="shopify-section"><product-gallery id="Gallery"><ul class="gallery__track">
      ${model("first", true)}${model("second", false)}</ul></product-gallery></div>`;
    await userEvent.click(page.getByRole("button", { name: "Load first" }));
    await userEvent.click(page.getByRole("button", { name: "Load second" }));
    // Stands in for <model-viewer>, which Shopify defines after it appears.
    customElements.define(
      "model-viewer",
      class extends HTMLElement {
        constructor() {
          super();
          this.focused = 0;
          this.attachShadow({ mode: "open" }).innerHTML =
            `<div tabindex="0" aria-label="Model"></div>`;
          this.shadowRoot.firstChild.addEventListener(
            "focus",
            () => this.focused++,
          );
        }
      },
    );
    const control = (id) =>
      document.getElementById(id).shadowRoot.activeElement?.ariaLabel ?? null;
    await expect.poll(() => control("second")).toBe("Model");
    expect(document.getElementById("first").focused).toBe(0);
  });
});

describe("the gallery markup", () => {
  test("renders one set of buttons on the starting media, and the viewer with the page's images", () => {
    expect(galleryLiquid).toMatch(/data-gallery-controls/);
    expect(galleryLiquid).toMatch(/gallery__control gallery__prev/);
    expect(galleryLiquid).toMatch(/gallery__control gallery__next/);
    expect(galleryLiquid).toMatch(/gallery__control gallery__zoom/);
    expect(galleryLiquid).toMatch(/class: 'dialog--viewer'/);
    // Two classes, so icon-button's own position, border and background can't win by load order.
    expect(stylesheet).toMatch(/\.icon-button\.gallery__control\s*\{/);
    // Only images go to the viewer; video and models keep their own players.
    expect(galleryLiquid).toMatch(/where: 'media_type', 'image'/);
    expect(galleryLiquid).toMatch(
      /data-media-type="\{\{ media\.media_type \}\}"/,
    );
  });
});

describe("product-gallery on a right-to-left page", () => {
  test("slides to the media that was asked for", async () => {
    await page.viewport(1200, 800);
    document.documentElement.dir = "rtl";
    render();
    document.getElementById("Gallery").show("blue");
    const track = document.querySelector(".gallery__track");
    const blue = document.querySelector('[data-media-id="blue"]');
    await expect
      .poll(() =>
        Math.abs(
          blue.getBoundingClientRect().left -
            track.getBoundingClientRect().left,
        ),
      )
      .toBeLessThan(2);
    document.documentElement.dir = "ltr";
  });
});

describe("product-gallery buttons", () => {
  const desktop = () => page.viewport(1200, 800);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const disabled = (name) =>
    document
      .querySelector(`[data-gallery-${name}]`)
      .getAttribute("aria-disabled");

  test("are shown once the script has run, and stay on the stage on desktop", async () => {
    await desktop();
    render({ current: "blue" });
    const box = document.querySelector("[data-gallery-controls]");
    expect(document.querySelector("[data-gallery-buttons]").hidden).toBe(false);
    expect(box.parentElement.classList.contains("gallery__stage")).toBe(true);
    document.getElementById("Gallery").show("red");
    expect(box.parentElement.classList.contains("gallery__stage")).toBe(true);
  });

  test("ride on the current media on phones, where the media is only part of the row", async () => {
    await page.viewport(390, 800);
    render({ current: "blue" });
    const box = document.querySelector("[data-gallery-controls]");
    expect(box.parentElement.dataset.mediaId).toBe("blue");
    document.getElementById("Gallery").show("red");
    expect(box.parentElement.dataset.mediaId).toBe("red");
  });

  test("the Sale badge sits in the media's top start corner, also on phones and right to left", async () => {
    const corner = () => {
      const badge = document
        .querySelector(".badge--corner")
        .getBoundingClientRect();
      const item = document
        .querySelector(".gallery__item[data-current]")
        .getBoundingClientRect();
      const stage = document
        .querySelector(".gallery__stage")
        .getBoundingClientRect();
      return { badge, item, stage };
    };
    await desktop();
    render({ current: "blue" });
    let { badge, stage } = corner();
    expect(Math.round(badge.left - stage.left)).toBe(8);
    expect(Math.round(badge.top - stage.top)).toBe(8);
    document.body.dir = "rtl";
    ({ badge, stage } = corner());
    expect(Math.round(stage.right - badge.right)).toBe(8);
    document.body.removeAttribute("dir");
    await page.viewport(390, 800);
    render({ current: "blue" });
    document.getElementById("Gallery").show("video");
    const { badge: phone, item } = corner();
    expect(Math.round(phone.left - item.left)).toBe(8);
    expect(Math.round(phone.top - item.top)).toBe(8);
  });

  test("Next and Previous follow the thumbnail order and the thumbnails follow them", async () => {
    await desktop();
    render();
    await userEvent.click(page.getByRole("button", { name: "Next media" }));
    expect(current()).toBe("blue");
    expect(currentThumb()).toBe("blue");
    await userEvent.click(page.getByRole("button", { name: "Previous media" }));
    expect(current()).toBe("red");
  });

  test("the first media has no Previous and the last no Next, but they stay on the page", async () => {
    await desktop();
    render();
    expect(disabled("prev")).toBe("true");
    expect(disabled("next")).toBe("false");
    document.getElementById("Gallery").show("youtube");
    expect(disabled("prev")).toBe("false");
    expect(disabled("next")).toBe("true");
    document.querySelector("[data-gallery-next]").click();
    expect(current()).toBe("youtube");
  });

  test("a button keeps keyboard focus when the buttons move to the next media", async () => {
    await desktop();
    render();
    const next = document.querySelector("[data-gallery-next]");
    next.focus();
    next.click();
    expect(current()).toBe("blue");
    expect(document.activeElement).toBe(next);
  });

  test("the magnify button shows for an image only", async () => {
    await desktop();
    render();
    const zoom = document.querySelector("[data-gallery-zoom]");
    expect(zoom.hidden).toBe(false);
    document.getElementById("Gallery").show("video");
    expect(zoom.hidden).toBe(true);
    document.getElementById("Gallery").show("blue");
    expect(zoom.hidden).toBe(false);
  });

  test("on phones they step through the row in the order it shows", async () => {
    await page.viewport(390, 800);
    render({ current: "blue" });
    await expect.poll(current).toBe("blue");
    // The row starts with the current media, so Next goes to the one after it in the row.
    const order = [...document.querySelectorAll(".gallery__item")].map(
      (item) => item.dataset.mediaId,
    );
    document.querySelector("[data-gallery-next]").click();
    await expect.poll(current).toBe(order[order.indexOf("blue") + 1]);
  });

  test("work out their ends again when the layout changes", async () => {
    await desktop();
    render();
    const prev = document.querySelector("[data-gallery-prev]");
    prev.setAttribute("aria-disabled", "false");
    await page.viewport(1000, 800);
    await expect.poll(() => prev.getAttribute("aria-disabled")).toBe("true");
  });

  test("a gallery without them (one media, no script output) still works", async () => {
    await desktop();
    render();
    document.querySelector("[data-gallery-controls]").remove();
    document.getElementById("Gallery").show("blue");
    expect(current()).toBe("blue");
    await wait(10);
  });
});

describe("product-gallery full screen viewer", () => {
  const viewerEl = () => document.getElementById("Viewer");
  const count = () => document.querySelector("[data-viewer-count]").textContent;

  test("the magnify button opens it on the current image", async () => {
    await page.viewport(1200, 800);
    render({ current: "blue" });
    document.querySelector("[data-gallery-zoom]").click();
    expect(viewerEl().open).toBe(true);
    await expect.poll(count).toBe("2 / 2");
    viewerEl().close();
  });

  test("its buttons and the arrow keys move between images and update the count", async () => {
    await page.viewport(1200, 800);
    render();
    document.querySelector("[data-gallery-zoom]").click();
    await expect.poll(count).toBe("1 / 2");
    expect(
      document
        .querySelector("[data-viewer-prev]")
        .getAttribute("aria-disabled"),
    ).toBe("true");
    document.querySelector("[data-viewer-next]").click();
    await expect.poll(count).toBe("2 / 2");
    expect(
      document
        .querySelector("[data-viewer-next]")
        .getAttribute("aria-disabled"),
    ).toBe("true");
    viewerEl().dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }),
    );
    await expect.poll(count).toBe("1 / 2");
    viewerEl().dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
    );
    await expect.poll(count).toBe("2 / 2");
    viewerEl().close();
  });

  test("quick presses of Next keep moving instead of repeating the same step", async () => {
    await page.viewport(1200, 800);
    render({ slides: 3 });
    document.querySelector("[data-gallery-zoom]").click();
    await expect.poll(count).toBe("1 / 3");
    const next = document.querySelector("[data-viewer-next]");
    next.click();
    next.click();
    await expect.poll(count).toBe("3 / 3");
    viewerEl().close();
  });

  test("closing it brings the gallery to the image last viewed", async () => {
    await page.viewport(1200, 800);
    render();
    document.querySelector("[data-gallery-zoom]").click();
    await expect.poll(count).toBe("1 / 2");
    document.querySelector("[data-viewer-next]").click();
    await expect.poll(count).toBe("2 / 2");
    viewerEl().close();
    await expect.poll(current).toBe("blue");
    expect(currentThumb()).toBe("blue");
  });
});

describe("product-gallery thumbnails", () => {
  test("the button clips the image to its own curve, so the corners are concentric", () => {
    render();
    const thumb = document.querySelector(".gallery__thumb");
    thumb.innerHTML = '<img alt="" width="64" height="64" />';
    const style = getComputedStyle(thumb);
    expect(style.overflow).toBe("hidden");
    expect(style.borderTopLeftRadius).toBe("6px");
    expect(style.borderTopWidth).toBe("2px");
    // A radius of its own would be too tight inside the border and leave a sliver at each corner.
    expect(getComputedStyle(thumb.querySelector("img")).borderRadius).toBe(
      "0px",
    );
  });

  test("the row scrolls, not the page, to bring the current thumbnail into view", async () => {
    await page.viewport(1200, 800);
    document.documentElement.style.height = "3000px";
    render();
    const row = document.querySelector(".gallery__thumbs");
    row.style.width = "120px";
    for (const thumb of row.querySelectorAll("button")) {
      thumb.style.width = thumb.style.height = "64px";
    }
    scrollTo(0, 200);
    document.getElementById("Gallery").show("youtube");
    const thumb = row.querySelector('[data-media-id="youtube"]');
    await expect
      .poll(() => {
        const box = thumb.getBoundingClientRect();
        const rowBox = row.getBoundingClientRect();
        return box.left >= rowBox.left - 1 && box.right <= rowBox.right + 1;
      })
      .toBe(true);
    expect(row.scrollLeft).toBeGreaterThan(0);
    expect(scrollY).toBe(200);
    document.documentElement.style.height = "";
  });
});

describe("product-gallery on phones", () => {
  const phone = () => page.viewport(390, 844);

  test("is a swipe row that takes keyboard focus, without thumbnails", async () => {
    await phone();
    render();
    const track = document.querySelector(".gallery__track");
    expect(track.scrollWidth).toBeGreaterThan(track.clientWidth);
    await expect.poll(() => track.tabIndex).toBe(0);
    expect(
      getComputedStyle(document.querySelector(".gallery__thumbs")).display,
    ).toBe("none");
  });

  test("picking a variant scrolls the row to its media, not the page", async () => {
    await phone();
    document.documentElement.style.height = "3000px";
    render();
    scrollTo(0, 100);
    await pick("video");
    // The row snaps each media to its centre.
    const centre = (element) => {
      const box = element.getBoundingClientRect();
      return Math.round(box.left + box.width / 2);
    };
    const track = document.querySelector(".gallery__track");
    const item = document.querySelector('[data-media-id="video"]');
    await expect
      .poll(() => Math.abs(centre(item) - centre(track)))
      .toBeLessThan(2);
    expect(scrollY).toBe(100);
    document.documentElement.style.height = "";
  });

  test("swiping makes the media in view current", async () => {
    await phone();
    render();
    const track = document.querySelector(".gallery__track");
    const item = document.querySelector('[data-media-id="video"]');
    track.scrollLeft = item.offsetLeft - track.offsetLeft;
    await expect.poll(current).toBe("video");
  });

  test("a media that only peeks in doesn't become current", async () => {
    await phone();
    render();
    const track = document.querySelector(".gallery__track");
    const [, second] = track.children;
    const width = second.clientWidth;
    // The second media mostly in view, the third not yet.
    track.style.scrollSnapType = "none";
    track.scrollLeft = second.offsetLeft - track.offsetLeft - width * 0.3;
    await expect.poll(current).toBe("blue");
    // Centring it lets the third peek in.
    track.scrollLeft =
      second.offsetLeft - track.offsetLeft - (track.clientWidth - width) / 2;
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(current()).toBe("blue");
  });
});
