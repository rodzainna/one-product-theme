import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, test } from "vitest";

// The editor's Add block list only shows blocks that have a preset, so a block a section
// accepts without one can't be added by a merchant.
const schemaOf = (file) => {
  const tag = readFileSync(file, "utf8").match(
    /{%-?\s*schema\s*-?%}([\s\S]*?){%-?\s*endschema\s*-?%}/,
  );
  return tag ? JSON.parse(tag[1]) : {};
};

const labels = JSON.parse(
  readFileSync("locales/en.default.schema.json", "utf8"),
);
const labelOf = (name) =>
  name.startsWith("t:")
    ? name
        .slice(2)
        .split(".")
        .reduce((node, key) => node?.[key], labels)
    : name;

const files = ["sections", "blocks"].flatMap((directory) =>
  readdirSync(directory)
    .filter((name) => name.endsWith(".liquid"))
    .map((name) => `${directory}/${name}`),
);

const accepted = files.flatMap((file) =>
  (schemaOf(file).blocks ?? [])
    .map((block) => block.type)
    .filter((type) => !type.startsWith("@"))
    .map((type) => [file, type]),
);

describe("the Add block list", () => {
  test("has sections that accept named blocks to check", () => {
    expect(accepted.length).toBeGreaterThan(10);
  });

  test.each(accepted)("%s can add %s", (_file, type) => {
    const file = `blocks/${type}.liquid`;
    expect(existsSync(file), `${file} exists`).toBe(true);
    expect(
      schemaOf(file).presets?.length,
      `${file} has a preset`,
    ).toBeGreaterThan(0);
  });

  test.each(accepted)("%s shows %s with a readable name", (_file, type) => {
    const [preset] = schemaOf(`blocks/${type}.liquid`).presets ?? [];
    expect(labelOf(preset?.name ?? "")).toEqual(expect.any(String));
    expect(labelOf(preset?.name ?? "")).not.toBe("");
  });
});
