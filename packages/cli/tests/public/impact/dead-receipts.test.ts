import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import {
  FIRM_EDIT_REMOVED_CODE_HASH,
  firmEditReceiptPath,
} from "@getkibi/agent-core/firm-edit-review";
import { checkCommand } from "../../../src/commands/check.js";
import { analyzeChangedFileImpact } from "../../../src/public/impact/analyzer.js";
import { siblingReviewPath } from "../../../src/public/impact/sibling-rules.js";

const CLI = resolve(import.meta.dir, "../../../bin/kibi");
const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

const requirement = (id: string, firmness: "firm" | "default") =>
  `---\nid: ${id}\ntitle: ${id}\nstatus: open\nfirmness: ${firmness}\nsemantic_text: Every write records who asked.\n---\n\nEvery write records who asked.\n`;
const record = (name: string, target: string) =>
  `  - id: SYM-${name}\n    title: ${name}\n    sourceFile: src/routes.ts\n    relationships:\n      - type: implements\n        target: ${target}\n`;
const code = (...names: string[]) =>
  names.map((name) => `export function ${name}() {\n  return 1;\n}\n`).join("");
const receipt = (
  requirementId: string,
  symbol: string,
  codeHash = "sha256:old",
) =>
  `${JSON.stringify({ version: 1, requirementId, sourceFile: "src/routes.ts", symbol, verdict: "keeps", note: "kept", statementHash: "sha256:s", codeHash, startLine: 1, endLine: 3, recordedAt: "2026-12-18T00:00:00.000Z" })}\n`;
const firmPath = (id: string, symbol: string) =>
  firmEditReceiptPath(id, "src/routes.ts", symbol) as string;
const verdictPath = (id: string, symbol: string) =>
  siblingReviewPath(id, "src/routes.ts", symbol) as string;

/** `keep` and `gone` in one file, `gone` removed with its record in the index. */
function repository(
  files: Record<string, string>,
  target = "REQ-open",
  after = code("keep"),
) {
  const root = mkdtempSync(join(tmpdir(), "kibi-dead-receipt-"));
  roots.push(root);
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8" });
  const write = (file: string, content: string) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), content);
  };
  git("init", "-q", "-b", "main");
  git("config", "user.name", "fixture");
  git("config", "user.email", "fixture@example.invalid");
  write(".kb/requirements/REQ-open.md", requirement("REQ-open", "default"));
  write(".kb/requirements/REQ-firm.md", requirement("REQ-firm", "firm"));
  write("src/routes.ts", code("keep", "gone"));
  write(
    ".kb/symbols.yaml",
    `symbols:\n${record("keep", "REQ-open")}${record("gone", target)}`,
  );
  for (const [file, content] of Object.entries(files)) write(file, content);
  git("add", ".");
  git("commit", "-qm", "base");
  write("src/routes.ts", after);
  write(".kb/symbols.yaml", `symbols:\n${record("keep", "REQ-open")}`);
  git("add", ".");
  const dead = async () =>
    (
      await analyzeChangedFileImpact({ workspaceRoot: root, staged: true })
    ).impactDiagnostics.filter((entry) => entry.id === "review_receipt_dead");
  return { root, git, write, dead };
}

describe("receipts of removed code", () => {
  test("gives the command that removes a removed symbol's receipts, and it works", async () => {
    const verdict = verdictPath("REQ-firm", "gone");
    const stale = firmPath("REQ-open", "gone");
    const repo = repository({
      [verdict]: "{}\n",
      [stale]: receipt("REQ-open", "gone"),
      [verdictPath("REQ-firm", "keep")]: "{}\n",
    });
    const [finding, ...more] = await repo.dead();
    expect(more).toEqual([]);
    expect(finding).toMatchObject({
      severity: "warning",
      blocking: false,
      files: ["src/routes.ts", stale, verdict],
    });
    expect(finding?.message).toBe(
      "The change removes gone from src/routes.ts, and 2 review receipts are still recorded for it.",
    );
    const command = `git rm -- '${stale}' '${verdict}'`;
    expect(finding?.suggestion).toContain(command);
    execFileSync("sh", ["-c", command], { cwd: repo.root });
    expect(existsSync(join(repo.root, stale))).toBe(false);
    expect(await repo.dead()).toEqual([]);
  });

  test("kibi check --staged prints the command without blocking on it", () => {
    const verdict = verdictPath("REQ-firm", "gone");
    const repo = repository({ [verdict]: "{}\n" });
    const run = spawnSync("bun", [CLI, "check", "--staged"], {
      cwd: repo.root,
      encoding: "utf8",
      env: { ...process.env, KIBI_BRANCH: undefined },
    });
    const output = `${run.stdout}${run.stderr}`;
    expect(output).toContain(`git rm -- '${verdict}'`);
  });

  test("keeps the receipt recorded for the removal itself", async () => {
    const repo = repository({
      [firmPath("REQ-open", "gone")]: receipt(
        "REQ-open",
        "gone",
        FIRM_EDIT_REMOVED_CODE_HASH,
      ),
    });
    expect(await repo.dead()).toEqual([]);
  });

  test("keeps a firm requirement's receipt, which the gate asks to record again", async () => {
    const path = firmPath("REQ-firm", "gone");
    const repo = repository(
      { [path]: receipt("REQ-firm", "gone") },
      "REQ-firm",
    );
    expect(await repo.dead()).toEqual([]);
  });

  test("names a firm requirement's receipt for code that did not implement it", async () => {
    const path = firmPath("REQ-firm", "gone");
    const repo = repository({ [path]: receipt("REQ-firm", "gone") });
    expect((await repo.dead()).map((entry) => entry.files)).toEqual([
      ["src/routes.ts", path],
    ]);

    // The staged check reads the same base knowledge to decide that.
    const cwd = process.cwd();
    const lines: string[] = [];
    const spies = (["log", "error", "warn"] as const).map((level) =>
      spyOn(console, level).mockImplementation((...args: unknown[]) => {
        lines.push(args.join(" "));
      }),
    );
    try {
      process.chdir(repo.root);
      await checkCommand({ staged: true });
    } finally {
      process.chdir(cwd);
      for (const spy of spies) spy.mockRestore();
    }
    expect(lines.join("\n")).toContain(`git rm -- '${path}'`);
  }, 120_000);

  test("leaves a receipt the change itself records", async () => {
    const repo = repository({});
    repo.write(verdictPath("REQ-firm", "gone"), "{}\n");
    repo.git("add", ".");
    expect(await repo.dead()).toEqual([]);
  });

  test("says nothing while the code is still there", async () => {
    const repo = repository(
      { [verdictPath("REQ-firm", "gone")]: "{}\n" },
      "REQ-open",
      code("keep", "gone"),
    );
    expect(await repo.dead()).toEqual([]);
  });
});
