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
const SOURCE =
  "#ifdef FAST\nint f() { return 1; }\n#else\nint f() { return 2; }\n#endif\n";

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
  fs.symlinkSync(
    path.join(packages, "lang-cpp"),
    path.join(root, "node_modules/@getkibi/lang-cpp"),
    "dir",
  );
  fs.writeFileSync(
    path.join(root, "package.json"),
    JSON.stringify({
      name: "branches",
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

describe("kibi check --staged on records of one `#if` branch", () => {
  let root: string;
  const git = (command: string) =>
    execSync(`git ${command}`, { cwd: root, stdio: "pipe" });
  const write = (file: string, content: string) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), content);
  };

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-staged-branches-"));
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
    for (const id of ["REQ-fast", "REQ-slow"])
      write(
        `.kb/requirements/${id}.md`,
        `---\nid: ${id}\ntitle: ${id}\nstatus: open\nfirmness: firm\nsemantic_text: ${id} holds.\n---\n\n${id} holds.\n`,
      );
    write(
      ".kb/tests/TEST-f.md",
      "---\nid: TEST-f\ntitle: TEST-f\nstatus: passing\nlinks:\n  - type: validates\n    target: REQ-fast\n  - type: validates\n    target: REQ-slow\n---\n\nCovers f.\n",
    );
    // The locators each branch had while the two were listed apart.
    write(
      ".kb/symbols.yaml",
      [
        "symbols:",
        ...[
          ["fast", "f()@2:4"],
          ["slow", "f()@4:4"],
        ].flatMap(([name, title]) => [
          `  - id: SYM-${name}`,
          `    title: "${title}"`,
          `    sourceFile: ${FILE}`,
          "    relationships:",
          "      - type: implements",
          `        target: REQ-${name}`,
          "      - type: covered_by",
          "        target: TEST-f",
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

  const check = (content: string, file = "cut.cpp") => {
    write(file, content);
    git(`add ${file}`);
    const run = spawnSync("bun", [kibiBin, "check", "--staged"], {
      cwd: root,
      encoding: "utf8",
    });
    return { status: run.status, output: `${run.stdout}${run.stderr}` };
  };

  test("blocks an edit and names the locator the record has to take", () => {
    const run = check(SOURCE.replace("return 2", "return 3"), FILE);
    expect(run.status).toBe(1);
    for (const [id, title] of [
      ["SYM-fast", "f()@2:4"],
      ["SYM-slow", "f()@4:4"],
    ]) {
      expect(run.output).toContain(
        `Symbol ${id} names '${title}', which the source extractor does not produce for ${FILE}`,
      );
    }
    expect(run.output).toContain("(one of: f())");
  }, 120_000);

  test("refuses a record that names a local, and says where its links go", () => {
    const source = "void g() {\n  Lock lock(mu_);\n}\n";
    write("guard.cpp", source);
    fs.appendFileSync(
      path.join(root, ".kb/symbols.yaml"),
      [
        "  - id: SYM-lock",
        '    title: "lock(mu_)"',
        "    sourceFile: guard.cpp",
        "    relationships:",
        "      - type: implements",
        "        target: REQ-fast",
        "      - type: covered_by",
        "        target: TEST-f",
        "",
      ].join("\n"),
    );
    git("add -A");
    git('commit -m "a record from when the local was listed"');
    const run = check(source.replace("mu_", "mutex_"), "guard.cpp");
    expect(run.status).toBe(1);
    expect(run.output).toContain(
      "Symbol SYM-lock names 'lock(mu_)', which the source extractor does not produce for guard.cpp",
    );
    expect(run.output).toContain(
      "if it is a local variable, its links belong on the function around it and the record is to be deleted",
    );
  }, 120_000);

  test("reads a file that only its branches can parse", () => {
    const run = check(
      "#ifdef FAST\nvoid g(int a) {\n#else\nvoid g(long a) {\n#endif\n}\n",
    );
    expect(run.output).not.toContain("Tree-sitter found incomplete");
    expect(run.output).toContain("g(int) (cut.cpp:2) is new");
    expect(run.output).toContain("g(long) (cut.cpp:4) is new");
  }, 120_000);

  test("refuses a file that a branch still cannot parse", () => {
    const run = check(
      "#ifdef FAST\nvoid g(int a) {\n#else\nvoid g(long a) { (\n#endif\n}\n",
    );
    expect(run.status).toBe(1);
    expect(run.output).toContain(
      "Source analysis partial for cut.cpp: Tree-sitter found incomplete or invalid syntax",
    );
  }, 120_000);
});
