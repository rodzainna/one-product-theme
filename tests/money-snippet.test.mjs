import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, test } from "vitest";

// Prices go through snippets/money.liquid, so the Currency codes setting reaches them.
// The others keep a Shopify filter on purpose: a total names its currency, structured data needs a bare number.
const OTHER_FILTERS = new Set([
  "snippets/money.liquid",
  "snippets/cart-summary.liquid",
  "snippets/meta-tags.liquid",
  "templates/gift_card.liquid",
]);

const files = ["layout", "sections", "snippets", "blocks", "templates"].flatMap(
  (directory) =>
    readdirSync(directory)
      .filter((name) => name.endsWith(".liquid"))
      .map((name) => `${directory}/${name}`),
);

describe("prices", () => {
  test.each(files.filter((file) => !OTHER_FILTERS.has(file)))(
    "%s formats them through the money snippet",
    (file) => {
      expect(readFileSync(file, "utf8")).not.toMatch(/\|\s*money(_\w+)?\b/);
    },
  );

  test("the snippet shows the code for other currencies unless the setting says otherwise", () => {
    const snippet = readFileSync("snippets/money.liquid", "utf8");
    expect(snippet).toMatch(/settings\.currency_codes == 'always'/);
    expect(snippet).toMatch(
      /settings\.currency_codes == 'other' and cart\.currency\.iso_code != shop\.currency/,
    );
  });

  test("prints nothing before the amount, so inline prices don't gain a space", () => {
    const snippet = readFileSync("snippets/money.liquid", "utf8");
    expect(snippet).toContain("{% enddoc -%}");
    // Prettier drops that dash, so it must leave the file alone.
    expect(readFileSync(".prettierignore", "utf8")).toContain(
      "snippets/money.liquid",
    );
  });

  test("the setting defaults to other currencies only", () => {
    const schema = JSON.parse(
      readFileSync("config/settings_schema.json", "utf8"),
    );
    const setting = schema
      .flatMap((group) => group.settings ?? [])
      .find(({ id }) => id === "currency_codes");
    expect(setting.default).toBe("other");
    expect(setting.options.map(({ value }) => value)).toEqual([
      "never",
      "other",
      "always",
    ]);
  });
});
