import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { changedCheckContent } from "../../src/public/operations/changed-check.js";
import {
  type ConsumerWorkspace,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * kibi check --changed --base judges a commit range as one commit onto its
 * merge-base, exactly as kibi check --staged judges that diff, and never
 * writes the real repository.
 */

let workspace: ConsumerWorkspace;

const OLD = (value: number) =>
  `export function oldFn(): number {\n  return ${value};\n}\n`;
const UNTOUCHED = "export function keepFn(): number {\n  return 7;\n}\n";
const NEW = "export function newFn(): number {\n  return 1;\n}\n";

beforeAll(() => {
  workspace = createConsumerWorkspace("kibi-changed-base-");
  workspace.write("src/old.ts", OLD(1));
  workspace.write("src/keep.ts", UNTOUCHED);
  workspace.git("add", "-A");
  workspace.git("commit", "-qm", "base");
  workspace.git("checkout", "-qb", "topic");
}, 300_000);

afterAll(() => workspace?.cleanup());

const blocking = (run: {
  status: number | null;
  stdout: string;
  stderr: string;
}) => {
  const content = changedCheckContent({
    exitCode: run.status ?? 1,
    stdout: run.stdout,
    stderr: run.stderr,
  });
  const owners = (content.ownerFindings ?? []) as Array<{
    symbol: string;
    state: string;
  }>;
  return {
    content,
    keys: [
      ...owners.map((finding) => `owner:${finding.symbol}:${finding.state}`),
      ...[
        ...content.violations,
        ...content.diagnostics,
        ...content.qualityDiagnostics,
      ]
        .filter((finding) => finding.blocks === "commit")
        .map((finding) => `${String(finding.rule ?? finding.id)}`),
    ].sort(),
  };
};

describe("kibi check --changed --base", () => {
  test("judges a one-commit range exactly as kibi check --staged judges the same diff, and writes nothing", () => {
    workspace.write("src/old.ts", OLD(2));
    workspace.write("src/new.ts", NEW);
    workspace.git("add", "-A");
    workspace.git(
      "commit",
      "-qm",
      "edit the unowned function and add a new one",
    );
    const head = workspace.git("rev-parse", "HEAD");
    const branches = workspace.git("branch", "--list");

    const ranged = workspace.kibi([
      "check",
      "--changed",
      "--base",
      "main",
      "--json",
    ]);
    expect(ranged.status).toBe(1);
    const range = blocking(ranged);
    // The edited, already-unowned function is refused like the new one.
    expect(range.keys).toContain("owner:oldFn:new");
    expect(range.keys).toContain("owner:newFn:new");
    // The untouched unowned function is debt, not judged.
    expect(range.keys.join(" ")).not.toContain("keepFn");

    // The real repository is as it was.
    expect(workspace.git("rev-parse", "HEAD")).toBe(head);
    expect(workspace.git("branch", "--list")).toBe(branches);
    expect(workspace.git("status", "--porcelain")).toBe("");
    expect(workspace.git("diff", "--cached", "--name-only")).toBe("");

    // The same diff staged onto the base, judged by the commit gate itself.
    workspace.git("checkout", "-q", "main");
    workspace.git("merge", "--squash", "topic");
    const staged = workspace.kibi(["check", "--staged", "--json"]);
    expect(staged.status).toBe(1);
    expect(blocking(staged).keys).toStrictEqual(range.keys);
    workspace.git("reset", "-q", "--hard");
    workspace.git("checkout", "-q", "topic");
  }, 300_000);

  test("passes when the range holds no refused change", () => {
    workspace.git("rm", "-q", "src/new.ts");
    workspace.write("src/old.ts", OLD(1));
    workspace.git("add", "-A");
    workspace.git("commit", "-qm", "undo");
    const run = workspace.kibi([
      "check",
      "--changed",
      "--base",
      "main",
      "--json",
    ]);
    expect(run.status).toBe(0);
    expect(blocking(run).content.commitAllowed).toBe(true);
  }, 300_000);

  test("refuses a base that names no commit, with its code and not as a failed run", () => {
    const run = workspace.kibi([
      "check",
      "--changed",
      "--base",
      "origin/nope",
      "--json",
    ]);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("Error [VALIDATION_FAILED]:");
    expect(run.stderr).toContain('"origin/nope" does not name a commit');
    expect(run.stderr).not.toContain("OPERATION_FAILED");
  }, 300_000);

  test("refuses histories that share no commit, as a shallow clone has, with its code and not as a failed run", () => {
    const emptyTree = workspace.git("hash-object", "-t", "tree", "/dev/null");
    const lonely = workspace.git("commit-tree", emptyTree, "-m", "lonely");
    const run = workspace.kibi([
      "check",
      "--changed",
      "--base",
      lonely,
      "--json",
    ]);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("Error [VALIDATION_FAILED]:");
    expect(run.stderr).toContain("share no commit");
    expect(run.stderr).not.toContain("OPERATION_FAILED");
  }, 300_000);

  test("refuses --base with paths, with its code and not as a failed run", () => {
    const run = workspace.kibi([
      "check",
      "--changed",
      "src/old.ts",
      "--base",
      "main",
      "--json",
    ]);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("Error [VALIDATION_FAILED]:");
    expect(run.stderr).toContain("cannot be limited to paths");
    expect(run.stderr).not.toContain("OPERATION_FAILED");
  }, 300_000);
});
