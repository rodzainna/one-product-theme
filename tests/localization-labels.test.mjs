import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

// WCAG 2.5.3 (Label in Name): an option's accessible name has to start with its visible text,
// or a voice user can't say what they see. These read the Liquid source, so they check its shape.
const liquid = readFileSync(
  new URL("../snippets/localization-form.liquid", import.meta.url),
  "utf8",
);
const squash = (text) => text.replace(/\s+/g, " ");
const option = (name) =>
  squash(
    liquid.match(
      new RegExp(`<option\\s+value="{{ ${name}[\\s\\S]*?</option>`),
    )[0],
  );
const visibleText = (html) =>
  html.match(/>\s*{{-?\s*(.*?)\s*-?}}\s*<\/option>/)[1];
const label = (html) => html.match(/aria-label="([^"]*)"/)[1];

describe("country options", () => {
  const html = option("country.iso_code");

  test("show the country code and the currency code", () => {
    expect(visibleText(html)).toBe(
      "country.iso_code }} · {{ country.currency.iso_code",
    );
  });

  test("are named by that visible text first, then the escaped country name", () => {
    expect(label(html)).toBe(
      "{{ country.iso_code }} · {{ country.currency.iso_code }}, {{ country.name | escape }}",
    );
  });
});

describe("language options", () => {
  const html = option("language.iso_code");

  test("show the upper-cased language code", () => {
    expect(visibleText(html)).toBe("language.iso_code | upcase");
  });

  test("are named by that code first, then the language's own name, escaped", () => {
    expect(label(html)).toBe(
      "{{ language.iso_code | upcase }}, {{ language_first | append: language_rest | escape }}",
    );
  });
});
