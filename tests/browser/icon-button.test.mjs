import { afterEach, beforeEach, expect, test } from "vitest";
import { page, userEvent } from "vitest/browser";
import iconButtonLiquid from "../../snippets/icon-button.liquid?raw";

const stylesheet =
  iconButtonLiquid.match(
    /{%-?\s*stylesheet\s*-?%}([\s\S]*?){%-?\s*endstylesheet\s*-?%}/,
  )?.[1] ?? "";

beforeEach(() => {
  document.body.innerHTML = `
    <style>
      :root { --control-h: 44px; --control-h-sm: 32px; --radius-full: 999px; --duration: 0s; --ease: ease;
        --color-foreground: rgb(0, 0, 0); --color-accent: rgb(168, 65, 15); --color-hover: rgba(0, 0, 0, 0.08);
        --color-active: rgba(0, 0, 0, 0.14); --focus-ring-field: 2px solid rgb(168, 65, 15); --badge-size: 16px; --badge-pad: 4px; --color-background: #fff;
        --text-caption: 12px; --weight-ui: 600; --leading-none: 1; }
      body { color: var(--color-foreground); }
      ${stylesheet}
    </style>
    <button class="icon-button" type="button" aria-label="Search">s</button>
    <button class="icon-button" type="button" aria-label="Elsewhere">e</button>`;
});

afterEach(() => {
  document.body.innerHTML = "";
});

const style = (label) =>
  getComputedStyle(document.querySelector(`[aria-label="${label}"]`));

test("at rest the icon has no circle behind it and keeps the text colour", () => {
  expect(style("Search").backgroundColor).toBe("rgba(0, 0, 0, 0)");
  expect(style("Search").color).toBe("rgb(0, 0, 0)");
});

test("on hover the icon turns the accent colour and still has no circle", async () => {
  await userEvent.hover(page.getByRole("button", { name: "Search" }));
  expect(style("Search").color).toBe("rgb(168, 65, 15)");
  expect(style("Search").backgroundColor).toBe("rgba(0, 0, 0, 0)");
  await userEvent.unhover(page.getByRole("button", { name: "Search" }));
});

test.each([
  ["disabled", (button) => (button.disabled = true)],
  ["aria-disabled", (button) => button.setAttribute("aria-disabled", "true")],
])("a %s icon button keeps its colour on hover", async (_name, disable) => {
  const search = page.getByRole("button", { name: "Search" });
  disable(document.querySelector('[aria-label="Search"]'));
  await userEvent.hover(search, { force: true });
  expect(style("Search").color).toBe("rgb(0, 0, 0)");
  await userEvent.unhover(search);
});

test("the keyboard focus ring is a thin ring inside the button, not a wide halo", async () => {
  await userEvent.keyboard("{Tab}");
  const search = document.querySelector('[aria-label="Search"]');
  expect(document.activeElement).toBe(search);
  const ring = getComputedStyle(search);
  expect(ring.outlineWidth).toBe("2px");
  expect(ring.outlineOffset).toBe("-6px");
});
