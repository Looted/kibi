import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { changedCheckContent } from "../../src/public/operations/changed-check.js";
import {
  type ConsumerWorkspace,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * kibi check --changed --base judges a commit range as one commit onto its
 * merge-base: new unowned code refuses it, debt the base already had does
 * not, and the real repository is never written.
 */

let workspace: ConsumerWorkspace;

const OLD = (value: number) =>
  `export function oldFn(): number {\n  return ${value};\n}\n`;
const NEW = "export function newFn(): number {\n  return 1;\n}\n";

beforeAll(() => {
  workspace = createConsumerWorkspace("kibi-changed-base-");
  workspace.write("src/old.ts", OLD(1));
  workspace.git("add", "-A");
  workspace.git("commit", "-qm", "base");
  workspace.git("checkout", "-qb", "topic");
}, 300_000);

afterAll(() => workspace?.cleanup());

function judge(...extra: string[]) {
  const run = workspace.kibi([
    "check",
    "--changed",
    "--base",
    "main",
    "--json",
    ...extra,
  ]);
  return {
    run,
    content: changedCheckContent({
      exitCode: run.status ?? 1,
      stdout: run.stdout,
      stderr: run.stderr,
    }),
  };
}

describe("kibi check --changed --base", () => {
  test("refuses a new unowned symbol, inherits an edited one the base had left unowned, and writes nothing", () => {
    workspace.write("src/old.ts", OLD(2));
    workspace.write("src/new.ts", NEW);
    workspace.git("add", "-A");
    workspace.git("commit", "-qm", "edit the old function and add a new one");
    const head = workspace.git("rev-parse", "HEAD");
    const branches = workspace.git("branch", "--list");

    const refused = judge();
    expect(refused.run.status).toBe(1);
    expect(refused.content.commitAllowed).toBe(false);
    const owners = refused.content.ownerFindings as Array<{
      symbol: string;
      state: string;
    }>;
    expect(owners.map((finding) => finding.symbol)).toEqual(["newFn"]);
    expect(owners[0]?.state).toBe("new");
    // Machine-readable, and the inherited one is named, not judged.
    expect(refused.content.messages.join("\n")).toContain(
      "Inherited: oldFn (src/old.ts) already had no owner at the merge-base",
    );

    expect(workspace.git("rev-parse", "HEAD")).toBe(head);
    expect(workspace.git("branch", "--list")).toBe(branches);
    expect(workspace.git("status", "--porcelain")).toBe("");
    expect(workspace.git("diff", "--cached", "--name-only")).toBe("");
  }, 300_000);

  test("passes once the range holds only inherited debt", () => {
    workspace.git("rm", "-q", "src/new.ts");
    workspace.git("commit", "-qm", "drop the new function");
    const passed = judge();
    expect(passed.run.status).toBe(0);
    expect(passed.content.commitAllowed).toBe(true);
    expect(passed.content.ownerFindings ?? []).toEqual([]);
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
});
