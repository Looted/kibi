import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  firmEditCodeHash,
  firmEditStatementHash,
} from "@getkibi/agent-core/firm-edit-review";
import { analyzeChangedFileImpact } from "../../../src/public/impact/analyzer.js";
import {
  serializeSiblingReview,
  siblingReviewPath,
} from "../../../src/public/impact/sibling-rules.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

const STATEMENT = "Every write route records who asked.";
const requirement = (id: string) =>
  `---\nid: ${id}\ntitle: ${id}\nstatus: open\nsemantic_text: ${STATEMENT}\nsemantic_inventory:\n  - claim_key: CLAIM-0000000000000000\n    claim_text: x\n    role: normative\n    status: ambiguous\n    span: {start: 0, end: 1}\n    subjects: [write.route]\n---\n\n${STATEMENT}\n`;
const link = (id: string, file: string, name: string, target: string) =>
  `  - id: ${id}\n    title: ${name}\n    sourceFile: ${file}\n    relationships:\n      - type: implements\n        target: ${target}\n`;
const ONE = "export function one(): number {\n  return 1;\n}\n";
const BULK = "export function bulk(): number {\n  return 2;\n}\n";
const BOTH = `symbols:\n${link("SYM-one", "src/one.ts", "one", "REQ-evidence")}${link("SYM-bulk", "src/bulk.ts", "bulk", "REQ-new")}`;

/** A base commit with one linked route; the index adds a second route and its link. */
function repository(base: Record<string, string> = {}) {
  const root = mkdtempSync(join(tmpdir(), "kibi-analyzer-sibling-"));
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
  write(".kb/requirements/REQ-evidence.md", requirement("REQ-evidence"));
  write(".kb/requirements/REQ-new.md", requirement("REQ-new"));
  write("src/one.ts", ONE);
  write(
    ".kb/symbols.yaml",
    `symbols:\n${link("SYM-one", "src/one.ts", "one", "REQ-evidence")}`,
  );
  for (const [file, content] of Object.entries(base)) write(file, content);
  git("add", ".");
  git("commit", "-qm", "base");
  write("src/bulk.ts", BULK);
  write(".kb/symbols.yaml", BOTH);
  git("add", ".");
  const siblings = async (sourceFiles?: string[]) =>
    (
      await analyzeChangedFileImpact({
        workspaceRoot: root,
        staged: true,
        ...(sourceFiles ? { sourceFiles } : {}),
      })
    ).impactDiagnostics.filter((entry) => entry.id.startsWith("sibling_rule_"));
  return { root, git, write, siblings };
}

describe("staged impact sibling rules", () => {
  test("names the siblings of a link the staged change adds, with the code read from the index", async () => {
    const repo = repository();
    // The working tree is not what is judged: the review reads the index.
    repo.write(
      "src/bulk.ts",
      "export function bulk(): number {\n  return 3;\n}\n",
    );
    const [finding, ...more] = await repo.siblings();
    expect(more).toEqual([]);
    expect(finding).toMatchObject({
      id: "sibling_rule_unreviewed",
      blocking: true,
      entityId: "SYM-bulk",
      files: ["src/bulk.ts"],
    });
    expect(finding?.message).toContain("REQ-evidence");
    expect(finding?.suggestion).toContain("kb_review_firm_edit");
  });

  test("a symbol the base commit already linked is not judged", async () => {
    const repo = repository({ "src/bulk.ts": BULK, ".kb/symbols.yaml": BOTH });
    expect(await repo.siblings()).toEqual([]);
  });

  test("a file the staged change edits is read from its analysis", async () => {
    const two =
      "export function two(): number {\n  return 1;\n}\n\nexport function extra(): number {\n  return 2;\n}\n";
    const withTwo = `symbols:\n${link("SYM-one", "src/one.ts", "one", "REQ-evidence")}${link("SYM-two", "src/two.ts", "two", "REQ-evidence")}`;
    const repo = repository({ "src/two.ts": two, ".kb/symbols.yaml": withTwo });
    repo.write("src/two.ts", `${two}// edited\n`);
    repo.write(
      ".kb/symbols.yaml",
      `${withTwo}${link("SYM-extra", "src/two.ts", "extra", "REQ-new")}`,
    );
    repo.git("add", ".");
    const findings = await repo.siblings();
    expect(findings.map((entry) => entry.entityId)).toEqual(["SYM-extra"]);
  });

  test("a renamed file counts as changed under both of its paths", async () => {
    const repo = repository();
    repo.git("mv", "src/one.ts", "src/uno.ts");
    repo.write(
      ".kb/symbols.yaml",
      `symbols:\n${link("SYM-one", "src/uno.ts", "one", "REQ-evidence")}${link("SYM-bulk", "src/bulk.ts", "bulk", "REQ-new")}`,
    );
    repo.git("add", ".");
    const findings = await repo.siblings();
    expect(findings.map((entry) => entry.entityId)).toEqual(["SYM-bulk"]);
  });

  test("names the siblings even when the base commit's knowledge does not compile", async () => {
    const repo = repository({
      ".kb/requirements/REQ-broken.md": "---\n: [\n---\n",
    });
    repo.git("rm", "-q", "-f", ".kb/requirements/REQ-broken.md");
    const [finding] = await repo.siblings();
    expect(finding?.id).toBe("sibling_rule_unreviewed");
  });

  test("the working tree is not judged for sibling rules", async () => {
    const repo = repository();
    const result = await analyzeChangedFileImpact({
      workspaceRoot: repo.root,
      sourceFiles: ["src/bulk.ts"],
    });
    expect(result.sourceFiles).toEqual(["src/bulk.ts"]);
    expect(
      result.impactDiagnostics.filter((entry) =>
        entry.id.startsWith("sibling_rule_"),
      ),
    ).toEqual([]);
  });

  test("a staged edit of a sibling's statement stales the verdicts recorded against the old one", async () => {
    const verdict = serializeSiblingReview({
      version: 1,
      requirementId: "REQ-evidence",
      sourceFile: "src/bulk.ts",
      symbol: "bulk",
      verdict: "not_applicable",
      note: "The bulk route never writes through that path.",
      statementHash: "sha256:older-statement",
      codeHash: "sha256:x",
      recordedAt: "2026-12-18T00:00:00.000Z",
    });
    const repo = repository({
      "src/bulk.ts": BULK,
      ".kb/symbols.yaml": BOTH,
      [siblingReviewPath("REQ-evidence", "src/bulk.ts", "bulk") as string]:
        verdict,
    });
    expect(await repo.siblings()).toEqual([]);
    repo.write(
      ".kb/requirements/REQ-evidence.md",
      requirement("REQ-evidence").replaceAll(STATEMENT, `${STATEMENT} Always.`),
    );
    repo.git("add", ".");
    const [finding, ...more] = await repo.siblings();
    expect(more).toEqual([]);
    expect(finding?.message).toContain("the requirement changed after");
  });
  const verdictFor = (statement: string) =>
    serializeSiblingReview({
      version: 1,
      requirementId: "REQ-evidence",
      sourceFile: "src/bulk.ts",
      symbol: "bulk",
      verdict: "not_applicable",
      note: "The bulk route never writes through that path.",
      statementHash: firmEditStatementHash(statement),
      codeHash: "sha256:x",
      recordedAt: "2026-12-18T00:00:00.000Z",
    });
  const verdictPath = siblingReviewPath(
    "REQ-evidence",
    "src/bulk.ts",
    "bulk",
  ) as string;

  test("a moved symbol is asked about even when the change deletes its old verdict file", async () => {
    const repo = repository({
      "src/bulk.ts": BULK,
      ".kb/symbols.yaml": BOTH,
      [verdictPath]: verdictFor(STATEMENT),
    });
    repo.git("mv", "src/bulk.ts", "src/write-bulk.ts");
    repo.git("rm", "-q", "-f", verdictPath);
    repo.write(
      ".kb/symbols.yaml",
      `symbols:\n${link("SYM-one", "src/one.ts", "one", "REQ-evidence")}${link("SYM-bulk", "src/write-bulk.ts", "bulk", "REQ-new")}`,
    );
    repo.git("add", ".");
    const [finding, ...more] = await repo.siblings();
    expect(more).toEqual([]);
    expect(finding?.message).toContain("REQ-evidence");
    expect(finding?.entityId).toBe("SYM-bulk");
  });

  test("a merge that takes a restated sibling and a verdict recorded for the old statement from its parents asks again", async () => {
    const repo = repository({ "src/bulk.ts": BULK, ".kb/symbols.yaml": BOTH });
    repo.git("checkout", "-q", "-b", "feature");
    repo.write(verdictPath, verdictFor(STATEMENT));
    repo.git("add", ".");
    repo.git("commit", "-qm", "verdict");
    repo.git("checkout", "-q", "main");
    repo.write(
      ".kb/requirements/REQ-evidence.md",
      requirement("REQ-evidence").replaceAll(STATEMENT, `${STATEMENT} Always.`),
    );
    repo.git("add", ".");
    repo.git("commit", "-qm", "restate");
    repo.git("merge", "-q", "--no-commit", "--no-ff", "feature");
    const [finding, ...more] = await repo.siblings();
    expect(more).toEqual([]);
    expect(finding?.message).toContain("the requirement changed after");
  });

  test("a matching staged verdict satisfies the sibling rule using head code and requirement text", async () => {
    const repo = repository({
      ".kb/requirements/REQ-evidence.md": `---\nid: REQ-evidence\ntitle: REQ-evidence\nstatus: open\nsemantic_inventory:\n  - claim_key: CLAIM-0000000000000000\n    claim_text: x\n    role: normative\n    status: ambiguous\n    span: {start: 0, end: 1}\n    subjects: [write.route]\n---\n\n${STATEMENT}\n\nAnd never drops the caller.\n`,
    });
    const matching = serializeSiblingReview({
      version: 1,
      requirementId: "REQ-evidence",
      sourceFile: "src/bulk.ts",
      symbol: "bulk",
      verdict: "not_applicable",
      note: "The bulk route never writes through that path.",
      statementHash: firmEditStatementHash(
        `${STATEMENT} And never drops the caller.`,
      ),
      codeHash: firmEditCodeHash(BULK, 1, 3) as string,
      recordedAt: "2026-12-18T00:00:00.000Z",
    });
    repo.write(verdictPath, matching);
    repo.git("add", ".");
    expect(await repo.siblings()).toEqual([]);
  });

  test("renaming a file with a verdict at its old path still flags the symbol under oldPath", async () => {
    const repo = repository({
      "src/bulk.ts": BULK,
      ".kb/symbols.yaml": BOTH,
      [verdictPath]: serializeSiblingReview({
        version: 1,
        requirementId: "REQ-evidence",
        sourceFile: "src/bulk.ts",
        symbol: "bulk",
        verdict: "not_applicable",
        note: "The bulk route never writes through that path.",
        statementHash: firmEditStatementHash(STATEMENT),
        codeHash: firmEditCodeHash(BULK, 1, 3) as string,
        recordedAt: "2026-12-18T00:00:00.000Z",
      }),
    });
    // Rename src/bulk.ts -> src/write-bulk.ts without touching .kb/symbols.yaml or the verdict:
    // changedPaths must include oldPath ("src/bulk.ts") so the stale verdict is caught.
    repo.git("mv", "src/bulk.ts", "src/write-bulk.ts");
    repo.git("add", ".");
    const findings = await repo.siblings();
    expect(findings.map((entry) => entry.entityId)).toEqual(["SYM-bulk"]);
  });
});
