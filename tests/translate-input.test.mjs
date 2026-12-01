import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, test } from "vitest";

// The t filter reads its input as a translation key, so a merchant's text sent through it renders
// as "Translation missing". Only a quoted key, or a variable holding one, may reach it.
const ARG = String.raw`(?:'[^']*'|"[^"]*"|[\w.\[\]-]+)`;
const FILTER = String.raw`\s*\|\s*\w+(?:\s*:\s*${ARG}(?:\s*,\s*(?:\w+\s*:\s*)?${ARG})*)?`;
const TRANSLATE = String.raw`\s*\|\s*t(?![\w])`;

const translateInputs = (source) =>
  [
    ...source.matchAll(new RegExp(`(${ARG}(?:${FILTER})*?)${TRANSLATE}`, "g")),
  ].map((match) => match[1]);

// Loop names over fixed lists, safe to append to a key's prefix.
const LOOP_SUFFIXES = ["group", "network"];

const isKey = (expression, assignments, seen = new Set()) => {
  const [base, ...filters] = expression.split("|").map((part) => part.trim());
  const suffixes = filters.map(
    (filter) => filter.match(/^append:\s*(.+)$/)?.[1],
  );
  const safeSuffix = (suffix) =>
    suffix !== undefined &&
    (LOOP_SUFFIXES.includes(suffix) || isKey(suffix, assignments, seen));
  if (!suffixes.every(safeSuffix)) return false;
  if (/^(['"])(?:(?!\1).)*\1$/.test(base)) return true;
  if (seen.has(base)) return false;
  const values = (assignments[base] ?? []).filter((value) => value !== "blank");
  return (
    values.length > 0 &&
    values.every((value) => isKey(value, assignments, new Set(seen).add(base)))
  );
};

// Inside a liquid tag each line is a statement; any other tag can wrap over several lines.
const statementsIn = (source) =>
  [...source.matchAll(/{%-?\s*([\s\S]*?)\s*-?%}/g)].flatMap(([, tag]) =>
    /^liquid\s/.test(tag) ? tag.split("\n") : [tag],
  );

const assignmentsIn = (source) => {
  const assignments = {};
  for (const statement of statementsIn(source)) {
    const [, name, value] =
      statement.match(/^\s*assign\s+(\w+)\s*=\s*([\s\S]+?)\s*$/) ?? [];
    if (name) (assignments[name] ??= []).push(value);
    // A captured value is built text, never a key.
    const captured = statement.match(/^\s*capture\s+(\w+)/)?.[1];
    if (captured) (assignments[captured] ??= []).push("<captured>");
  }
  return assignments;
};

const markup = (source) =>
  source.replace(
    /{%-?\s*(schema|stylesheet|javascript|doc|comment)\s*-?%}[\s\S]*?{%-?\s*end\1\s*-?%}/g,
    "",
  );

const files = ["layout", "sections", "snippets", "blocks", "templates"].flatMap(
  (directory) =>
    readdirSync(directory)
      .filter((name) => name.endsWith(".liquid"))
      .map((name) => `${directory}/${name}`),
);

const sources = files.map((file) => ({
  file,
  source: markup(readFileSync(file, "utf8")),
}));

describe("the key check", () => {
  const assignments = {
    fixed: ["'products.product.tax_included'"],
    cleared: ["blank", "'products.product.tax_included'"],
    built: ["'footer.networks.' | append: network"],
    setting: ["block.settings.label"],
    mixed: ["'a.key'", "block.settings.label"],
    empty: ["blank"],
    loop: ["loop"],
    appended: ["'' | append: block.settings.label"],
  };
  test.each([
    ["'a.key' | t", true],
    ["fixed | t", true],
    ["cleared | t: count: 2", true],
    ["built | t", true],
    ["block.settings.label | default: 'a.key' | t", false],
    ["block.settings.label | t", false],
    ["text | replace: 'a', 'b' | t", false],
    ["setting | t", false],
    ["mixed | t", false],
    ["empty | t", false],
    ["loop | t", false],
    ["missing | t", false],
    ["'a.' | append: network | t", true],
    ["'a.' | append: block.settings.label | t", false],
    ["'' | append: setting | t", false],
    ["appended | t", false],
  ])("%s passes: %s", (expression, expected) => {
    const inputs = translateInputs(`{{ ${expression} }}`);
    expect(inputs).toHaveLength(1);
    expect(isKey(inputs[0], assignments)).toBe(expected);
  });
});

describe("the assignment reader", () => {
  test.each([
    [
      "an assign wrapped over lines",
      "{%- assign k = 'a.key'\n  | default: block.settings.label -%}{{ k | t }}",
    ],
    [
      "a capture after a key",
      "{% assign k = 'a.key' %}{% capture k %}{{ label }}{% endcapture %}{{ k | t }}",
    ],
    [
      "a capture in a liquid tag",
      "{% liquid\n assign k = 'a.key'\n capture k\n echo label\n endcapture\n%}{{ k | t }}",
    ],
  ])("sees %s", (_label, source) => {
    expect(isKey("k", assignmentsIn(source))).toBe(false);
  });

  test("reads a liquid tag line by line", () => {
    const source = "{% liquid\n assign k = 'a.key'\n echo k\n%}";
    expect(assignmentsIn(source)).toEqual({ k: ["'a.key'"] });
  });
});

describe("the t filter", () => {
  test("has every use in the theme checked", () => {
    for (const { file, source } of sources) {
      const uses = source.match(new RegExp(TRANSLATE, "g")) ?? [];
      expect(translateInputs(source), file).toHaveLength(uses.length);
    }
  });

  test.each(sources.map(({ file, source }) => [file, source]))(
    "in %s only gets translation keys",
    (_file, source) => {
      const assignments = assignmentsIn(source);
      expect(
        translateInputs(source).filter((input) => !isKey(input, assignments)),
      ).toEqual([]);
    },
  );
});
