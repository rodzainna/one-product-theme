/**
 * Shows one media at a time on desktop, chosen by its thumbnail, and keeps a swipe row on
 * phones. When another variant is picked (Shopify's standard `shopify:product:select`),
 * it jumps to the media the re-rendered section marks as the variant's. Media that leaves
 * view is paused. 3D models get Shopify's AR button through Shopify's XR feature.
 * Previous and next buttons float over the current media, with a magnify button for an image
 * that opens a full screen viewer; closing it brings the gallery to the image last viewed.
 */
import { openDialog } from "dialog";

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
// The same breakpoint as the gallery's styles: one media in view, thumbnails below.
const desktop = matchMedia("(min-width: 900px)");

// Videos and models that are playing stop when they're no longer the one in view.
const pause = (item) => {
  for (const video of item.querySelectorAll("video")) video.pause();
  for (const frame of item.querySelectorAll("iframe")) {
    const youtube = /youtube/.test(frame.src);
    frame.contentWindow?.postMessage(
      youtube
        ? JSON.stringify({ event: "command", func: "pauseVideo", args: "" })
        : JSON.stringify({ method: "pause" }),
      "*",
    );
  }
  for (const model of item.querySelectorAll("model-viewer")) model.pause?.();
};

export class ProductGallery extends HTMLElement {
  #section;
  #track;
  #stage;
  #observer;
  #resize;
  #controls;
  #viewer;
  #viewerTrack;
  #viewerObserver;
  #viewerCurrent = null;
  #viewerTarget = null;
  #settle = 0;

  connectedCallback() {
    this.#section = this.closest(".shopify-section") ?? document;
    this.#track = this.querySelector(".gallery__track");
    this.#stage = this.#track.parentElement;
    this.addEventListener("click", this.#onClick);
    desktop.addEventListener("change", this.#layout);
    this.#section.addEventListener("shopify:product:select", this.#onSelect);

    // On phones the row scrolls by swipe; the item mostly in view becomes the current one.
    // On desktop it only moves when a button or thumbnail asks, so nothing is guessed from it.
    this.#observer = new IntersectionObserver(this.#onIntersect, {
      root: this.#track,
      threshold: 0.6,
    });
    for (const item of this.items) this.#observer.observe(item);

    // A scrolling row needs to take keyboard focus; a row that doesn't scroll shouldn't.
    this.#resize = new ResizeObserver(() => {
      if (this.#scrolls && !desktop.matches) this.#track.tabIndex = 0;
      else this.#track.removeAttribute("tabindex");
      this.#layout();
    });
    this.#resize.observe(this.#track);

    this.#controls = this.querySelector("[data-gallery-controls]");
    const buttons = this.#controls?.querySelector("[data-gallery-buttons]");
    if (buttons) buttons.hidden = false;
    this.#setUpViewer();
    this.#layout();

    this.#setUpModels();
  }

  disconnectedCallback() {
    this.removeEventListener("click", this.#onClick);
    desktop.removeEventListener("change", this.#layout);
    this.#viewer?.removeEventListener("close", this.#onViewerClose);
    this.#viewer?.removeEventListener("keydown", this.#onViewerKey);
    this.#viewerObserver?.disconnect();
    this.#section.removeEventListener("shopify:product:select", this.#onSelect);
    this.#observer.disconnect();
    this.#resize.disconnect();
    clearTimeout(this.#settle);
  }

  get items() {
    return [...this.querySelectorAll(".gallery__item")];
  }

  get #scrolls() {
    return this.#track.scrollWidth > this.#track.clientWidth;
  }

  #onClick = (event) => {
    const control = event.target.closest(
      "[data-gallery-prev], [data-gallery-next], [data-gallery-zoom], [data-viewer-prev], [data-viewer-next]",
    );
    if (control) {
      if (control.getAttribute("aria-disabled") === "true") return;
      const { dataset } = control;
      if ("galleryPrev" in dataset) this.#step(-1);
      else if ("galleryNext" in dataset) this.#step(1);
      else if ("galleryZoom" in dataset) this.#openViewer();
      else this.#stepViewer("viewerPrev" in dataset ? -1 : 1);
      return;
    }
    const poster = event.target.closest(".product-media__poster");
    if (poster) return this.#loadPlayer(poster);
    const thumb = event.target.closest(".gallery__thumb");
    if (thumb) this.show(thumb.dataset.mediaId);
  };

  // Scrolls the thumbnail row, never the page, so the current thumbnail is in view.
  #reveal(thumb) {
    const row = thumb.closest(".gallery__thumbs");
    if (row.scrollWidth <= row.clientWidth) return;
    const rowBox = row.getBoundingClientRect();
    const box = thumb.getBoundingClientRect();
    if (box.left >= rowBox.left && box.right <= rowBox.right) return;
    row.scrollTo({
      left:
        row.scrollLeft +
        box.left -
        rowBox.left -
        (rowBox.width - box.width) / 2,
      behavior: reducedMotion.matches ? "auto" : "smooth",
    });
  }

  // A pressed poster becomes the player from its template, which then starts.
  #loadPlayer(poster) {
    const frame = poster.parentElement;
    const template = frame.querySelector("template");
    if (!template) return;
    // A tapped peeking media becomes current, so it's paused when the shopper moves on.
    const item = poster.closest(".gallery__item");
    if (!item.hasAttribute("data-current")) this.show(item.dataset.mediaId);
    poster.replaceWith(template.content.cloneNode(true));
    template.remove();
    const player = frame.querySelector("video, iframe, model-viewer");
    if (!player) return;
    // Shopify defines <model-viewer> once it sees one; until then it can't take focus.
    const ready = player.localName.includes("-")
      ? customElements.whenDefined(player.localName)
      : Promise.resolve();
    // <model-viewer> takes keyboard input on a control inside its open shadow root.
    ready.then(() => {
      // The shopper may have moved on while the viewer was loading.
      if (!item.hasAttribute("data-current")) return;
      const control = player.shadowRoot?.querySelector(
        '[tabindex]:not([tabindex="-1"])',
      );
      (control ?? player).focus({ preventScroll: true });
    });
    if (player instanceof HTMLVideoElement) player.play().catch(() => {});
  }

  #onSelect = async (event) => {
    const result = await event.promise?.catch(() => null);
    const fresh = result?.doc?.getElementById(this.id);
    const mediaId = fresh?.dataset.variantMedia;
    if (mediaId) this.show(mediaId);
  };

  #onIntersect = (entries) => {
    if (!this.#scrolls || desktop.matches) return;
    // Only a media at least 60% in view counts, never one that just peeks in.
    const visible = entries.find((entry) => entry.intersectionRatio >= 0.6);
    if (visible) this.#setCurrent(visible.target.dataset.mediaId);
  };

  // Desktop shows the media in the thumbnails' order, only the current one reachable, and keeps
  // the row on it; phones keep the row's own order, with the starting media first, and the swipe.
  #layout = () => {
    const current = this.items.find((item) =>
      item.hasAttribute("data-current"),
    );
    for (const item of this.items) {
      if (desktop.matches) item.style.order = item.dataset.order;
      else item.style.removeProperty("order");
      item.inert = desktop.matches && item !== current;
    }
    if (current && desktop.matches && this.#scrolls) {
      this.#track.scrollTo({
        left: this.#scrollFor(current),
        behavior: "instant",
      });
    }
    this.#sync(current);
  };

  /** Makes a media current and scrolls the row to it, which slides it into view. */
  show(mediaId) {
    const item = this.#setCurrent(mediaId);
    if (!item || !this.#scrolls) return;
    // Scroll the row only, never the page.
    const left = this.#scrollFor(item);
    this.#track.scrollTo({
      left,
      behavior: reducedMotion.matches ? "auto" : "smooth",
    });
    // On desktop a long glide can be cut short by the row's snapping (WebKit); land on the media then.
    clearTimeout(this.#settle);
    if (!desktop.matches) return;
    this.#settle = setTimeout(() => {
      const target = this.#scrollFor(item);
      if (
        item.hasAttribute("data-current") &&
        Math.abs(this.#track.scrollLeft - target) > 2
      ) {
        this.#track.scrollTo({ left: target, behavior: "instant" });
      }
    }, 1000);
  }

  // Where the row has to scroll to bring the item to its start edge, whichever way the page reads.
  #scrollFor(item) {
    return (
      this.#track.scrollLeft +
      item.getBoundingClientRect().left -
      this.#track.getBoundingClientRect().left
    );
  }

  // The ids in the order they sit in the row, which is the order the shopper moves through them.
  get #order() {
    return this.items
      .sort((a, b) => a.offsetLeft - b.offsetLeft)
      .map((item) => item.dataset.mediaId);
  }

  #step(by) {
    const ids = this.#order;
    const current = this.items.find((item) =>
      item.hasAttribute("data-current"),
    );
    const next = ids[ids.indexOf(current?.dataset.mediaId) + by];
    if (next) this.show(next);
  }

  // One set of buttons: on the stage on desktop, on the current media on phones, where the media
  // is only part of the row. Keyboard focus stays on the button used.
  #sync(current) {
    const controls = this.#controls;
    if (!controls || !current) return;
    const home = desktop.matches ? this.#stage : current;
    if (controls.parentElement !== home) {
      const focused = controls.contains(document.activeElement)
        ? document.activeElement
        : null;
      home.append(controls);
      focused?.focus({ preventScroll: true });
    }
    const ids = this.#order;
    const index = ids.indexOf(current.dataset.mediaId);
    const prev = controls.querySelector("[data-gallery-prev]");
    const next = controls.querySelector("[data-gallery-next]");
    prev?.setAttribute("aria-disabled", String(index <= 0));
    next?.setAttribute("aria-disabled", String(index >= ids.length - 1));
    const zoom = controls.querySelector("[data-gallery-zoom]");
    if (zoom) zoom.hidden = current.dataset.mediaType !== "image";
  }

  #setUpViewer() {
    this.#viewer = this.querySelector("dialog.dialog--viewer");
    if (!this.#viewer) return;
    this.#viewerTrack = this.#viewer.querySelector(".viewer__track");
    // The track is the keyboard stop; the body around it doesn't scroll.
    this.#viewer.querySelector(".dialog__body")?.removeAttribute("tabindex");
    this.#viewer.addEventListener("close", this.#onViewerClose);
    this.#viewer.addEventListener("keydown", this.#onViewerKey);
    // The slide mostly in view is the one being viewed.
    this.#viewerObserver = new IntersectionObserver(this.#onViewerIntersect, {
      root: this.#viewerTrack,
      threshold: 0.6,
    });
    for (const slide of this.#slides) this.#viewerObserver.observe(slide);
  }

  get #slides() {
    return [...(this.#viewerTrack?.querySelectorAll(".viewer__slide") ?? [])];
  }

  #openViewer() {
    const current = this.items.find((item) =>
      item.hasAttribute("data-current"),
    );
    this.#viewerCurrent = null;
    this.#viewerTarget = null;
    openDialog(this.#viewer);
    this.#goToSlide(current?.dataset.mediaId, "auto");
  }

  #goToSlide(mediaId, behavior) {
    const slide =
      this.#slides.find((item) => item.dataset.mediaId === mediaId) ??
      this.#slides[0];
    slide?.scrollIntoView({ inline: "start", block: "nearest", behavior });
    if (slide) this.#updateViewer(slide.dataset.mediaId);
  }

  // Steps from where the last step is heading, so quick presses keep moving instead of repeating.
  #stepViewer(by) {
    const slides = this.#slides;
    const from = this.#viewerTarget ?? this.#viewerCurrent;
    const index = slides.findIndex((slide) => slide.dataset.mediaId === from);
    const target = slides[index + by];
    if (!target) return;
    this.#viewerTarget = target.dataset.mediaId;
    target.scrollIntoView({
      inline: "start",
      block: "nearest",
      behavior: reducedMotion.matches ? "auto" : "smooth",
    });
  }

  #updateViewer(mediaId) {
    this.#viewerCurrent = mediaId;
    if (mediaId === this.#viewerTarget) this.#viewerTarget = null;
    const slides = this.#slides;
    const index = slides.findIndex(
      (slide) => slide.dataset.mediaId === mediaId,
    );
    const count = this.#viewer.querySelector("[data-viewer-count]");
    if (count) {
      count.textContent = count.dataset.viewerCount.replace(
        "__index__",
        String(index + 1),
      );
    }
    this.#viewer
      .querySelector("[data-viewer-prev]")
      ?.setAttribute("aria-disabled", String(index <= 0));
    this.#viewer
      .querySelector("[data-viewer-next]")
      ?.setAttribute("aria-disabled", String(index >= slides.length - 1));
  }

  #onViewerIntersect = (entries) => {
    const visible = entries.find((entry) => entry.intersectionRatio >= 0.6);
    if (visible) this.#updateViewer(visible.target.dataset.mediaId);
  };

  #onViewerKey = (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const rtl = getComputedStyle(this.#viewer).direction === "rtl";
    this.#stepViewer((event.key === "ArrowRight") !== rtl ? 1 : -1);
  };

  // The gallery follows to the image last viewed.
  #onViewerClose = () => {
    if (this.#viewerCurrent) this.show(this.#viewerCurrent);
  };

  #setCurrent(mediaId) {
    let current = null;
    for (const item of this.items) {
      const isCurrent = item.dataset.mediaId === mediaId;
      if (isCurrent) current = item;
      else if (item.hasAttribute("data-current")) pause(item);
      item.toggleAttribute("data-current", isCurrent);
      if (desktop.matches) item.inert = !isCurrent;
    }
    if (!current) return null;
    for (const thumb of this.querySelectorAll(".gallery__thumb")) {
      const isCurrent = thumb.dataset.mediaId === mediaId;
      thumb.setAttribute("aria-current", String(isCurrent));
      if (isCurrent) this.#reveal(thumb);
    }
    this.#sync(current);
    return current;
  }

  // shopify.dev "Support product media": Shopify's XR library adds the AR button's behaviour.
  #setUpModels() {
    const data = this.querySelector("script[data-models]");
    if (!data || !window.Shopify?.loadFeatures) return;
    const models = JSON.parse(data.textContent);
    const setUp = () => {
      window.ShopifyXR.addModels(models);
      window.ShopifyXR.setupXRElements();
    };
    window.Shopify.loadFeatures([
      {
        name: "shopify-xr",
        version: "1.0",
        onLoad: (errors) => {
          if (errors) return;
          if (window.ShopifyXR) setUp();
          else
            document.addEventListener("shopify_xr_initialized", setUp, {
              once: true,
            });
        },
      },
    ]);
  }
}

if (!customElements.get("product-gallery")) {
  customElements.define("product-gallery", ProductGallery);
}
