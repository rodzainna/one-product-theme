import { afterAll, beforeAll, expect, test } from "vitest";
import { userEvent } from "vitest/browser";
import liquid from "../../snippets/cart-line.liquid?raw";

const css = liquid.match(
  /{%-?\s*stylesheet\s*-?%}([\s\S]*?){%-?\s*endstylesheet\s*-?%}/,
)[1];

beforeAll(() => {
  document.body.innerHTML = `
    <style>:root { --color-foreground-muted: rgb(85, 85, 85); --color-error: rgb(143, 31, 19); --duration-medium: 0s; --ease: ease; } ${css}</style>
    <a class="cart-line__remove" href="#remove">Remove</a>`;
});

afterAll(() => {
  document.body.innerHTML = "";
});

test("the Remove link turns the error red on hover", async () => {
  const link = document.querySelector("a");
  expect(getComputedStyle(link).color).toBe("rgb(85, 85, 85)");
  await userEvent.hover(link);
  await expect
    .poll(() => getComputedStyle(link).color)
    .toBe("rgb(143, 31, 19)");
});
