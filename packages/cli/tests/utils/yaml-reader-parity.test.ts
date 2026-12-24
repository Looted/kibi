import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { parseDocument } from "yaml";
import {
  parseYaml,
  stringifyYaml,
  writtenNode,
} from "../../src/utils/yaml-frontmatter.js";

// Kibi reads with js-yaml and writes and edits with yaml v2, so the two must
// agree on what a file says.

const KB = path.resolve(import.meta.dir, "../../../../.kb");

function readByEditor(text: string): unknown {
  const doc = parseDocument(text, { customTags: ["timestamp"], merge: true });
  if (doc.errors[0]) throw doc.errors[0];
  return doc.toJS();
}

/** Every `step`th file of a `.kb` folder, so the sample stays quick. */
function sample(folder: string, step: number): string[] {
  return readdirSync(path.join(KB, folder))
    .sort()
    .filter((_, index) => index % step === 0)
    .map((name) => readFileSync(path.join(KB, folder, name), "utf8"));
}

describe("YAML reader and writer parity", () => {
  test("reads this repository's knowledge base as the editor does", () => {
    const manifest = readFileSync(path.join(KB, "symbols.yaml"), "utf8");
    const frontMatter = ["requirements", "tests", "facts", "scenarios", "adr"]
      .flatMap((folder) => sample(folder, 60))
      .map((text) => /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? "");
    const texts = [
      manifest.slice(0, manifest.indexOf("\n  - id:", 100_000)),
      ...sample("relationships", 16),
      ...frontMatter,
    ];

    expect(texts.length).toBeGreaterThan(50);
    for (const text of texts) {
      expect(parseYaml(text)).toEqual(readByEditor(text));
    }
  });

  test("agrees on booleans, numbers, timestamps and merge keys", () => {
    for (const text of [
      "a: [yes, no, on, off, y, n, true, False, NULL, ~]",
      "a: [010, 0o17, 0x1F, 1_000, +12, 1e3, .inf, 1:30]",
      "a: 2026-10-07T13:40:00.000Z\nb: 2026-10-07\nc: '2026-10-07'",
      "base: &b {x: 1}\nuse: {<<: *b, y: 2}",
    ]) {
      expect(parseYaml(text)).toEqual(readByEditor(text));
    }
  });

  test("both refuse a duplicated key", () => {
    expect(() => parseYaml("a: 1\na: 2")).toThrow("duplicated mapping key");
    expect(() => readByEditor("a: 1\na: 2")).toThrow("Map keys must be unique");
  });

  test("the writer quotes text the reader would take for something else", () => {
    for (const text of [
      "0b1",
      "-0x1A",
      "+0x1A",
      "-0o7",
      "-0b1",
      "<<",
      "\uFEFF",
      "yes",
      "010",
      "1_000",
      "2026-10-07",
    ]) {
      const value = { [text]: [text, { a: text }] };
      expect(parseYaml(stringifyYaml(value))).toEqual(value);
      expect(parseYaml(stringifyYaml(value, { flowLevel: 1 }))).toEqual(value);
    }
  });

  test("the writer quotes text a YAML 1.1 reader would not take as text", () => {
    const words = ["y", "n", "yes", "no", "on", "off"].flatMap((word) => [
      word,
      word.toUpperCase(),
      word.charAt(0).toUpperCase() + word.slice(1),
    ]);
    for (const text of [...words, "12:30", "1:30:45", "-1:30", "1:30.5"]) {
      const value = { [text]: [text, { a: text }] };
      for (const written of [
        stringifyYaml(value),
        stringifyYaml(value, { flowLevel: 1 }),
      ]) {
        expect(written).not.toMatch(
          new RegExp(
            `(^|[[{ ])${text.replace(".", "\\.")}($|[\\]}:,\\n])`,
            "m",
          ),
        );
        expect(parseDocument(written, { version: "1.1" }).toJS()).toEqual(
          value,
        );
      }
    }
  });

  test("the writer leaves ordinary words and colons plain", () => {
    expect(stringifyYaml({ only: "yesterday", at: "a:30" })).toBe(
      "only: yesterday\nat: a:30\n",
    );
  });
});

test("a node written into an authored document is quoted as a written file", () => {
  const doc = parseDocument("kept: on\n");
  const value = { on: ["12:30", "plain", "on", 1], same: ["on"] };
  doc.set("new", writtenNode(doc, value));
  expect(doc.toString()).toBe(
    "kept: on\nnew:\n  'on':\n    - '12:30'\n    - plain\n    - 'on'\n    - 1\n  same:\n    - 'on'\n",
  );
  const shared = ["x"];
  doc.set("new", writtenNode(doc, { a: shared, b: shared }));
  expect(doc.toString()).not.toContain("&");
});
