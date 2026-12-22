import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

// Liquid snippets can't return a value, so each of these picks the selected plan itself.
// They must pick the same one, or the Sale badge and the price disagree.
const FILES = [
  "blocks/_product-price.liquid",
  "blocks/_buy-buttons.liquid",
  "snippets/product-gallery.liquid",
];

const lookup = (file) => {
  const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  const match = source.match(
    /assign (\w+) = current_variant\.selected_selling_plan_allocation[\s\S]*?assign \1 = current_variant\.selling_plan_allocations\.first\s+endif/,
  );
  expect(match, `${file} has no selling plan lookup`).not.toBeNull();
  return match[0]
    .replace(new RegExp(`(?<![\\w.])${match[1]}(?![\\w])`, "g"), "ALLOCATION")
    .replaceAll("current_product", "product")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => !line.startsWith("#"))
    .join("\n");
};

describe("the selling plan lookup", () => {
  test("is the same wherever a page picks the selected plan", () => {
    const [first, ...others] = FILES.map(lookup);
    for (const other of others) expect(other).toBe(first);
  });
});
