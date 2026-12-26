import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
// executable_for TEST-source-analysis-v2-contract
import { firmEditReviewed } from "../../../agent-core/src/firm-edit-review";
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

describe("kibi check --staged on declarations made of several clauses", () => {
  let root: string;
  const git = (command: string) =>
    execSync(`git ${command}`, { cwd: root, stdio: "pipe" });
  const write = (file: string, content: string) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), content);
  };
  const review = (file: string = FILE): string[] => {
    git(`add ${file}`);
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
      .flatMap(
        (entry) =>
          entry.message.match(/(token\/0|count\/1|M\.a\/1|M\.b\/1) in/g) ?? [],
      )
      .sort();
  };

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-staged-chr-"));
    git("init -b main");
    git('config user.email "test@example.com"');
    git('config user.name "Test User"');
    pluginProject(root);
    fs.mkdirSync(path.join(root, "node_modules/@getkibi"), { recursive: true });
    for (const pack of ["lang-prolog", "lang-elixir"])
      fs.symlinkSync(
        path.join(packages, pack),
        path.join(root, "node_modules/@getkibi", pack),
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

  const interleaved = (...clauses: string[]) =>
    `:- discontiguous token/0, count/1.\n${clauses.join("\n")}\n`;
  const commitInterleaved = (content: string) => {
    write(FILE, content);
    git("add -A");
    git('commit -m "interleaved"');
  };

  test("asks only for the predicate whose interleaved clause changes", () => {
    const clauses = (between: string, own: string) =>
      interleaved(
        "token.",
        `count(1) :- ${between}.`,
        `token :- ${own}.`,
        "count(2).",
        "token.",
      );
    commitInterleaved(clauses("true", "true"));
    // Line 4 is token/0's, inside the lines count/1 is spread over.
    write(FILE, clauses("true", "fail"));
    expect(review()).toEqual(["token/0 in"]);
    write(FILE, clauses("fail", "true"));
    expect(review()).toEqual(["count/1 in"]);
  }, 90000);

  test("asks only for the predicate that gains or loses an interleaved clause", () => {
    const base = ["token.", "count(1).", "token.", "count(2)."];
    commitInterleaved(interleaved(...base));
    write(
      FILE,
      interleaved("token.", "count(1).", "count(3).", "token.", "count(2)."),
    );
    expect(review()).toEqual(["count/1 in"]);
    // Without count(1) the clauses of token/0 stand together.
    write(FILE, interleaved("token.", "token.", "count(2)."));
    expect(review()).toEqual(["count/1 in"]);
  }, 90000);

  test("asks only for the Elixir function whose interleaved clause changes", () => {
    const source = (a: string, b: string) =>
      `defmodule M do\n  def a(0), do: 0\n  def b(0), do: ${b}\n  def a(1), do: ${a}\n  def b(1), do: 1\n  def a(2), do: 2\nend\n`;
    write("lib.ex", source("1", "0"));
    for (const name of ["a", "b"])
      write(
        `.kb/requirements/REQ-${name}.md`,
        requirement(`REQ-${name}`, `The ${name} answer must be a number.`),
      );
    write(
      ".kb/symbols.yaml",
      [
        "symbols:",
        ...["a", "b"].flatMap((name) => [
          `  - id: SYM-elixir-${name}`,
          `    title: M.${name}/1`,
          "    sourceFile: lib.ex",
          "    relationships:",
          "      - type: implements",
          `        target: REQ-${name}`,
        ]),
        "",
      ].join("\n"),
    );
    git("add -A");
    git('commit -m "elixir"');
    write("lib.ex", source("11", "0"));
    expect(review("lib.ex")).toEqual(["M.a/1 in"]);
    write("lib.ex", source("1", "10"));
    expect(review("lib.ex")).toEqual(["M.b/1 in"]);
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

  test("keeps a review through an edit of a clause standing between a predicate's own", () => {
    const source = (between: string, own: string) =>
      interleaved("count(1).", `other(${between}).`, `count(${own}).`);
    commitInterleaved(source("a", "9"));
    write(FILE, source("a", "8"));
    git(`add ${FILE}`);
    const asked = spawnSync("bun", [kibiBin, "check", "--staged"], {
      cwd: root,
      encoding: "utf8",
    });
    const statementVersion = /version ([0-9a-f]{8})/.exec(
      String(asked.stdout),
    )?.[1];
    const recorded = spawnSync(
      "bun",
      [kibiBin, "review-firm-edit", "--input", "-"],
      {
        cwd: root,
        encoding: "utf8",
        input: JSON.stringify({
          staged: true,
          reviews: [
            {
              requirementId: "REQ-count",
              sourceFile: FILE,
              symbol: "count/1",
              verdict: "keeps",
              statementVersion,
              note: "The count clauses still raise the count by one.",
            },
          ],
        }),
      },
    );
    expect(recorded.status).toBe(0);
    git("add .kb");
    expect(review()).toEqual([]);
    // The hooks read the receipt the CLI wrote as the CLI does.
    const hooks = () =>
      firmEditReviewed(root, FILE, () => 0)("REQ-count", { title: "count/1" });
    expect(hooks()).toBe(true);
    write(
      FILE,
      interleaved("count(1).", "other(a).", "other(c).", "count(8)."),
    );
    expect(hooks()).toBe(true);
    write(FILE, source("a", "7"));
    expect(hooks()).toBe(false);
    // Another predicate's clause, inside the lines count/1 is spread over.
    write(FILE, source("b", "8"));
    expect(review()).toEqual([]);
    // The range check reads the same code once it is committed.
    git('commit -m "reviewed"');
    const range = spawnSync(
      "bun",
      [kibiBin, "check", "--changed", "--base", "HEAD~1"],
      { cwd: root, encoding: "utf8" },
    );
    expect(`${range.stdout}${range.stderr}`).not.toMatch(
      /firm_edit_unreviewed[\s\S]*count\/1 in/,
    );
    // Its own clause makes the review stale.
    write(FILE, source("b", "7"));
    expect(review()).toEqual(["count/1 in"]);
    expect(hooks()).toBe(false);
  }, 180000);
});
