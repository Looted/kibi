/// <reference types="bun-types" />
import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  getFileLinkedEntityIds,
  getFileLinkedTargetsByType,
  parseSymbolsYaml,
} from "../src/file-entity-links";

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

function workspace(symbols?: string[]): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-oc-fel-mut-"));
  roots.push(root);
  if (symbols) {
    fs.mkdirSync(path.join(root, ".kb"));
    fs.writeFileSync(
      path.join(root, ".kb", "symbols.yaml"),
      symbols.join("\n"),
    );
  }
  return root;
}

function row(
  id: string,
  sourceFile: string,
  links: string[] = [],
  relationships: Array<{ type: string; target: string }> = [],
) {
  return { id, sourceFile, links, relationships };
}

describe("parseSymbolsYaml", () => {
  test("trims ids, source files, types and targets in valid YAML", () => {
    expect(
      parseSymbolsYaml(
        [
          "symbols:",
          "  - id: '  SYM-a  '",
          "    sourceFile: '  src/a.ts  '",
          "    relationships:",
          "      - type: '  implements  '",
          "        target: '  REQ-a  '",
          "      - type: covered_by",
          "        target: REQ-b",
        ].join("\n"),
      ),
    ).toStrictEqual([
      row(
        "SYM-a",
        "src/a.ts",
        [],
        [
          { type: "implements", target: "REQ-a" },
          { type: "covered_by", target: "REQ-b" },
        ],
      ),
    ]);
  });

  test("reads CRLF manifests and bare top-level arrays", () => {
    expect(
      parseSymbolsYaml(
        [
          "symbols:",
          "  - id: SYM-a",
          "    sourceFile: src/a.ts",
          "    links:",
          "      - REQ-l",
          "    relationships:",
          "      - type: implements",
          "        target: REQ-a",
          "",
        ].join("\r\n"),
      ),
    ).toStrictEqual([
      row(
        "SYM-a",
        "src/a.ts",
        ["REQ-l"],
        [{ type: "implements", target: "REQ-a" }],
      ),
    ]);

    expect(
      parseSymbolsYaml(
        ["- id: SYM-bare", "  sourceFile: src/bare.ts"].join("\n"),
      ),
    ).toStrictEqual([row("SYM-bare", "src/bare.ts")]);
  });

  test("reads flow-layout YAML entries and inline links/relationships", () => {
    expect(
      parseSymbolsYaml(
        [
          "symbols:",
          "  - { id: SYM-a, sourceFile: src/a.ts, links: [REQ-inline], relationships: [{ type: implements, target: REQ-y }] }",
          "  - id: SYM-b",
          "    sourceFile: src/b.ts",
          "    links:",
          "      - REQ-b",
          "    relationships:",
          "      - type: implements",
          "        target: REQ-c",
        ].join("\n"),
      ),
    ).toStrictEqual([
      row(
        "SYM-a",
        "src/a.ts",
        ["REQ-inline"],
        [{ type: "implements", target: "REQ-y" }],
      ),
      row(
        "SYM-b",
        "src/b.ts",
        ["REQ-b"],
        [{ type: "implements", target: "REQ-c" }],
      ),
    ]);
  });

  test("link items are filtered to whole REQ ids", () => {
    expect(
      parseSymbolsYaml(
        [
          "symbols:",
          "  - id: SYM-a",
          "    sourceFile: src/a.ts",
          "    links:",
          "      - '  REQ-wide  '",
          "      - REQ-x extra",
          "      - SCEN-x",
          "      - REQ-ok",
        ].join("\n"),
      ),
    ).toStrictEqual([row("SYM-a", "src/a.ts", ["REQ-wide", "REQ-ok"])]);
  });

  test("relationships need both a type and a target", () => {
    expect(
      parseSymbolsYaml(
        [
          "symbols:",
          "  - id: SYM-a",
          "    sourceFile: src/a.ts",
          "    relationships:",
          "      - type: ''",
          "        target: REQ-no-type",
          "      - type: no-target",
          "        target: ''",
          "      - type: no-target-line",
          "      - type: implements",
          "        target: REQ-a",
        ].join("\n"),
      ),
    ).toStrictEqual([
      row("SYM-a", "src/a.ts", [], [{ type: "implements", target: "REQ-a" }]),
    ]);
  });

  test("values of the wrong shape are left out without losing the rest", () => {
    expect(
      parseSymbolsYaml(
        [
          "symbols:",
          "  -",
          "  - just text",
          "  - sourceFile: src/no-id.ts",
          "  - id: 5",
          "    sourceFile: src/number-id.ts",
          "  - id: SYM-number-source",
          "    sourceFile: 5",
          "  - id: SYM-a",
          "    sourceFile: src/a.ts",
          "    links: [5, REQ-ok, xREQ-prefixed]",
          "    relationships:",
          "      -",
          "      - target: REQ-no-type-key",
          "      - type: implements",
          "      - { type: 7, target: REQ-number-type }",
          "      - { type: implements, target: 7 }",
          "      - { type: implements, target: REQ-a }",
        ].join("\n"),
      ),
    ).toStrictEqual([
      row(
        "SYM-a",
        "src/a.ts",
        ["REQ-ok"],
        [{ type: "implements", target: "REQ-a" }],
      ),
    ]);
    expect(parseSymbolsYaml("symbols: 3")).toStrictEqual([]);
    expect(parseSymbolsYaml("other: true")).toStrictEqual([]);
    expect(parseSymbolsYaml("")).toStrictEqual([]);
  });

  test("entries need a non-blank id and source file, and malformed YAML returns empty", () => {
    expect(
      parseSymbolsYaml(
        [
          "symbols:",
          "  - id: ''",
          "    sourceFile: src/blank-id.ts",
          "  - id: SYM-no-source",
          "  - id: SYM-blank-source",
          "    sourceFile: ''",
          "  - id: SYM-ok",
          "    sourceFile: src/ok.ts",
        ].join("\n"),
      ),
    ).toStrictEqual([row("SYM-ok", "src/ok.ts")]);
    expect(parseSymbolsYaml(":::not valid yaml::: [")).toStrictEqual([]);
    const broken = [
      "symbols:",
      "  - id: SYM-ok",
      "    sourceFile: src/ok.ts",
      "  - [unclosed",
    ].join("\n");
    const errors: unknown[] = [];
    expect(
      parseSymbolsYaml(broken, (error) => errors.push(error)),
    ).toStrictEqual([row("SYM-ok", "src/ok.ts")]);
    expect(errors).toHaveLength(1);
  });
});

describe("getFileLinkedEntityIds", () => {
  test("the manifest is read again only when its time or size changes", () => {
    const linked = (req: string) => [
      "  - id: SYM-a",
      "    sourceFile: src/a.ts",
      "    links:",
      `      - ${req}`,
    ];
    const root = workspace(linked("REQ-one"));
    const manifest = path.join(root, ".kb", "symbols.yaml");
    const write = (req: string, seconds: number) => {
      fs.writeFileSync(manifest, linked(req).join("\n"));
      fs.utimesSync(manifest, seconds, seconds);
      return getFileLinkedEntityIds(root, "src/a.ts").ids;
    };
    expect(write("REQ-one", 1000)).toStrictEqual(["REQ-one"]);
    // Same time and size: the rows already read are served.
    expect(write("REQ-two", 1000)).toStrictEqual(["REQ-one"]);
    expect(write("REQ-two", 2000)).toStrictEqual(["REQ-two"]);
    expect(write("REQ-three", 2000)).toStrictEqual(["REQ-three"]);
  });

  const lanes = [
    ["requirements", "REQ"],
    ["scenarios", "SCEN"],
    ["tests", "TEST"],
    ["adr", "ADR"],
    ["flags", "FLAG"],
    ["events", "EVT"],
    ["facts", "FACT"],
  ] as const;

  test.each(lanes)("a %s document maps to its own id", (lane, prefix) => {
    const root = workspace();
    expect(
      getFileLinkedEntityIds(root, `.kb/${lane}/nested/${prefix}-x_1.md`),
    ).toStrictEqual({ ids: [`${prefix}-x_1`], source: "doc-path" });
  });

  test("doc names must be whole entity file names under a doc root", () => {
    const root = workspace([
      "  - id: SYM-a",
      "    sourceFile: .kb/requirements/xREQ-a.md",
      "    links:",
      "      - REQ-from-symbols",
    ]);
    expect(
      getFileLinkedEntityIds(root, ".kb/requirements/xREQ-a.md"),
    ).toStrictEqual({ ids: ["REQ-from-symbols"], source: "symbols" });
    for (const relPath of [
      ".kb/requirements/REQ-a.mdx",
      ".kb/requirements/REQ-a.md.bak",
      ".kb/requirementsX/REQ-a.md",
      ".kb/symbols.yaml/REQ-a.md",
      "docs/REQ-a.md",
      "REQ-a.md",
    ]) {
      expect(getFileLinkedEntityIds(root, relPath)).toStrictEqual({
        ids: [],
        source: "none",
      });
    }
  });

  test("absolute paths inside the worktree are matched relative to it", () => {
    const root = workspace([
      "  - id: SYM-a",
      "    sourceFile: src/a.ts",
      "    links:",
      "      - REQ-a",
    ]);
    expect(
      getFileLinkedEntityIds(root, path.join(root, "src", "a.ts")),
    ).toStrictEqual({ ids: ["REQ-a"], source: "symbols" });
    expect(
      getFileLinkedEntityIds(root, path.join(root, ".kb", "adr", "ADR-1.md")),
    ).toStrictEqual({ ids: ["ADR-1"], source: "doc-path" });
  });

  test("relationships by priority, then links, deduplicated and capped at three", () => {
    const root = workspace([
      "  - id: SYM-a",
      "    sourceFile: src/a.ts",
      "    links:",
      "      - REQ-link",
      "    relationships:",
      "      - type: executable_for",
      "        target: REQ-exec",
      "      - type: covered_by",
      "        target: REQ-cov",
      "      - type: other",
      "        target: REQ-other",
      "  - id: SYM-b",
      "    sourceFile: src/a.ts",
      "    relationships:",
      "      - type: implements",
      "        target: REQ-impl",
      "      - type: covered_by",
      "        target: REQ-impl",
    ]);
    expect(getFileLinkedEntityIds(root, "src/a.ts")).toStrictEqual({
      ids: ["REQ-impl", "REQ-cov", "REQ-exec"],
      source: "symbols",
    });
  });

  test("links fill up after relationships, without duplicates", () => {
    const root = workspace([
      "  - id: SYM-a",
      "    sourceFile: src/a.ts",
      "    links:",
      "      - REQ-impl",
      "      - REQ-l1",
      "      - REQ-l1",
      "    relationships:",
      "      - type: implements",
      "        target: REQ-impl",
    ]);
    expect(getFileLinkedEntityIds(root, "src/a.ts")).toStrictEqual({
      ids: ["REQ-impl", "REQ-l1"],
      source: "symbols",
    });
  });

  test("a listed file without links reports symbols with no ids", () => {
    const root = workspace(["  - id: SYM-a", "    sourceFile: src/a.ts"]);
    expect(getFileLinkedEntityIds(root, "src/a.ts")).toStrictEqual({
      ids: [],
      source: "symbols",
    });
  });

  test("files missing from the manifest, or no manifest, report none", () => {
    const root = workspace(["  - id: SYM-a", "    sourceFile: src/a.ts"]);
    expect(getFileLinkedEntityIds(root, "src/b.ts")).toStrictEqual({
      ids: [],
      source: "none",
    });
    expect(getFileLinkedEntityIds(workspace(), "src/a.ts")).toStrictEqual({
      ids: [],
      source: "none",
    });
  });
});

describe("getFileLinkedTargetsByType", () => {
  test("collects targets of the given types across rows, once each", () => {
    const root = workspace([
      "  - id: SYM-a",
      "    sourceFile: src/a.ts",
      "    links:",
      "      - REQ-link",
      "    relationships:",
      "      - type: covered_by",
      "        target: TEST-1",
      "      - type: implements",
      "        target: REQ-1",
      "  - id: SYM-b",
      "    sourceFile: src/other.ts",
      "    relationships:",
      "      - type: covered_by",
      "        target: TEST-other",
      "  - id: SYM-c",
      "    sourceFile: src/a.ts",
      "    relationships:",
      "      - type: covered_by",
      "        target: TEST-1",
      "      - type: executable_for",
      "        target: TEST-2",
    ]);
    expect(
      getFileLinkedTargetsByType(root, path.join(root, "src/a.ts"), [
        "covered_by",
        "executable_for",
      ]),
    ).toStrictEqual(["TEST-1", "TEST-2"]);
    expect(
      getFileLinkedTargetsByType(root, "src/none.ts", ["implements"]),
    ).toStrictEqual([]);
  });

  test("no manifest gives no targets", () => {
    expect(
      getFileLinkedTargetsByType(workspace(), "src/a.ts", ["implements"]),
    ).toStrictEqual([]);
  });
});
