// executable_for TEST-source-analysis-v2-contract
import { afterEach, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { enrichSymbolCoordinates } from "../../src/extractors/symbols-coordinator.js";
import { pluginDeclarations } from "../../src/operations/mutation/implemented-by.js";
import { APPROVED_SOURCE_ANALYZERS } from "../../src/plugins/approved-source-analyzers.js";
import { createMaintenanceSourceAnalysisService } from "../../src/plugins/maintenance-source-analysis.js";
import { analyzeChangedFileImpact } from "../../src/public/impact/analyzer.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});
function consumer(
  packs: readonly string[] = ["python", "prolog", "go", "rust"],
) {
  const root = mkdtempSync(join(tmpdir(), "kibi-approved-consumer-"));
  roots.push(root);
  const packageRoot = resolve(import.meta.dir, "../../../plugin-treesitter");
  const approval = APPROVED_SOURCE_ANALYZERS.find(
    (entry) => entry.packageName === "@getkibi/plugin-treesitter",
  );
  if (!approval) throw new Error("Missing qualified Tree-sitter approval");
  const installed = join(root, "node_modules/@getkibi/plugin-treesitter");
  for (const file of Object.keys(approval.files)) {
    mkdirSync(dirname(join(installed, file)), { recursive: true });
    copyFileSync(join(packageRoot, file), join(installed, file));
  }
  const runtime = dirname(
    createRequire(join(packageRoot, "package.json")).resolve("web-tree-sitter"),
  );
  symlinkSync(runtime, join(root, "node_modules/web-tree-sitter"), "dir");
  mkdirSync(join(root, "node_modules/@getkibi"), { recursive: true });
  for (const pack of packs)
    symlinkSync(
      resolve(import.meta.dir, `../../../lang-${pack}`),
      join(root, `node_modules/@getkibi/lang-${pack}`),
      "dir",
    );
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({
      name: "source-consumer",
      private: true,
      dependencies: { "@getkibi/plugin-treesitter": approval.version },
      kibi: {
        plugins: [
          {
            package: "@getkibi/plugin-treesitter",
            capabilities: { "kibi.symbol-extractor.v2": { mode: "augment" } },
          },
        ],
      },
    }),
  );
  return { root, installed };
}

test("an approved relocated source package analyzes Python, Go and Rust through the maintenance host", async () => {
  const { root } = consumer();
  const service = createMaintenanceSourceAnalysisService(root);
  for (const [file, content, name] of [
    ["sample.py", "def execute():\n    return 1\n", "execute"],
    ["sample.go", "package sample\nfunc Execute() {}\n", "Execute"],
    ["sample.rs", "pub fn execute() {}\n", "execute"],
  ]) {
    if (!file || !content) throw new Error("Invalid fixture");
    const result = await service.analyzeTextV2(file, content);
    expect(result.status).toBe("ok");
    expect(result.symbols.map((symbol) => symbol.qualifiedName)).toEqual([
      name,
    ]);
    expect(result.providerFingerprint).toMatch(/^[a-f0-9]{64}$/);
  }
}, 15000);

// executable_for TEST-kibi-tree-sitter-language-packs
test("a language whose grammar pack is missing or modified is refused, never skipped", async () => {
  const { root } = consumer([]);
  const service = createMaintenanceSourceAnalysisService(root);
  const missing = await service.analyzeTextV2(
    "sample.go",
    "package sample\nfunc Execute() {}\n",
  );
  expect(missing.status).toBe("unsupported");
  expect(JSON.stringify(missing.diagnostics)).toMatch(
    /Run: (?:npm install --save-dev|bun add -d) @getkibi\/lang-go@\d+\.\d+\.\d+/,
  );
  // Python has no special place: without its pack it is refused the same way.
  const python = await service.analyzeTextV2(
    "sample.py",
    "def run():\n    return 1\n",
  );
  expect(python.status).toBe("unsupported");
  expect(JSON.stringify(python.diagnostics)).toMatch(
    /Run: (?:npm install --save-dev|bun add -d) @getkibi\/lang-python@\d+\.\d+\.\d+/,
  );

  const pack = join(root, "node_modules/@getkibi/lang-rust");
  mkdirSync(pack, { recursive: true });
  const source = resolve(import.meta.dir, "../../../lang-rust");
  for (const file of ["package.json", "tree-sitter-rust.wasm"])
    copyFileSync(join(source, file), join(pack, file));
  const wasm = readFileSync(join(pack, "tree-sitter-rust.wasm"));
  wasm[wasm.length - 1] = (wasm[wasm.length - 1] ?? 0) ^ 1;
  writeFileSync(join(pack, "tree-sitter-rust.wasm"), wasm);
  const modified = await service.analyzeTextV2(
    "sample.rs",
    "pub fn execute() {}\n",
  );
  expect(modified.status).toBe("failed");
  expect(JSON.stringify(modified.diagnostics)).toContain(
    "TREESITTER_LANGUAGE_PACK_MISMATCH",
  );
}, 15000);

test("known package names cannot execute modified code before approval validation", async () => {
  const { root, installed } = consumer();
  const marker = join(root, "executed.txt");
  writeFileSync(
    join(installed, "dist/index.js"),
    `import { writeFileSync } from "node:fs"; writeFileSync(${JSON.stringify(marker)}, "executed"); export const kibiPlugin = {};`,
  );
  const result = await createMaintenanceSourceAnalysisService(
    root,
  ).analyzeTextV2("sample.py", "pass");
  expect(result.status).toBe("failed");
  expect(result.diagnostics[0]?.message).toContain("integrity mismatch");
  expect(existsSync(marker)).toBe(false);
});

test("staged Python impact preserves authored identity and ignores unstaged content", async () => {
  const { root } = consumer();
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, stdio: "pipe" });
  git("init", "-q");
  mkdirSync(join(root, ".kb/requirements"), { recursive: true });
  writeFileSync(
    join(root, ".kb/requirements/REQ-execute.md"),
    "---\nid: REQ-execute\ntitle: Execute the requested operation\nstatus: open\n---\nExecute the requested operation.\n",
  );
  writeFileSync(
    join(root, ".kb/symbols.yaml"),
    "symbols:\n  - id: SYM-authored\n    title: Service.execute\n    sourceFile: service.py\n    relationships:\n      - type: implements\n        target: REQ-execute\n",
  );
  writeFileSync(
    join(root, "service.py"),
    "class Service:\n    def execute(self):\n        return 1\n",
  );
  git("add", "package.json", ".kb", "service.py");
  writeFileSync(join(root, "service.py"), "this is invalid python !!!");
  const result = await analyzeChangedFileImpact({
    workspaceRoot: root,
    staged: true,
  });
  expect(result.extractedSymbols).toContainEqual(
    expect.objectContaining({
      id: "SYM-authored",
      name: "Service.execute",
      linkedEntityIds: ["REQ-execute"],
    }),
  );
  expect(readFileSync(join(root, "service.py"), "utf8")).toContain(
    "invalid python",
  );
}, 15000);

test("staged Prolog impact maps a change inside one predicate to that predicate only", async () => {
  const { root } = consumer();
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, stdio: "pipe" });
  git("init", "-q");
  git("config", "user.email", "review@example.test");
  git("config", "user.name", "Review");
  mkdirSync(join(root, ".kb/requirements"), { recursive: true });
  writeFileSync(
    join(root, ".kb/requirements/REQ-area.md"),
    "---\nid: REQ-area\ntitle: Compute shape areas\nstatus: open\n---\nCompute shape areas.\n",
  );
  writeFileSync(
    join(root, ".kb/symbols.yaml"),
    [
      "symbols:",
      "  - id: SYM-area",
      "    title: area/2",
      "    sourceFile: shapes.pl",
      "    relationships:",
      "      - type: implements",
      "        target: REQ-area",
      "  - id: SYM-perimeter",
      "    title: perimeter/2",
      "    sourceFile: shapes.pl",
      "    relationships:",
      "      - type: implements",
      "        target: REQ-area",
      "",
    ].join("\n"),
  );
  const source = (areaBody: string) =>
    [
      ":- module(shapes, [area/2, perimeter/2]).",
      "",
      "%!  area(+Shape, -Area) is det.",
      "area(square(S), A) :-",
      `    ${areaBody}.`,
      "area(circle(R), A) :-",
      "    A is pi * R ** 2.",
      "",
      "perimeter(square(S), P) :-",
      "    P is 4 * S.",
      "",
    ].join("\n");
  writeFileSync(join(root, "shapes.pl"), source("A is S * S"));
  git("add", "package.json", ".kb", "shapes.pl");
  git("commit", "-qm", "base");
  writeFileSync(join(root, "shapes.pl"), source("A is S ** 2"));
  git("add", "shapes.pl");
  const result = await analyzeChangedFileImpact({
    workspaceRoot: root,
    staged: true,
  });
  expect(
    result.extractedSymbols.map((symbol) => [symbol.id, symbol.name]),
  ).toEqual([["SYM-area", "area/2"]]);
}, 15000);

test("coordinate refresh uses the approved parser and retains authored symbol IDs", async () => {
  const { root } = consumer();
  writeFileSync(
    join(root, "service.py"),
    "class Service:\n    def execute(self):\n        return 1\n",
  );
  const entries = [
    { id: "SYM-authored", title: "Service.execute", sourceFile: "service.py" },
  ];
  const refreshed = await enrichSymbolCoordinates(entries, root);
  expect(refreshed).toEqual([
    expect.objectContaining({
      id: "SYM-authored",
      title: "Service.execute",
      sourceLine: 2,
      sourceColumn: 4,
      sourceEndLine: 3,
      sourceEndColumn: 16,
    }),
  ]);
}, 15000);

test("a requirement's code link reads Go declarations through the project's plugin", async () => {
  const { root } = consumer(["go"]);
  const found = await pluginDeclarations(
    root,
    "src/a.go",
    "package a\n\ntype Server struct{}\n\nfunc (s *Server) Run() {}\n\nfunc Add(a, b int) int { return a + b }\n",
  );
  expect(found.note).toBeUndefined();
  expect(found.candidates.map((candidate) => candidate.name)).toContain("Add");
  const run = found.candidates.find((candidate) =>
    candidate.name.endsWith("Run"),
  );
  expect(run).toBeDefined();
  if (run !== undefined && run.name !== "Run")
    expect(found.aliases.get("Run")).toBe(run.name);
});

test("a requirement's code link explains a plugin that cannot read the file", async () => {
  const { root } = consumer([]);
  const missing = await pluginDeclarations(root, "src/a.go", "package a\n");
  expect(missing.candidates).toEqual([]);
  expect(missing.note).toStartWith(
    "Its symbol-extractor plugin cannot read it: Go files need @getkibi/lang-go",
  );
  const broken = mkdtempSync(join(tmpdir(), "kibi-broken-plugin-"));
  roots.push(broken);
  writeFileSync(
    join(broken, "package.json"),
    JSON.stringify({
      kibi: {
        plugins: [
          {
            package: "kibi-plugin-unapproved",
            capabilities: { "kibi.symbol-extractor.v2": { mode: "augment" } },
          },
        ],
      },
    }),
  );
  const refused = await pluginDeclarations(broken, "src/a.go", "package a\n");
  expect(refused.candidates).toEqual([]);
  expect(refused.note).toContain("is not approved for maintenance");
});
