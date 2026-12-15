import { afterAll, beforeAll, expect, test } from "vitest";
import { userEvent } from "vitest/browser";
import liquid from "../../blocks/_contact-link.liquid?raw";

const css = liquid.match(
  /{%-?\s*stylesheet\s*-?%}([\s\S]*?){%-?\s*endstylesheet\s*-?%}/,
)[1];

beforeAll(() => {
  document.body.innerHTML = `
    <style>:root { --color-foreground: rgb(0, 0, 0); --color-accent: rgb(168, 65, 15); --ease: ease; } ${css}</style>
    <p class="contact-link"><a href="#policy">Shipping policy</a></p>`;
});

afterAll(() => {
  document.body.innerHTML = "";
});

test("a contact link takes the accent colour on hover and stays underlined", async () => {
  const link = document.querySelector("a");
  expect(getComputedStyle(link).color).toBe("rgb(0, 0, 0)");
  await userEvent.hover(link);
  await expect
    .poll(() => getComputedStyle(link).color)
    .toBe("rgb(168, 65, 15)");
  expect(getComputedStyle(link).textDecorationLine).toBe("underline");
});
