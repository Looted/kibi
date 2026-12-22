import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  receiptHistoryQuarantine,
  receiptHistoryViolation,
} from "../../../src/commands/sync/receipt-history.js";

const hex = "a".repeat(64);
const receipt = (id: string, day: number, outcome = "passed") => ({
  version: "kibi.proof-receipt.v1",
  receipt_id: id,
  test_id: "TEST-x",
  scope: "end_to_end",
  outcome,
  code_snapshot: hex,
  environment_hash: hex,
  started_at: `2026-01-0${day}T00:00:00.000Z`,
  finished_at: `2026-01-0${day}T00:01:00.000Z`,
  artifact_digest: hex,
  contract_hash: hex,
  fingerprint: hex,
  fingerprint_components: {
    contract: hex,
    integration: hex,
    command: hex,
    bindings: hex,
    producer: hex,
  },
  integration_id: "i",
  producer: { name: "p" },
  command_argv: ["node"],
  run_outcome: outcome,
  proof_results: [],
});
const first = receipt("PR-aaaaaaaa1", 1);
const second = receipt("PR-aaaaaaaa2", 2, "failed");

describe("receiptHistoryViolation", () => {
  test("accepts appends and receipts that a newer one replaces", () => {
    expect(receiptHistoryViolation([], [])).toBeNull();
    expect(receiptHistoryViolation([first], [first, second])).toBeNull();
    expect(receiptHistoryViolation([first, second], [second])).toBeNull();
    expect(
      receiptHistoryViolation([first, second], [receipt("PR-aaaaaaaa3", 3)]),
    ).toBeNull();
  });

  test("refuses a removed, changed or reordered receipt", () => {
    expect(receiptHistoryViolation([first, second], [first])).toBe(
      "committed receipt PR-aaaaaaaa2 was removed and no receipt as new replaces it",
    );
    expect(receiptHistoryViolation([first], [])).toContain(
      "PR-aaaaaaaa1 was removed",
    );
    expect(
      receiptHistoryViolation([second], [{ ...second, outcome: "passed" }]),
    ).toBe("committed receipt PR-aaaaaaaa2 was changed");
    expect(receiptHistoryViolation([first, second], [second, first])).toBe(
      "committed receipt PR-aaaaaaaa2 was reordered",
    );
  });
});

describe("receiptHistoryQuarantine", () => {
  let root: string | undefined;
  afterEach(() => {
    if (root) rmSync(root, { recursive: true, force: true });
    root = undefined;
  });

  const source = "tests/TEST-x.md";
  const document = (receipts: object[]) =>
    `---\nid: TEST-x\ntitle: x\ntype: test\nstatus: active\nverification_scope: end_to_end\nproof_receipts: ${JSON.stringify(receipts)}\n---\nbody\n`;

  /** A Git repository whose workspace is a member folder of it. */
  function repository() {
    root = mkdtempSync(path.join(tmpdir(), "kibi-receipt-history-"));
    const workspace = path.join(root, "member");
    mkdirSync(path.join(workspace, "tests"), { recursive: true });
    const git = (...args: string[]) =>
      execFileSync(
        "git",
        ["-c", "user.name=t", "-c", "user.email=t@t", ...args],
        { cwd: workspace, stdio: "pipe" },
      );
    const commit = (receipts: object[]) => {
      writeFileSync(path.join(workspace, source), document(receipts));
      git("add", "-A");
      git("commit", "-q", "-m", "c");
    };
    git("init", "-q", "-b", "main");
    return { workspace, git, commit };
  }

  test("holds the file to the committed history, not to later receipts", () => {
    const { workspace, commit } = repository();
    expect(receiptHistoryQuarantine(workspace, source, [], "h")).toBeNull();
    commit([first]);
    expect(
      receiptHistoryQuarantine(workspace, source, [first], "h"),
    ).toBeNull();
    expect(receiptHistoryQuarantine(workspace, source, undefined, "h")).toEqual(
      expect.objectContaining({
        source,
        hash: "h",
        code: "PROOF_RECEIPT_HISTORY_REWRITTEN",
      }),
    );
  });

  test("accepts either side of a merge", () => {
    const { workspace, git, commit } = repository();
    commit([first]);
    git("checkout", "-q", "-b", "other");
    commit([receipt("PR-aaaaaaaa4", 4)]);
    git("checkout", "-q", "main");
    commit([first, second]);
    try {
      git("merge", "--no-commit", "other");
    } catch {
      // The receipts conflict; MERGE_HEAD is set either way.
    }
    expect(
      receiptHistoryQuarantine(
        workspace,
        source,
        [receipt("PR-aaaaaaaa4", 4)],
        "h",
      ),
    ).toBeNull();
    expect(
      receiptHistoryQuarantine(workspace, source, [], "h")?.message,
    ).toContain("PR-aaaaaaaa1 was removed");
  });
});
