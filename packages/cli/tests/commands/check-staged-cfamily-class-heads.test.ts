// executable_for TEST-cfamily-staged-class-heads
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
const FILE = "widget.cpp";
const SOURCE = `class LIB_EXPORT Widget {
 public:
  int size_ = 1;
};
`;

// Past the heads the constructor would not be listed: the first namespace is
// never closed, so the file is read as written, each head with its macro.
const BROKEN = `BSSL_NAMESPACE_BEGIN
namespace der {
class OPENSSL_EXPORT Input {
};
class OPENSSL_EXPORT ByteReader {
 public:
  explicit ByteReader(Input in);
};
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
  fs.symlinkSync(
    path.join(packages, "lang-cpp"),
    path.join(root, "node_modules/@getkibi/lang-cpp"),
    "dir",
  );
  fs.writeFileSync(
    path.join(root, "package.json"),
    JSON.stringify({
      name: "heads",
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

describe("kibi check --staged on a class with an annotation macro", () => {
  let root: string;
  const git = (command: string) =>
    execSync(`git ${command}`, { cwd: root, stdio: "pipe" });
  const write = (file: string, content: string) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), content);
  };

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-staged-heads-"));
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
    write(
      ".kb/requirements/REQ-size.md",
      "---\nid: REQ-size\ntitle: REQ-size\nstatus: open\nfirmness: firm\nsemantic_text: REQ-size holds.\n---\n\nREQ-size holds.\n",
    );
    write(
      ".kb/tests/TEST-size.md",
      "---\nid: TEST-size\ntitle: TEST-size\nstatus: passing\nlinks:\n  - type: validates\n    target: REQ-size\n---\n\nCovers the size.\n",
    );
    write(
      ".kb/symbols.yaml",
      [
        "symbols:",
        "  - id: SYM-widget",
        "    title: Widget",
        `    sourceFile: ${FILE}`,
        "    relationships:",
        "      - type: implements",
        "        target: REQ-size",
        "      - type: covered_by",
        "        target: TEST-size",
        "",
      ].join("\n"),
    );
    git("add -A");
    git('commit -m "base"');
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  const check = (content: string, file = FILE) => {
    write(file, content);
    git(`add ${file}`);
    const run = spawnSync("bun", [kibiBin, "check", "--staged"], {
      cwd: root,
      encoding: "utf8",
    });
    return { status: run.status, output: `${run.stdout}${run.stderr}` };
  };

  test("judges an edit of the class by the record that has its name", () => {
    const run = check(SOURCE.replace("size_ = 1", "size_ = 2"));
    expect(run.status).toBe(1);
    expect(run.output).toContain("Widget in widget.cpp");
    expect(run.output).not.toContain("does not produce");
    expect(run.output).not.toContain("LIB_EXPORT");
  }, 120_000);

  test("names a class that is also declared forward by its plain name", () => {
    const declared = `class Widget;\n${SOURCE}`;
    write(FILE, declared);
    git(`add ${FILE}`);
    git('commit -m "declare forward"');
    const run = check(declared.replace("size_ = 1", "size_ = 2"));
    expect(run.status).toBe(1);
    expect(run.output).toContain("Widget in widget.cpp");
    expect(run.output).not.toContain("Widget@");
    expect(run.output).not.toContain("Source analysis partial");
  }, 120_000);

  test("keeps the heads as written in a file that cannot be read past them", () => {
    const run = check(BROKEN, "reader.cpp");
    expect(run.status).toBe(1);
    expect(run.output).toContain("Source analysis partial for reader.cpp");
    // Only the heads as written give two declarations the macro's name.
    expect(run.output).toContain("declarations share 'OPENSSL_EXPORT'");
  }, 120_000);
});
