// executable_for TEST-kibi-staged-firm-edit-comment-only
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";
import { firmEditStatementVersion } from "@getkibi/agent-core/firm-edit-review";
import { APPROVED_SOURCE_ANALYZERS } from "../../src/plugins/approved-source-analyzers.js";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "../consumer/workspace.js";

const packages = path.resolve(__dirname, "../../..");
const PLUGIN = "@getkibi/plugin-treesitter";
const STATEMENT = "API keys must expire ninety days after they are created.";

type Source = Readonly<{
  file: string;
  pack: string;
  symbol: string;
  /** The file, with `NOTE` where a comment line of its own goes. */
  text: string;
  plain: string;
  block?: string;
  tool: string;
}>;

const SOURCES: readonly Source[] = [
  {
    file: "keys.py",
    pack: "python",
    symbol: "expire_py",
    text: "def expire_py(age):\n    NOTE\n    return age > 90\n",
    plain: "# ninety days",
    tool: "# type: ignore",
  },
  {
    file: "keys.rs",
    pack: "rust",
    symbol: "expire_rs",
    text: "pub fn expire_rs(age: u32) -> bool {\n    NOTE\n    age > 90\n}\n",
    plain: "// ninety days",
    block: "/* ninety days */",
    tool: "// clippy off",
  },
  {
    file: "keys.go",
    pack: "go",
    symbol: "ExpireGo",
    text: "package keys\n\nfunc ExpireGo(age int) bool {\n\tNOTE\n\treturn age > 90\n}\n",
    plain: "// ninety days",
    block: "/* ninety days */",
    tool: "//go:build linux",
  },
  {
    file: "keys.rb",
    pack: "ruby",
    symbol: "expire_rb",
    text: "def expire_rb(age)\n  NOTE\n  age > 90\nend\n",
    plain: "# ninety days",
    tool: "# frozen_string_literal: true",
  },
  {
    file: "keys.lua",
    pack: "lua",
    symbol: "expire_lua",
    text: "function expire_lua(age)\n  NOTE\n  return age > 90\nend\n",
    plain: "-- ninety days",
    block: "--[[ ninety days ]]",
    tool: "--- ninety days",
  },
  {
    file: "keys.ps1",
    pack: "powershell",
    symbol: "Expire-Ps",
    text: "function Expire-Ps($age) {\n  NOTE\n  return $age -gt 90\n}\n",
    plain: "# ninety days",
    block: "<# ninety days #>",
    tool: "#Requires -Version 7",
  },
];

/** Declarations that hold the documented declaration of a member. */
const DOCUMENTED = [
  {
    file: "record.go",
    symbol: "Record",
    text: "package keys\n\ntype Record struct {\n\t// Age counts days.\n\tAge int\n}\n",
  },
  {
    file: "record.rb",
    symbol: "Entry",
    text: "class Entry\n  # Age in days.\n  def age\n    1\n  end\nend\n",
  },
];

const withNote = (source: Source, note: string) =>
  source.text.replace("NOTE", note);

let workspace: ConsumerWorkspace;

function install(root: string): void {
  const plugin = path.join(packages, "plugin-treesitter");
  const approval = APPROVED_SOURCE_ANALYZERS.find(
    (entry) => entry.packageName === PLUGIN,
  );
  if (!approval) throw new Error("Missing qualified Tree-sitter approval");
  for (const file of Object.keys(approval.files)) {
    const installed = path.join(root, "node_modules", PLUGIN, file);
    fs.mkdirSync(path.dirname(installed), { recursive: true });
    fs.copyFileSync(path.join(plugin, file), installed);
  }
  const runtime = createRequire(path.join(plugin, "package.json"));
  fs.symlinkSync(
    path.dirname(runtime.resolve("web-tree-sitter")),
    path.join(root, "node_modules/web-tree-sitter"),
    "dir",
  );
  fs.mkdirSync(path.join(root, "node_modules/@getkibi"), { recursive: true });
  for (const { pack } of SOURCES)
    fs.symlinkSync(
      path.join(packages, `lang-${pack}`),
      path.join(root, "node_modules/@getkibi", `lang-${pack}`),
      "dir",
    );
  fs.writeFileSync(
    path.join(root, "package.json"),
    JSON.stringify({
      name: "polyglot-app",
      version: "1.0.0",
      private: true,
      devDependencies: { [PLUGIN]: approval.version },
      kibi: {
        plugins: [
          {
            package: PLUGIN,
            capabilities: { "kibi.symbol-extractor.v2": { mode: "augment" } },
          },
        ],
      },
    }),
  );
  fs.writeFileSync(path.join(root, ".gitignore"), "node_modules/\n");
}

beforeAll(() => {
  workspace = createConsumerWorkspace("kibi-comment-languages-");
  install(workspace.root);
  for (const source of SOURCES)
    workspace.write(source.file, withNote(source, source.plain));
  for (const { file, text } of DOCUMENTED) workspace.write(file, text);
  workspace.write(
    ".kb/requirements/REQ-key-expiry.md",
    `---\nid: REQ-key-expiry\ntitle: API keys expire\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
  );
  workspace.write(
    ".kb/symbols.yaml",
    [
      "symbols:",
      ...[...SOURCES, ...DOCUMENTED].flatMap((source) => [
        `  - id: SYM-${source.symbol}`,
        `    title: ${source.symbol}`,
        `    sourceFile: ${source.file}`,
        "    relationships:",
        "      - type: implements",
        "        target: REQ-key-expiry",
      ]),
      "",
    ].join("\n"),
  );
  workspace.git("add", "-A");
  workspace.git("commit", "-q", "-m", "base");
}, 600_000);

afterAll(() => workspace?.cleanup());

type Finding = Json & { id: string; blocking: boolean; files: string[] };

/** The firm-edit findings for the sources as `edit` rewrites each. */
function staged(edit: (source: Source) => string): Finding[] {
  workspace.git("reset", "-q", "--hard");
  for (const source of SOURCES) workspace.write(source.file, edit(source));
  workspace.git("add", ...SOURCES.map((source) => source.file));
  return findings();
}

function findings(): Finding[] {
  const run = workspace.kibi(["check", "--staged", "--format", "json"]);
  const result = JSON.parse(run.stdout) as {
    structuredContent: { qualityDiagnostics?: Finding[] };
  };
  return (result.structuredContent.qualityDiagnostics ?? []).filter((entry) =>
    String(entry.id).startsWith("firm_edit_"),
  );
}

const askedFor = (all: Finding[]) =>
  all
    .filter((entry) => entry.blocking)
    .flatMap((entry) => entry.files)
    .sort();

const EVERY_FILE = SOURCES.map((source) => source.file).sort();

describe("kibi check --staged on comment edits of firm code", () => {
  // godoc and RDoc read the comment above a declaration as its documentation.
  test("a reworded Go or Ruby documentation comment asks for review", () => {
    workspace.git("reset", "-q", "--hard");
    for (const { file, text } of DOCUMENTED)
      workspace.write(file, text.replace("days", "whole days"));
    workspace.git("add", ...DOCUMENTED.map((source) => source.file));
    expect(askedFor(findings())).toEqual(["record.go", "record.rb"]);
  });

  test("a reworded or removed plain line comment needs no review in any language", () => {
    for (const edit of [
      (source: Source) => withNote(source, `${source.plain} exactly`),
      (source: Source) => source.text.replace(/\n[ \t]*NOTE/, ""),
    ]) {
      const all = staged(edit);
      expect(askedFor(all)).toEqual([]);
      expect(all.map((entry) => entry.id)).toEqual([
        "firm_edit_comment_only_skipped",
      ]);
      expect([...(all[0] as Finding).files].sort()).toEqual(EVERY_FILE);
    }
  }, 600_000);

  test("a plain one-line block comment needs no review", () => {
    const all = staged((source) =>
      withNote(source, source.block ?? source.plain.replace("ninety", "90")),
    );
    expect(askedFor(all)).toEqual([]);
  }, 600_000);

  test("a tool or documentation comment and a code change still ask", () => {
    expect(askedFor(staged((source) => withNote(source, source.tool)))).toEqual(
      EVERY_FILE,
    );
    expect(
      askedFor(
        staged((source) => withNote(source, source.plain).replace("90", "91")),
      ),
    ).toEqual(EVERY_FILE);
  }, 600_000);

  test("a receipt survives a later plain-comment edit", () => {
    const changed = (source: Source, note: string) =>
      withNote(source, note).replace("90", "91");
    const all = staged((source) => changed(source, source.plain));
    for (const finding of all.filter((entry) => entry.blocking)) {
      const input = (finding.evidence as { reviewInput: Json }).reviewInput as {
        reviews: Json[];
      };
      const recorded = workspace.json(["review-firm-edit"], {
        ...input,
        reviews: input.reviews.map((entry) => ({
          ...entry,
          note: "The limit is a fixture.",
          statementVersion: firmEditStatementVersion(STATEMENT),
        })),
      });
      expect(recorded.status, JSON.stringify(recorded)).toBe("success");
    }
    workspace.git("add", ".kb/firm-edit-reviews");
    expect(askedFor(findings())).toEqual([]);
    for (const source of SOURCES)
      workspace.write(source.file, changed(source, `${source.plain} exactly`));
    workspace.git("add", ...SOURCES.map((source) => source.file));
    expect(askedFor(findings())).toEqual([]);
  }, 600_000);
});
