import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  ASSUMPTION_VERSION,
  assumptionPath,
  serializeAssumption,
} from "@getkibi/agent-core/assumptions";
import {
  CODE_CONTRADICTION_VERSION,
  type CodeContradiction,
  codeContradictionPath,
  serializeCodeContradiction,
} from "@getkibi/agent-core/code-contradictions";
import {
  FIRM_EDIT_RECEIPT_VERSION,
  firmEditCodeHash,
  firmEditReceiptPath,
  firmEditStatementHash,
  serializeFirmEditReceipt,
} from "@getkibi/agent-core/firm-edit-review";
import * as repositoryFiles from "@getkibi/agent-core/git-repository-files";
import { analyzeChangedFileImpact } from "../../../src/public/impact/analyzer.js";
import type { ChangedFileImpactOptions } from "../../../src/public/impact/types.js";
import { expectGolden } from "../helpers/golden.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

const requirement = (id: string, title: string, status = "open") =>
  `---\nid: ${id}\ntitle: ${title}\nstatus: ${status}\n---\n${title}.\n`;

const symbol = (
  id: string,
  title: string,
  sourceFile: string,
  relationships: readonly (readonly [string, string])[],
) =>
  [
    `  - id: ${id}`,
    `    title: ${title}`,
    `    sourceFile: ${sourceFile}`,
    "    status: active",
    ...(relationships.length === 0 ? [] : ["    relationships:"]),
    ...relationships.flatMap(([type, target]) => [
      `      - type: ${type}`,
      `        target: ${target}`,
    ]),
  ].join("\n");

const BASE: Record<string, string> = {
  ".kb/requirements/REQ-upload.md": requirement(
    "REQ-upload",
    "Uploads keep their name",
  ),
  ".kb/requirements/REQ-edited.md": requirement(
    "REQ-edited",
    "Edited statements are reviewed",
  ),
  ".kb/requirements/REQ-old.md": requirement(
    "REQ-old",
    "Old behavior",
    "deprecated",
  ),
  ".kb/requirements/REQ-extra.md": requirement("REQ-extra", "Extra rule"),
  ".kb/requirements/REQ-more.md": requirement("REQ-more", "More rules"),
  ".kb/tests/TEST-upload.md":
    "---\nid: TEST-upload\ntitle: Upload test\nstatus: passing\n---\nUpload test.\n",
  ".kb/symbols.yaml": [
    "symbols:",
    symbol("SYM-upload", "upload", "src/upload.ts", [
      ["implements", "REQ-upload"],
    ]),
    symbol("SYM-edit", "edit", "src/edit.ts", [["implements", "REQ-edited"]]),
    symbol("SYM-loose", "loose", "src/loose.ts", []),
    symbol("SYM-elsewhere", "ElsewhereService", "src/elsewhere.ts", [
      ["implements", "REQ-upload"],
      ["implements", "REQ-edited"],
      ["implements", "REQ-extra"],
      ["implements", "REQ-old"],
      ["implements", "REQ-more"],
    ]),
    symbol("SYM-store", "Store", "src/store.ts", [["implements", "REQ-extra"]]),
    symbol("SYM-vanished", "vanished", "src/store.ts", [
      ["implements", "REQ-extra"],
    ]),
    symbol("SYM-stable", "stableAnchor", "src/edit.ts", [
      ["implements", "REQ-edited"],
    ]),
    "",
  ].join("\n"),
  "src/upload.ts": "export function upload(): string {\n  return 'a';\n}\n",
  "src/edit.ts":
    "export function stableAnchor(): number {\n  return 1;\n}\n\nexport function edit(): string {\n  return 'a';\n}\n",
  "src/store.ts":
    "export class Store {\n  save(): number {\n    return 1;\n  }\n\n  load(): number {\n    return 1;\n  }\n}\n",
  "src/mode.ts": "export function mode(): number {\n  return 1;\n}\n",
  "src/moved.ts":
    "export function first(): number {\n  return 1;\n}\n\nexport function second(): number {\n  return 1;\n}\n\nexport function third(): number {\n  return 1;\n}\n",
  "src/loose.ts": "export function loose(): string {\n  return 'a';\n}\n",
  "src/elsewhere.ts": "export function elsewhere(): number {\n  return 1;\n}\n",
  "src/gone.ts": "export function gone(): number {\n  return 1;\n}\n",
  "notes.txt": "first\n",
};

function repo(files: Record<string, string> = BASE) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "kibi-analyzer-")));
  roots.push(root);
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, stdio: "pipe" });
  const write = (file: string, content: string | Buffer) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), content);
  };
  git("init", "-q");
  git("config", "user.name", "Kibi test");
  git("config", "user.email", "kibi-test@example.invalid");
  git("config", "commit.gpgsign", "false");
  for (const [file, content] of Object.entries(files)) write(file, content);
  git("add", ".");
  git("commit", "-q", "-m", "baseline");
  return { root, git, write };
}

/** The result with the workspace path replaced, for a golden file. */
const portable = (root: string, value: unknown) =>
  JSON.parse(JSON.stringify(value).replaceAll(root, "<root>"));

const changeSources = (f: ReturnType<typeof repo>) => {
  f.write(
    "src/upload.ts",
    "export function upload(): string {\n  return 'b';\n}\n\n// implements REQ-missing\nexport function extra(): number {\n  return 2;\n}\n",
  );
  f.write(
    "src/edit.ts",
    "export function stableAnchor(): number {\n  return 1;\n}\n\nexport function edit(): string {\n  return 'b';\n}\n",
  );
  f.write(
    "src/store.ts",
    "export class Store {\n  save(): number {\n    return 2;\n  }\n\n  load(): number {\n    return 1;\n  }\n}\n",
  );
  f.write(
    "src/loose.ts",
    "export function loose(): string {\n  return 'b';\n}\n",
  );
  f.write(
    ".kb/requirements/REQ-edited.md",
    requirement("REQ-edited", "Edited statements are reviewed again"),
  );
};

describe("staged impact", () => {
  const staged = () => {
    const f = repo();
    changeSources(f);
    f.write("notes.txt", "second\n");
    f.write("blob.bin", Buffer.from([0, 1, 2, 0]));
    symlinkSync("src/upload.ts", join(f.root, "link.ts"));
    f.git("rm", "-q", "src/gone.ts");
    chmodSync(join(f.root, "src/mode.ts"), 0o755);
    f.git("mv", "src/moved.ts", "src/renamed.ts");
    f.write(
      "src/renamed.ts",
      "export function first(): number {\n  return 1;\n}\n\nexport function second(): number {\n  return 2;\n}\n\nexport function third(): number {\n  return 1;\n}\n",
    );
    f.git("add", "-A");
    return f;
  };
  const run = (
    f: ReturnType<typeof repo>,
    extra: Partial<ChangedFileImpactOptions> = {},
  ) =>
    analyzeChangedFileImpact({ workspaceRoot: f.root, staged: true, ...extra });

  test("reads every changed path of the captured snapshot", async () => {
    const f = staged();
    // The working tree no longer matches what was staged.
    f.write("src/upload.ts", "export function tampered() {}\n");
    const result = await run(f);
    expectGolden("analyzer-staged", portable(f.root, result));
    expect(result.sourceFiles).toEqual([
      "blob.bin",
      "link.ts",
      "notes.txt",
      "src/edit.ts",
      "src/gone.ts",
      "src/loose.ts",
      "src/mode.ts",
      "src/renamed.ts",
      "src/store.ts",
      "src/upload.ts",
    ]);
  });

  test("judges a whole-file link on the staged content, not the working tree", async () => {
    const f = staged();
    // Unstaged: the class the snapshot declares is gone from the working tree.
    f.write("src/store.ts", "export function unstaged(): void {}\n");
    const result = await run(f);
    const finding = result.impactDiagnostics.find(
      (entry) =>
        entry.id === "symbol_granularity_violation" &&
        entry.entityId === "SYM-vanished",
    );
    expect(finding?.evidence?.granularSymbols).toEqual([
      "Store",
      "Store.load",
      "Store.save",
    ]);
  });

  test("keeps to the named files", async () => {
    const f = staged();
    const result = await run(f, {
      sourceFiles: ["src/loose.ts", join(f.root, "notes.txt")],
    });
    expectGolden("analyzer-staged-scoped", portable(f.root, result));
    expect(result.sourceFiles).toEqual(["notes.txt", "src/loose.ts"]);
  });

  test("caps and drops diagnostics", async () => {
    const f = staged();
    const all = await run(f);
    expect(all.impactDiagnostics.length).toBeGreaterThan(1);
    expect(await run(f, { maxDiagnostics: -1 })).toEqual(all);
    expect((await run(f, { maxDiagnostics: 0 })).impactDiagnostics).toEqual([]);
    const capped = await run(f, { maxDiagnostics: 1 });
    expect(capped.impactDiagnostics).toEqual(all.impactDiagnostics.slice(0, 1));
    const none = await run(f, { includeImpactDiagnostics: false });
    expect(none.impactDiagnostics).toEqual([]);
    expect(none.extractedSymbols).toEqual(all.extractedSymbols);
  });

  test("blocks a source the snapshot cannot analyze", async () => {
    const f = repo();
    f.write("src/bad.ts", "export function broken( {\n");
    f.git("add", "-A");
    await expect(run(f)).rejects.toThrow(
      /^Source analysis partial for src\/bad\.ts: /,
    );
  });
});

describe("working-tree impact", () => {
  test("reads changed files and the requirement documents beside them", async () => {
    const f = repo();
    changeSources(f);
    const result = await analyzeChangedFileImpact({
      workspaceRoot: f.root,
      includeWorkingTreeDiff: true,
    });
    expectGolden("analyzer-working-tree", portable(f.root, result));
  });

  test("names unlinked files that were asked about", async () => {
    const f = repo();
    f.write(
      "src/fresh.ts",
      "export function fresh(): number {\n  return 1;\n}\n",
    );
    const result = await analyzeChangedFileImpact({
      workspaceRoot: f.root,
      sourceFiles: ["src/fresh.ts", "src/loose.ts", "src/upload.ts"],
    });
    expectGolden("analyzer-working-tree-named", portable(f.root, result));
  });
});

describe("firm-edit reviews", () => {
  const UPLOAD = "export function upload(): string {\n  return 'b';\n}\n";
  const RECEIPT = firmEditReceiptPath(
    "REQ-upload",
    "src/upload.ts",
    "upload",
  ) as string;
  const keeps = (content: string) =>
    serializeFirmEditReceipt({
      version: FIRM_EDIT_RECEIPT_VERSION,
      requirementId: "REQ-upload",
      sourceFile: "src/upload.ts",
      symbol: "upload",
      verdict: "keeps",
      note: "Same name.",
      statementHash: firmEditStatementHash("Uploads keep their name."),
      codeHash: firmEditCodeHash(content, 1, 3) as string,
      startLine: 1,
      endLine: 3,
      recordedAt: "2026-11-16T00:00:00.000Z",
    });
  const firmIds = (result: { impactDiagnostics: readonly { id: string }[] }) =>
    result.impactDiagnostics
      .map((entry) => entry.id)
      .filter((id) => id.startsWith("firm_edit_"));

  test("a staged edit counts the receipt the index holds, for the code staged", async () => {
    const f = repo();
    f.write("src/upload.ts", UPLOAD);
    f.git("add", "-A");
    const run = () =>
      analyzeChangedFileImpact({ workspaceRoot: f.root, staged: true });
    expect(firmIds(await run())).toEqual(["firm_edit_unreviewed"]);
    f.write(RECEIPT, keeps(UPLOAD));
    // Not staged yet, so it does not count.
    expect(firmIds(await run())).toEqual(["firm_edit_unreviewed"]);
    f.git("add", "-A");
    expect(firmIds(await run())).toEqual([]);
    // A receipt for other code does not match the staged code.
    f.write(RECEIPT, keeps(BASE["src/upload.ts"] as string));
    f.git("add", "-A");
    expect(firmIds(await run())).toEqual(["firm_edit_unreviewed"]);
  });

  test("a working-tree edit counts the receipt on disk", async () => {
    const f = repo();
    f.write("src/upload.ts", UPLOAD);
    const run = () =>
      analyzeChangedFileImpact({
        workspaceRoot: f.root,
        includeWorkingTreeDiff: true,
      });
    expect(firmIds(await run())).toEqual(["firm_edit_unreviewed"]);
    f.write(RECEIPT, keeps(UPLOAD));
    expect(firmIds(await run())).toEqual([]);
  });

  test("an edit of firm code whose requirement records no reason warns, staged or in the working tree", async () => {
    const reasonIds = (result: {
      impactDiagnostics: readonly { id: string; blocking?: boolean }[];
    }) =>
      result.impactDiagnostics
        .filter((entry) => entry.id === "firm_reason_missing")
        .map((entry) => entry.blocking);
    const f = repo();
    f.write("src/upload.ts", UPLOAD);
    const workingTree = () =>
      analyzeChangedFileImpact({
        workspaceRoot: f.root,
        includeWorkingTreeDiff: true,
      });
    expect(reasonIds(await workingTree())).toEqual([false]);
    f.git("add", "-A");
    expect(
      reasonIds(
        await analyzeChangedFileImpact({ workspaceRoot: f.root, staged: true }),
      ),
    ).toEqual([false]);
    // The reason, or the person's answer that they gave none, is on record.
    for (const reason of [
      "Names are how users find files.",
      "Reason not stated.",
    ]) {
      f.write(
        ".kb/requirements/REQ-upload.md",
        `${BASE[".kb/requirements/REQ-upload.md"]}\n## Context\n\n${reason}\n`,
      );
      expect(reasonIds(await workingTree()), reason).toEqual([]);
    }
  });
});

describe("firm requirements around the changed code", () => {
  const UPLOAD = "export function upload(): string {\n  return 'b';\n}\n";
  const SYMBOLS = BASE[".kb/symbols.yaml"] as string;
  const SUCCESSOR = [
    "---",
    "id: REQ-successor",
    "title: Uploads keep their name and type",
    "status: open",
    "links:",
    "  - type: supersedes",
    "    target: REQ-upload",
    "---",
    "Uploads keep their name and type.",
    "",
  ].join("\n");
  /** Each diagnostic as `id entity`, in report order. */
  const found = (result: {
    impactDiagnostics: readonly { id: string; entityId?: string }[];
  }) =>
    result.impactDiagnostics.map((entry) => `${entry.id} ${entry.entityId}`);
  const staged = (f: ReturnType<typeof repo>) =>
    analyzeChangedFileImpact({ workspaceRoot: f.root, staged: true });
  const workingTree = (f: ReturnType<typeof repo>) =>
    analyzeChangedFileImpact({
      workspaceRoot: f.root,
      includeWorkingTreeDiff: true,
    });

  test("a staged edit of code a current requirement replaced raises nothing for it", async () => {
    const f = repo();
    f.write("src/upload.ts", UPLOAD);
    f.git("add", "-A");
    const before = found(await staged(f));
    expect(before).toContain("requirement_statement_unverified REQ-upload");
    expect(before).toContain("firm_edit_unreviewed REQ-upload");
    f.write(".kb/requirements/REQ-successor.md", SUCCESSOR);
    f.git("add", "-A");
    const after = found(await staged(f));
    expect(after.filter((entry) => entry.endsWith(" REQ-upload"))).toEqual([]);
  });

  test("a working-tree edit of code a current requirement replaced raises nothing for it", async () => {
    const f = repo();
    f.write("src/upload.ts", UPLOAD);
    const before = found(await workingTree(f));
    expect(before).toContain("requirement_statement_unverified REQ-upload");
    expect(before).toContain("firm_edit_unreviewed REQ-upload");
    f.write(".kb/requirements/REQ-successor.md", SUCCESSOR);
    const after = found(await workingTree(f));
    expect(after.filter((entry) => entry.endsWith(" REQ-upload"))).toEqual([]);
  });

  const withRecord = (extra: string) => ({
    ...BASE,
    ".kb/symbols.yaml": `${SYMBOLS}${extra}\n`,
  });
  const unreviewed = (result: Parameters<typeof found>[0]) =>
    found(result).filter((entry) => entry.startsWith("firm_edit_unreviewed"));

  test("a staged rename of firm code leaves its record behind, judged at the old path", async () => {
    const f = repo();
    f.git("mv", "src/edit.ts", "src/edit-renamed.ts");
    f.git("add", "-A");
    expect(unreviewed(await staged(f))).toEqual([
      "firm_edit_unreviewed REQ-edited",
    ]);
  });

  test("a staged deletion of firm code is judged against its record", async () => {
    const f = repo();
    f.git("rm", "-q", "src/upload.ts");
    expect(unreviewed(await staged(f))).toEqual([
      "firm_edit_unreviewed REQ-upload",
    ]);
  });

  test("firm code renamed to a file that is not source is judged at its old path", async () => {
    const f = repo();
    mkdirSync(join(f.root, "docs"));
    f.git("mv", "src/upload.ts", "docs/upload.md");
    expect(unreviewed(await staged(f))).toEqual([
      "firm_edit_unreviewed REQ-upload",
    ]);
  });

  test("a staged file the base never held has no base declarations", async () => {
    const f = repo(
      withRecord(
        symbol("SYM-dangling", "dangling", "src/dangling.ts", [
          ["implements", "REQ-upload"],
        ]),
      ),
    );
    f.write(
      "src/dangling.ts",
      "export function dangling(): number {\n  return 1;\n}\n",
    );
    f.git("add", "-A");
    expect(unreviewed(await staged(f))).toEqual([
      "firm_edit_unreviewed REQ-upload",
    ]);
  });

  test("a staged file that is not source and the base never held has no base declarations", async () => {
    const f = repo(
      withRecord(
        symbol("SYM-guide", "guide", "docs/guide.md", [
          ["implements", "REQ-upload"],
        ]),
      ),
    );
    mkdirSync(join(f.root, "docs"));
    f.write("docs/guide.md", "# Guide\n");
    f.git("add", "-A");
    expect(unreviewed(await staged(f))).toEqual([]);
  });

  test("a staged copy has no base declarations at its own path", async () => {
    const lines = Array.from(
      { length: 20 },
      (_, index) => `  const value${index} = ${index};`,
    );
    const shared = `export function shared(): number {\n${lines.join("\n")}\n  return 1;\n}\n`;
    const f = repo({
      ...withRecord(
        symbol("SYM-copy", "shared", "src/copy.ts", [
          ["implements", "REQ-upload"],
        ]),
      ),
      "src/shared.ts": shared,
    });
    f.write("src/copy.ts", shared.replace("function shared", "function other"));
    f.git("add", "-A");
    expect(unreviewed(await staged(f))).toEqual([]);
  });

  test("a staged edit of the symbol manifest is checked for the records it removes", async () => {
    const f = repo();
    f.write(
      ".kb/symbols.yaml",
      SYMBOLS.replace(/ {2}- id: SYM-edit[\s\S]*?REQ-edited\n/, ""),
    );
    f.git("add", "-A");
    expect(unreviewed(await staged(f))).toEqual([
      "firm_edit_unreviewed REQ-edited",
    ]);
  });

  test("a manifest moved out of .kb removes every record it held", async () => {
    const f = repo();
    mkdirSync(join(f.root, "docs"));
    f.git("mv", ".kb/symbols.yaml", "docs/symbols.yaml");
    expect(unreviewed(await staged(f))).toEqual([
      "firm_edit_unreviewed REQ-edited",
      "firm_edit_unreviewed REQ-extra",
      "firm_edit_unreviewed REQ-more",
      "firm_edit_unreviewed REQ-upload",
    ]);
  });

  test("a base whose knowledge cannot be read names no removal", async () => {
    const f = repo({
      ...BASE,
      ".kb/relationships/bad.yaml": "nothing: here\n",
    });
    f.write(".kb/relationships/bad.yaml", "relationships: []\n");
    f.write("src/upload.ts", UPLOAD);
    f.git("add", "-A");
    expect(unreviewed(await staged(f))).toEqual([
      "firm_edit_unreviewed REQ-upload",
    ]);
  });

  describe("a recorded contradiction of a requirement", () => {
    const record = (statementHash: string, confirmed?: object) =>
      serializeCodeContradiction({
        version: CODE_CONTRADICTION_VERSION,
        requirementId: "REQ-upload",
        sourceFile: "src/upload.ts",
        symbol: "upload",
        note: "The code renames uploads.",
        statementHash,
        codeHash: "0".repeat(64),
        startLine: 1,
        endLine: 3,
        recordedAt: "2026-11-16T00:00:00.000Z",
        ...(confirmed === undefined
          ? {}
          : { confirmed: confirmed as CodeContradiction["confirmed"] }),
      });
    const file = codeContradictionPath(
      "REQ-upload",
      "src/upload.ts",
      "upload",
    ) as string;
    const contradicted = (result: Parameters<typeof found>[0]) =>
      found(result).filter((entry) =>
        entry.startsWith("firm_requirement_contradicted"),
      );
    const hash = firmEditStatementHash("Uploads keep their name.");

    test("names the commit behind the contradicted code", async () => {
      const f = repo();
      f.write(file, record(hash));
      const message = async (scope: typeof staged) =>
        (await scope(f)).impactDiagnostics.find(
          (entry) => entry.id === "firm_requirement_contradicted",
        )?.message;
      expect(await message(workingTree)).toContain(" (current behaviour from ");
      f.git("add", "-A");
      expect(await message(staged)).toContain(" (current behaviour from ");
    });

    test("blocks a staged change that holds it", async () => {
      const f = repo();
      f.write(file, record(hash));
      f.git("add", "-A");
      expect(contradicted(await staged(f))).toEqual([
        "firm_requirement_contradicted REQ-upload",
      ]);
    });

    test("ignores a staged record the person confirmed or the statement outgrew", async () => {
      const f = repo();
      f.write(
        file,
        record(hash, {
          quote: "It holds.",
          recordedAt: "2026-11-17T00:00:00Z",
        }),
      );
      f.git("add", "-A");
      expect(contradicted(await staged(f))).toEqual([]);
      f.write(file, record("1".repeat(64)));
      f.git("add", "-A");
      expect(contradicted(await staged(f))).toEqual([]);
    });

    test("only warns once the choice made against it is recorded", async () => {
      const f = repo();
      f.write(file, record(hash));
      f.write(
        assumptionPath(
          "REQ-upload",
          "code_contradiction",
          "src/upload.ts",
          "upload",
        ) as string,
        serializeAssumption({
          version: ASSUMPTION_VERSION,
          kind: "code_contradiction",
          requirementId: "REQ-upload",
          statementHash: hash,
          question: "Keep the rename?",
          recommendation: "Keep it.",
          rollback: [],
          recordedAt: "2026-11-16T00:00:00.000Z",
          sourceFile: "src/upload.ts",
          symbol: "upload",
          behaviourCommit: "abc1234",
          side: "keep_code",
        }),
      );
      const severity = async (scope: typeof staged) =>
        (await scope(f)).impactDiagnostics.find(
          (entry) => entry.id === "firm_requirement_contradicted",
        )?.severity;
      expect(await severity(workingTree)).toBe("warning");
      f.git("add", "-A");
      expect(await severity(staged)).toBe("warning");
    });

    test("blocks a working tree that holds it", async () => {
      const f = repo();
      f.write(file, record(hash));
      expect(contradicted(await workingTree(f))).toEqual([
        "firm_requirement_contradicted REQ-upload",
      ]);
    });
  });
});

describe("firm code in a language a plugin reads", () => {
  const PACKAGES = join(import.meta.dir, "..", "..", "..", "..");
  const python = (...functions: string[]) =>
    `${functions.map((body) => `def ${body}`).join("\n\n\n")}\n`;
  const foo = (value: number) => `foo():\n    return ${value}`;
  const bar = "bar():\n    return 2";

  function pythonRepo() {
    const f = repo({
      ".gitignore": "node_modules\n",
      "package.json": JSON.stringify({
        name: "fixture",
        version: "1.0.0",
        private: true,
        devDependencies: {
          "@getkibi/plugin-treesitter": "*",
          "@getkibi/lang-python": "*",
        },
        kibi: {
          plugins: [
            {
              package: "@getkibi/plugin-treesitter",
              capabilities: {
                "kibi.symbol-extractor.v2": { mode: "augment" },
              },
            },
          ],
        },
      }),
      ".kb/requirements/REQ-upload.md": BASE[
        ".kb/requirements/REQ-upload.md"
      ] as string,
      ".kb/symbols.yaml": `symbols:\n${symbol("SYM-foo", "foo", "src/a.py", [
        ["implements", "REQ-upload"],
      ])}\n`,
      "src/a.py": python(foo(1), bar),
    });
    mkdirSync(join(f.root, "node_modules", "@getkibi"), { recursive: true });
    for (const name of ["plugin-treesitter", "lang-python"])
      symlinkSync(
        join(PACKAGES, name),
        join(f.root, "node_modules", "@getkibi", name),
      );
    return f;
  }
  const run = (f: ReturnType<typeof repo>) =>
    analyzeChangedFileImpact({ workspaceRoot: f.root, staged: true });
  const firm = (result: {
    impactDiagnostics: readonly { id: string; message: string }[];
  }) =>
    result.impactDiagnostics
      .filter((entry) => entry.id.startsWith("firm_"))
      .map((entry) => entry.id);

  test("a staged deletion of the code is judged against its record", async () => {
    const f = pythonRepo();
    f.write("src/a.py", python(bar));
    f.git("add", "-A");
    expect(firm(await run(f))).toEqual([
      "firm_edit_unreviewed",
      "firm_reason_missing",
    ]);
  });

  test("a staged edit of the body is an edit, not a removal", async () => {
    const f = pythonRepo();
    f.write("src/a.py", python(foo(5), bar));
    f.git("add", "-A");
    const result = await run(f);
    const unreviewed = result.impactDiagnostics.find(
      (entry) => entry.id === "firm_edit_unreviewed",
    );
    expect(unreviewed?.message).toContain("foo in src/a.py (no review");
    expect(unreviewed?.message).not.toContain("removed");
  });
});

describe("impact where no Git executable can be found", () => {
  test("refuses a Git diff by name, and still judges named files", async () => {
    const root = mkdtempSync(join(tmpdir(), "kibi-impact-no-git-"));
    roots.push(root);
    const missing = spyOn(repositoryFiles, "gitMissingIn").mockReturnValue(
      true,
    );
    try {
      for (const diff of [{ staged: true }, { includeWorkingTreeDiff: true }])
        await expect(
          analyzeChangedFileImpact({ workspaceRoot: root, ...diff }),
        ).rejects.toMatchObject({
          code: "GIT_NOT_AVAILABLE",
          message: expect.stringContaining("The impact of a Git change"),
        });
      await expect(
        analyzeChangedFileImpact({ workspaceRoot: root, sourceFiles: [] }),
      ).resolves.toBeDefined();
    } finally {
      missing.mockRestore();
    }
  });
});
