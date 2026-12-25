// executable_for TEST-source-analysis-v2-contract
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { APPROVED_SOURCE_ANALYZERS } from "../../src/plugins/approved-source-analyzers.js";
import { execSync, spawnSync } from "../helpers/isolated-env.js";

const kibiBin = path.resolve(__dirname, "../../src/cli.ts");
const packages = path.resolve(__dirname, "../../..");
const PLUGIN = "@getkibi/plugin-treesitter";
function pluginProject(root: string): void {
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
  const manifest = {
    name: "mobile-app",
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
  };
  fs.writeFileSync(path.join(root, "package.json"), JSON.stringify(manifest));
  fs.writeFileSync(path.join(root, ".gitignore"), "node_modules/\n");
}

const FILE = "rules.pl";
// The shared rule on line 4 is all of count/1, inside the rules of token/0.
const rules = (shared: string, tail = "token <=> true.\n") =>
  `:- use_module(library(chr)).
:- chr_constraint token/0, count/1.
token <=> fail.
token, count(N) <=> M is N+${shared} | count(M).
${tail}`;
const requirement = (id: string, statement: string) =>
  `---\nid: ${id}\ntitle: ${id}\nstatus: open\nsemantic_text: ${statement}\n---\n\n${statement}\n`;

describe("kibi check --staged on a CHR rule with two constraints in its head", () => {
  let root: string;
  const git = (command: string) =>
    execSync(`git ${command}`, { cwd: root, stdio: "pipe" });
  const write = (file: string, content: string) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), content);
  };
  const review = (): string[] => {
    git(`add ${FILE}`);
    const run = spawnSync(
      "bun",
      [kibiBin, "check", "--staged", "--format", "json"],
      { cwd: root, encoding: "utf8" },
    );
    const result = JSON.parse(run.stdout ?? "") as {
      structuredContent: {
        qualityDiagnostics?: { id: string; message: string }[];
      };
    };
    return (result.structuredContent.qualityDiagnostics ?? [])
      .filter((entry) => entry.id === "firm_edit_unreviewed")
      .flatMap((entry) => entry.message.match(/(token\/0|count\/1) in/g) ?? [])
      .sort();
  };

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-staged-chr-"));
    git("init -b main");
    git('config user.email "test@example.com"');
    git('config user.name "Test User"');
    pluginProject(root);
    fs.mkdirSync(path.join(root, "node_modules/@getkibi"), { recursive: true });
    fs.symlinkSync(
      path.join(packages, "lang-prolog"),
      path.join(root, "node_modules/@getkibi/lang-prolog"),
      "dir",
    );
    execSync(`KB_PATH=.kb/branches/main bun ${kibiBin} init`, {
      cwd: root,
      stdio: "pipe",
    });
    // The fixture has no installed Kibi for the hooks `init` writes to run.
    fs.rmSync(path.join(root, ".git/hooks"), { recursive: true, force: true });
    write(FILE, rules("1"));
    write(
      ".kb/requirements/REQ-token.md",
      requirement("REQ-token", "A second token must stop the program."),
    );
    write(
      ".kb/requirements/REQ-count.md",
      requirement("REQ-count", "A token must raise the count by one."),
    );
    write(
      ".kb/symbols.yaml",
      [
        "symbols:",
        ...["token", "count"].flatMap((name) => [
          `  - id: SYM-chr-${name}`,
          `    title: ${name}/${name === "token" ? 0 : 1}`,
          `    sourceFile: ${FILE}`,
          "    relationships:",
          "      - type: implements",
          `        target: REQ-${name}`,
        ]),
        "",
      ].join("\n"),
    );
    git("add -A");
    git('commit -m "initial"');
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  test("asks for review of both constraints when their shared rule changes", () => {
    write(FILE, rules("2"));
    expect(review()).toEqual(["count/1 in", "token/0 in"]);
    // The same with no other rule of token/0 around the shared one.
    write(FILE, rules("2", ""));
    expect(review()).toEqual(["count/1 in", "token/0 in"]);
  }, 90000);

  test("asks for review of both when the shared rule loses a line", () => {
    write(FILE, rules("1").replace("M is N+1 | ", ""));
    expect(review()).toEqual(["count/1 in", "token/0 in"]);
    write(FILE, rules("1", ""));
    expect(review()).toEqual(["token/0 in"]);
  }, 90000);

  test("asks for review of an interleaved predicate whose own clause changes", () => {
    const clauses = (middle: string) =>
      `:- discontiguous token/0, count/1.\ntoken.\ncount(1).\ntoken :- ${middle}.\ncount(2).\ntoken.\n`;
    write(FILE, clauses("true"));
    git("add -A");
    git('commit -m "interleaved"');
    // Line 4 is token/0's, inside the span of count/1: both are asked.
    write(FILE, clauses("fail"));
    expect(review()).toEqual(["count/1 in", "token/0 in"]);
  }, 90000);

  test("asks for review of both when an edit beside their shared rule removes its documentation", () => {
    const documented = (above: string) =>
      rules("1").replace(
        "count/1.\ntoken <=> fail.\n",
        `count/1.${above}%! of both constraints\n`,
      );
    write(FILE, documented("\n%! the shared rule\n"));
    git("add -A");
    git('commit -m "documented"');
    // One hunk rewrites the line above and drops the first documented line.
    write(FILE, documented(" % both\n"));
    expect(review()).toEqual(["count/1 in", "token/0 in"]);
  }, 90000);

  test("asks for review of both when a line is only added to, or only removed from, their shared rule", () => {
    const long = (body: string) =>
      rules("1").replace(
        "M is N+1 | count(M).",
        `N > 0,\n${body}    M is N+1\n    | count(M).`,
      );
    write(FILE, long("    N < 9,\n"));
    git("add -A");
    git('commit -m "long rule"');
    write(FILE, long("    N < 9,\n    N > 1,\n"));
    expect(review()).toEqual(["count/1 in", "token/0 in"]);
    write(FILE, long(""));
    expect(review()).toEqual(["count/1 in", "token/0 in"]);
  }, 90000);
});
