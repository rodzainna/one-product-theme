import { afterEach, describe, expect, test } from "vitest";
import { page, userEvent } from "vitest/browser";
import "../../assets/accordion.js";
import criticalCss from "../../assets/critical.css?raw";
import itemLiquid from "../../snippets/accordion-item.liquid?raw";

const itemCss =
  itemLiquid.match(
    /{%-?\s*stylesheet\s*-?%}([\s\S]*?){%-?\s*endstylesheet\s*-?%}/,
  )?.[1] ?? "";

// Shopify wraps each theme block in a div, and the editor fires its events on that div.
const item = (question, { group = "faq", open = false } = {}) => `
  <div class="shopify-block"><details class="accordion__item details-slide" ${group ? `name="${group}"` : ""} ${open ? "open" : ""}>
    <summary class="accordion__trigger"><h3 class="accordion__heading">${question}</h3></summary>
    <div class="accordion__content"><p>Answer to ${question}</p></div>
  </details></div>`;

const render = (html) => {
  document.body.innerHTML = html;
  return [...document.querySelectorAll("details")];
};

const select = (element) =>
  element.dispatchEvent(
    new CustomEvent("shopify:block:select", { bubbles: true }),
  );

afterEach(() => {
  document.body.innerHTML = "";
});

describe("accordion items", () => {
  test("items with the same name open one at a time", async () => {
    const [first, second] = render(
      item("First", { open: true }) + item("Second"),
    );
    await userEvent.click(page.getByText("Second", { exact: true }));
    expect(second.open).toBe(true);
    expect(first.open).toBe(false);
  });

  test("items without a name stay open independently", async () => {
    const [first, second] = render(
      item("First", { group: "", open: true }) + item("Second", { group: "" }),
    );
    await userEvent.click(page.getByText("Second", { exact: true }));
    expect(first.open).toBe(true);
    expect(second.open).toBe(true);
  });

  test("selecting a block in the theme editor opens its item and closes the other", () => {
    const [first, second] = render(
      item("First", { open: true }) + item("Second"),
    );
    select(second.parentElement);
    expect(second.open).toBe(true);
    expect(first.open).toBe(false);
  });

  test("selecting a block that only contains items, such as a category, opens none of them", () => {
    const [first] = render(
      `<div class="shopify-block" id="category"><section>${item("First")}</section></div>`,
    );
    select(document.getElementById("category"));
    expect(first.open).toBe(false);
  });

  test("selecting a block that isn't an accordion item changes nothing", () => {
    const [first] = render(item("First") + "<div id='other'></div>");
    select(document.getElementById("other"));
    expect(first.open).toBe(false);
  });
});

describe("a long unbroken word in a question", () => {
  test("wraps beside the icon instead of pushing it off the screen", () => {
    document.body.innerHTML = `
      <style>${criticalCss} body { margin: 0 } ${itemCss}</style>
      <div id="list" style="width: 300px">
        <details class="accordion__item details-slide">
          <summary class="accordion__trigger">
            <h3 class="accordion__heading">${"Supercalifragilisticexpialidocious".repeat(3)}</h3>
            <span class="accordion__icon"><svg width="16" height="16"></svg></span>
          </summary>
        </details>
      </div>`;
    const list = document.getElementById("list").getBoundingClientRect();
    const icon = document
      .querySelector(".accordion__icon")
      .getBoundingClientRect();
    expect(icon.right).toBeLessThanOrEqual(list.right);
    expect(document.getElementById("list").scrollWidth).toBeLessThanOrEqual(
      300,
    );
  });
});

describe("opening and closing motion", () => {
  // Playwright's WebKit keeps a closing item's content only when it can animate content-visibility.
  const webkit =
    /AppleWebKit/.test(navigator.userAgent) &&
    !/Chrome/.test(navigator.userAgent);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const renderMoving = () =>
    render(
      `<style>:root { --duration-medium: 1s; --ease: linear; --control-pad-m: 12px; --control-pad-xs: 4px; }
        ${criticalCss} ${itemCss}</style>${item("First")}`,
    )[0];

  test("the answer grows open, and shrinks closed where the browser can", async () => {
    const details = renderMoving();
    const height = () => details.offsetHeight;
    const closed = height();
    details.querySelector("summary").click();
    await wait(300);
    const opening = height();
    expect(opening).toBeGreaterThan(closed);
    await wait(1000);
    const open = height();
    expect(opening).toBeLessThan(open);
    details.querySelector("summary").click();
    await wait(300);
    if (!webkit) {
      expect(height()).toBeGreaterThan(closed);
      expect(height()).toBeLessThan(open);
    }
    await expect.poll(height, { timeout: 3000 }).toBe(closed);
  });
});

describe("hover colour", () => {
  const styles = `<style>:root { --color-accent: rgb(168, 65, 15); --color-foreground-muted: rgb(90, 80, 70);
    --duration-medium: 0s; }\n${itemCss}</style>`;
  const colour = (element) => getComputedStyle(element).color;
  const accent = "rgb(168, 65, 15)";

  test("hovering a question colours it and its chevron, without an underline", async () => {
    const [details] = render(
      styles +
        item("First").replace(
          "</summary>",
          '<span class="accordion__icon">v</span></summary>',
        ),
    );
    const summary = details.querySelector("summary");
    const icon = details.querySelector(".accordion__icon");
    expect(colour(icon)).not.toBe(accent);
    await userEvent.hover(summary);
    expect(colour(summary)).toBe(accent);
    expect(colour(icon)).toBe(accent);
    expect(getComputedStyle(summary).textDecorationLine).toBe("none");
  });

  test("an open item keeps its question and chevron in the accent colour", () => {
    const [details] = render(
      styles +
        item("First", { open: true }).replace(
          "</summary>",
          '<span class="accordion__icon">v</span></summary>',
        ),
    );
    expect(colour(details.querySelector("summary"))).toBe(accent);
    expect(colour(details.querySelector(".accordion__icon"))).toBe(accent);
    expect(colour(details.querySelector("p"))).not.toBe(accent);
  });
});
