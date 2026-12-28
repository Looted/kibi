// executable_for TEST-kibi-tree-sitter-language-packs
import { afterEach, describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  languagePackWaiver,
  readSnapshotSourceConfig,
  verifyApprovedSourceAnalyzer,
} from "../../src/plugins/maintenance-source-analysis.js";
import type { GitChangeSnapshot } from "../../src/traceability/git-change-snapshot.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    fs.rmSync(root, { recursive: true, force: true });
});

describe("language pack waiver", () => {
  it("waives a file under a generated path of the project", () => {
    const root = fs.mkdtempSync(path.join(tmpdir(), "kibi-waiver-m-"));
    roots.push(root);
    const waiver = languagePackWaiver(root, { generatedPaths: ["gen/**"] });
    expect(waiver("gen/parser.rs", "fn x() {}\n", "kibi-lang-rust")).toBe(
      "gen/parser.rs is generated (linguist-generated or a generator header), so it does not need kibi-lang-rust",
    );
    expect(waiver("src/main.rs", "fn x() {}\n", "kibi-lang-rust")).toBeNull();
  });
});

const ANALYZER = {
  package: "kibi-plugin-treesitter",
  capabilities: { "kibi.symbol-extractor.v2": { mode: "augment" as const } },
};

/** A snapshot whose trees hold these package.json kibi sections (null: no package.json). */
function snapshot(
  trees: Record<string, Record<string, unknown> | null>,
  changed: string[],
): GitChangeSnapshot {
  return {
    headTree: "head",
    baseTree: "base",
    inventory: changed.map((file) => ({ path: file })),
    readGit: (args: string[]) => {
      if (args[0] === "ls-tree") {
        const kibi = trees[args[1] as string];
        return Buffer.from(
          kibi === null ? "" : "100644 blob 0123\tpackage.json\n",
        );
      }
      const tree = (args[1] as string).split(":")[0] as string;
      return Buffer.from(JSON.stringify({ name: "p", kibi: trees[tree] }));
    },
  } as unknown as GitChangeSnapshot;
}

describe("snapshot source configuration", () => {
  it("passes on the head's plugins, and lists only what is set", () => {
    expect(
      readSnapshotSourceConfig(
        snapshot({ head: {}, base: null }, ["package.json"]),
      ),
    ).toEqual({ plugins: [] });
    expect(
      readSnapshotSourceConfig(
        snapshot(
          {
            head: {
              plugins: [ANALYZER],
              declinedLanguagePacks: ["kibi-lang-go"],
              generatedPaths: ["gen/**"],
            },
            base: null,
          },
          ["package.json"],
        ),
      ),
    ).toEqual({
      plugins: [{ ...ANALYZER, package: "@getkibi/plugin-treesitter" }],
      declinedLanguagePacks: ["@getkibi/lang-go"],
      generatedPaths: ["gen/**"],
    });
  });

  it("judges a source change by the generated paths committed before it", () => {
    const head = {
      declinedLanguagePacks: ["@getkibi/lang-go"],
      generatedPaths: ["gen/**"],
    };
    expect(
      readSnapshotSourceConfig(
        snapshot({ head, base: {} }, ["package.json", "src/a.go"]),
      ),
    ).toEqual({ plugins: [] });
    expect(
      readSnapshotSourceConfig(
        snapshot({ head, base: { ...head } }, ["src/a.go"]),
      ),
    ).toEqual({ plugins: [], ...head });
  });
});

describe("verifyApprovedSourceAnalyzer", () => {
  it("refuses node_modules beside approved files", () => {
    const root = fs.mkdtempSync(path.join(tmpdir(), "kibi-approved-m-"));
    roots.push(root);
    const files = {
      "package.json": '{"name":"reader","version":"1.0.0"}',
      "dist/sub/index.js": "export {};\n",
    };
    fs.mkdirSync(path.join(root, "dist/sub"), { recursive: true });
    fs.mkdirSync(path.join(root, "node_modules"));
    for (const [file, content] of Object.entries(files))
      fs.writeFileSync(path.join(root, file), content);
    const approval = {
      packageName: "reader",
      version: "1.0.0",
      files: Object.fromEntries(
        Object.entries(files).map(([file, content]) => [
          file,
          createHash("sha256").update(content).digest("hex"),
        ]),
      ),
      dependencies: [],
    };
    expect(verifyApprovedSourceAnalyzer(root, approval)).toMatch(
      /^[0-9a-f]{64}$/,
    );
    for (const folder of ["dist", "dist/sub"]) {
      fs.mkdirSync(path.join(root, folder, "node_modules"));
      expect(() => verifyApprovedSourceAnalyzer(root, approval)).toThrow(
        `Unapproved packages beside approved files: ${folder}/node_modules`,
      );
      fs.rmSync(path.join(root, folder, "node_modules"), { recursive: true });
    }
  });
});
