import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
// executable_for TEST-source-analysis-v2-contract
import { APPROVED_SOURCE_ANALYZERS } from "../../src/plugins/approved-source-analyzers.js";
import { execSync, spawnSync } from "../helpers/isolated-env.js";

const kibiBin = path.resolve(__dirname, "../../src/cli.ts");
const packages = path.resolve(__dirname, "../../..");
const PLUGIN = "@getkibi/plugin-treesitter";
const FILE = "box.cpp";
const SOURCE = `class Box {
 public:
  void put(int v = 1);
  int size;
};

int unrelated = 0;

void Box::put(int v) {}
`;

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
  fs.mkdirSync(path.join(root, "node_modules/@getkibi"), { recursive: true });
  for (const pack of ["lang-c", "lang-cpp"])
    fs.symlinkSync(
      path.join(packages, pack),
      path.join(root, "node_modules/@getkibi", pack),
      "dir",
    );
  fs.writeFileSync(
    path.join(root, "package.json"),
    JSON.stringify({
      name: "members",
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

describe("kibi check --staged on a member declared and defined apart", () => {
  let root: string;
  const git = (command: string) =>
    execSync(`git ${command}`, { cwd: root, stdio: "pipe" });
  const write = (file: string, content: string) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), content);
  };
  /** The firm requirements whose code the staged edit changed. */
  const asked = (content: string): string[] => {
    write(FILE, content);
    git(`add ${FILE}`);
    const run = spawnSync(
      "bun",
      [kibiBin, "check", "--staged", "--format", "json"],
      { cwd: root, encoding: "utf8" },
    );
    const { structuredContent } = JSON.parse(run.stdout ?? "") as {
      structuredContent: {
        qualityDiagnostics?: { id: string; entityId?: string }[];
      };
    };
    return (structuredContent.qualityDiagnostics ?? [])
      .filter((entry) => entry.id === "firm_edit_unreviewed")
      .map((entry) => entry.entityId ?? "")
      .sort();
  };

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-staged-members-"));
    git("init -b main");
    git('config user.email "test@example.com"');
    git('config user.name "Test User"');
    pluginProject(root);
    execSync(`KB_PATH=.kb/branches/main bun ${kibiBin} init`, {
      cwd: root,
      stdio: "pipe",
    });
    // The fixture has no installed Kibi for the hooks `init` writes to run.
    fs.rmSync(path.join(root, ".git/hooks"), { recursive: true, force: true });
    write(FILE, SOURCE);
    for (const id of ["REQ-box", "REQ-put"])
      write(
        `.kb/requirements/${id}.md`,
        `---\nid: ${id}\ntitle: ${id}\nstatus: open\nfirmness: firm\nsemantic_text: ${id} holds.\n---\n\n${id} holds.\n`,
      );
    write(
      ".kb/symbols.yaml",
      [
        "symbols:",
        ...[
          ["box", "Box"],
          ["put", "Box.put(int)"],
        ].flatMap(([name, title]) => [
          `  - id: SYM-${name}`,
          `    title: "${title}"`,
          `    sourceFile: ${FILE}`,
          "    relationships:",
          "      - type: implements",
          `        target: REQ-${name}`,
        ]),
        "",
      ].join("\n"),
    );
    git("add -A");
    git('commit -m "base"');
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  test("judges each line by the declarations it is part of", () => {
    const edit = (from: string, to: string) => asked(SOURCE.replace(from, to));

    expect(edit("v = 1", "v = 2")).toEqual(["REQ-put"]);
    expect(edit("int v) {}", "int v) { v++; }")).toEqual(["REQ-put"]);
    expect(edit("int size", "long size")).toEqual(["REQ-box"]);
    expect(edit("unrelated = 0", "unrelated = 1")).toEqual([]);
  }, 120_000);

  test("places the record at the definition", () => {
    execSync(`bun ${kibiBin} sync`, { cwd: root, stdio: "pipe" });
    const [record] = JSON.parse(
      spawnSync(
        "bun",
        [kibiBin, "query", "symbol", "--id", "SYM-put", "--format", "json"],
        { cwd: root, encoding: "utf8" },
      ).stdout ?? "",
    ) as { sourceLine: number; sourceEndLine: number }[];

    expect([record?.sourceLine, record?.sourceEndLine]).toEqual([9, 9]);
  }, 120_000);
});

const HOOK_RUNNER = path.join(packages, "claude/lib/hook-runner.mjs");

describe("a review of a declaration written in two places", () => {
  let root: string;
  let data: string;
  const git = (command: string) =>
    execSync(`git ${command}`, { cwd: root, stdio: "pipe" });
  const kibi = (args: string[], input?: unknown) =>
    spawnSync("bun", [kibiBin, ...args], {
      cwd: root,
      encoding: "utf8",
      input: input === undefined ? undefined : JSON.stringify(input),
    });
  /** What the Claude edit hook answers to an edit of `from`. */
  const edit = (file: string, from: string): string => {
    const run = spawnSync("node", [HOOK_RUNNER], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, CLAUDE_PLUGIN_DATA: data },
      input: JSON.stringify({
        session_id: "review",
        cwd: root,
        hook_event_name: "PreToolUse",
        tool_name: "Edit",
        tool_use_id: "toolu_test",
        tool_input: {
          file_path: path.join(root, file),
          old_string: from,
          new_string: `${from} `,
        },
      }),
    });
    return run.stdout ?? "";
  };

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-review-parts-"));
    data = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-review-data-"));
    git("init -b main");
    git('config user.email "test@example.com"');
    git('config user.name "Test User"');
    pluginProject(root);
    execSync(`KB_PATH=.kb/branches/main bun ${kibiBin} init`, {
      cwd: root,
      stdio: "pipe",
    });
    fs.rmSync(path.join(root, ".git/hooks"), { recursive: true, force: true });
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(data, { recursive: true, force: true });
  });

  test.each([
    [
      "a C prototype and its definition",
      "rules.c",
      "static int limit(void);\nint unrelated = 0;\n\nstatic int limit(void) {\n  return 90;\n}\n",
      "limit",
      "return 90;",
    ],
    [
      "a member and its definition",
      "box.cpp",
      SOURCE.replace(
        "void Box::put(int v) {}",
        "void Box::put(int v) {\n  size = v;\n}",
      ),
      "Box.put(int)",
      "size = v;",
    ],
    [
      "a value and the type of its name",
      "limit.ts",
      "export const Limit = 90;\nexport const other = 0;\n\nexport type Limit = number;\n",
      "Limit",
      "Limit = 90",
    ],
  ])(
    "is accepted by the edit hook for %s",
    (_name, file, source, title, line) => {
      fs.writeFileSync(path.join(root, file), source);
      fs.mkdirSync(path.join(root, ".kb/requirements"), { recursive: true });
      fs.writeFileSync(
        path.join(root, ".kb/requirements/REQ-limit.md"),
        "---\nid: REQ-limit\ntitle: REQ-limit\nstatus: open\nfirmness: firm\nsemantic_text: The limit is ninety.\n---\n\nThe limit is ninety.\n",
      );
      fs.writeFileSync(
        path.join(root, ".kb/symbols.yaml"),
        `symbols:\n  - id: SYM-limit\n    title: "${title}"\n    sourceFile: ${file}\n    relationships:\n      - type: implements\n        target: REQ-limit\n`,
      );
      git("add -A");
      git('commit -m "base"');
      kibi(["sync"]);

      const held = edit(file, line);
      expect(held).toContain("implements a firm requirement");
      const version = /statement version ([0-9a-f]{8})/.exec(held)?.[1];

      const review = kibi(["review-firm-edit", "--input", "-"], {
        reviews: [
          {
            requirementId: "REQ-limit",
            sourceFile: file,
            symbol: title,
            verdict: "keeps",
            note: "the limit is still ninety",
            statementVersion: version,
          },
        ],
      });
      expect(review.stdout).toContain('"codeHash"');
      expect(review.stdout).toContain('"status":"success"');

      expect(edit(file, line)).not.toContain("implements a firm requirement");
    },
    120_000,
  );
});
