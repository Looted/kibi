import { afterEach, describe, expect, spyOn, test } from "bun:test";
import * as childProcess from "node:child_process";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { SourceQuarantine } from "../../../src/commands/sync/quarantine.js";
import {
  admitExtractedSources,
  receiptHistoryQuarantine,
  receiptHistoryViolation,
} from "../../../src/commands/sync/receipt-history.js";
import type { ExtractionResult } from "../../../src/extractors/markdown.js";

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

describe("receiptHistoryViolation boundaries", () => {
  test("a receipt recorded twice in the committed history is not a reorder", () => {
    expect(receiptHistoryViolation([first, first], [first])).toBeNull();
  });

  test("a receipt that finished at the same time replaces a removed one", () => {
    expect(
      receiptHistoryViolation([first], [receipt("PR-aaaaaaaa9", 1)]),
    ).toBeNull();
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
    git("init", "-q", "-b", "main", "..");
    return { workspace, git, commit };
  }

  test("holds the file to the committed history, not to later receipts", () => {
    const { workspace, commit } = repository();
    expect(
      receiptHistoryQuarantine(workspace, source, "TEST-x", [], "h"),
    ).toBeNull();
    commit([first]);
    expect(
      receiptHistoryQuarantine(workspace, source, "TEST-x", [first], "h"),
    ).toBeNull();
    expect(
      receiptHistoryQuarantine(workspace, source, "TEST-x", undefined, "h"),
    ).toEqual(
      expect.objectContaining({
        source,
        hash: "h",
        code: "PROOF_RECEIPT_HISTORY_REWRITTEN",
      }),
    );
  });

  test("names the violation and how to repair it", () => {
    const { workspace, commit } = repository();
    commit([first]);
    expect(
      receiptHistoryQuarantine(workspace, source, "TEST-x", [], "h"),
    ).toEqual({
      source,
      code: "PROOF_RECEIPT_HISTORY_REWRITTEN",
      message: `Proof receipt history of ${source} was rewritten: committed receipt PR-aaaaaaaa1 was removed and no receipt as new replaces it.`,
      fix: `Restore the committed receipts (git checkout HEAD -- ${source}), then record new evidence with kibi prove and drop superseded receipts with kibi proof compact, not by hand. Then run kibi sync.`,
      hash: "h",
      blockedRelationships: 0,
    });
  });

  test("a committed test without receipts accepts its first ones", () => {
    const { workspace, commit } = repository();
    commit([]);
    expect(
      receiptHistoryQuarantine(workspace, source, "TEST-x", [first], "h"),
    ).toBeNull();
  });

  test("accepts either side of a merge", () => {
    const { workspace, git, commit } = repository();
    const rewritten = { ...second, outcome: "passed" };
    const theirs = [rewritten, receipt("PR-aaaaaaaa4", 4)];
    commit([first]);
    git("checkout", "-q", "-b", "other");
    commit(theirs);
    git("checkout", "-q", "main");
    commit([first, second]);
    try {
      git("merge", "--no-commit", "other");
    } catch {
      // The receipts conflict; MERGE_HEAD is set either way.
    }
    // Each side is a rewrite of the other, and each may be taken.
    for (const side of [theirs, [first, second]])
      expect(
        receiptHistoryQuarantine(workspace, source, "TEST-x", side, "h"),
      ).toBeNull();
    expect(
      receiptHistoryQuarantine(workspace, source, "TEST-x", [], "h")?.message,
    ).toContain("PR-aaaaaaaa1 was removed");
  });

  test("a committed test with no receipt field holds nothing to keep", () => {
    const { workspace, git } = repository();
    writeFileSync(
      path.join(workspace, source),
      "---\nid: TEST-x\ntitle: x\ntype: test\nstatus: active\n---\nbody\n",
    );
    git("add", "-A");
    git("commit", "-q", "-m", "c");
    expect(
      receiptHistoryQuarantine(workspace, source, "TEST-x", [], "h"),
    ).toBeNull();
  });

  test("reads a committed copy of several megabytes whole", () => {
    const { workspace, git } = repository();
    writeFileSync(
      path.join(workspace, source),
      document([first]).replace("title: x", `title: ${"x".repeat(3_000_000)}`),
    );
    git("add", "-A");
    git("commit", "-q", "-m", "c");
    expect(
      receiptHistoryQuarantine(workspace, source, "TEST-x", [], "h")?.message,
    ).toContain("PR-aaaaaaaa1 was removed");
  });

  test("holds a moved test to the history of the file it came from", () => {
    const { workspace, git } = repository();
    const write = (file: string, text: string) =>
      writeFileSync(path.join(workspace, file), text);
    // Other files name the same id: a requirement, another test that quotes it
    // in its body, and a note. None of them is the test.
    write(
      "a-req.md",
      "---\nid: TEST-x\ntitle: r\ntype: req\nstatus: open\n---\nbody\n",
    );
    write(
      "b-other.md",
      `${document([]).replace("TEST-x", "TEST-b")}id: TEST-x\n`,
    );
    write("zz-note.md", "---\nid: TEST-x\n---\n");
    write("zz-only-note.md", "---\nid: TEST-note\n---\n");
    write("a-broken.md", "---\nid: TEST-x\n: [\n---\n");
    // Enough ids before it that the search prints more than a pipe holds.
    write(
      "a-many.md",
      Array.from({ length: 20_000 }, (_, id) => `id: N-${id}\n`).join(""),
    );
    // The id may be quoted.
    write(
      source,
      document([first, second]).replace("id: TEST-x", 'id: "TEST-x"'),
    );
    git("add", "-A");
    git("commit", "-q", "-m", "c");
    // A person's Git settings do not change what a search is read as: full
    // names would not be paths of the workspace, a member folder here.
    for (const setting of ["grep.lineNumber", "grep.column", "grep.fullName"])
      git("config", setting, "true");
    git("config", "color.ui", "always");
    // Nor do attributes: a binary file's matching lines are still searched.
    write(".gitattributes", "*.md binary\n");
    const moved = "tests/proofs/renamed.md";
    mkdirSync(path.join(workspace, "tests/proofs"));
    git("mv", source, moved);
    const judged = (testId: string, receipts: object[]) =>
      receiptHistoryQuarantine(workspace, moved, testId, receipts, "h");
    const calls = spyOn(childProcess, "spawnSync");
    // Most of the document is its receipts, so Git itself sees no rename.
    expect(judged("TEST-x", [])).toEqual(
      expect.objectContaining({
        source: moved,
        message: `Proof receipt history of ${moved} was rewritten: committed receipt PR-aaaaaaaa1 was removed and no receipt as new replaces it.`,
        fix: `Restore the committed receipts (they are in ${source}: git show HEAD:./${source}), then record new evidence with kibi prove and drop superseded receipts with kibi proof compact, not by hand. Then run kibi sync.`,
      }),
    );
    // One search of the id lines finds every candidate.
    expect(
      calls.mock.calls
        .map((call) => call[1] as string[])
        .filter(([command]) => command === "grep"),
    ).toContainEqual([
      "grep",
      "--no-line-number",
      "--no-column",
      "--color=never",
      "--no-full-name",
      "-a",
      "-z",
      "-E",
      "^id:[[:space:]]",
      "HEAD",
      "--",
      "*.md",
      "*.mdx",
    ]);
    calls.mockRestore();
    expect(judged("TEST-x", [first, second])).toBeNull();
    expect(judged("TEST-y", [])).toBeNull();
    // The commit names this id, but no test there has it.
    expect(judged("TEST-note", [])).toBeNull();
  });

  test("searches each commit once for the tests that moved", () => {
    const { workspace, commit } = repository();
    commit([first]);
    const judged = (files: Map<string, Map<string, string[]>>) =>
      receiptHistoryQuarantine(
        workspace,
        "tests/TEST-moved.md",
        "TEST-x",
        [],
        "h",
        { blobs: new Map(), files },
      );
    const index = new Map<string, Map<string, string[]>>();
    expect(judged(index)).not.toBeNull();
    expect([...(index.get("HEAD")?.keys() ?? [])]).toEqual(["TEST-x"]);
    // What was listed before is not listed again.
    expect(
      judged(
        new Map([
          ["HEAD", new Map()],
          ["MERGE_HEAD", new Map()],
        ]),
      ),
    ).toBeNull();
  });

  test("holds a test moved onto another's path to its own history", () => {
    const { workspace, git, commit } = repository();
    const other = "tests/TEST-other.md";
    writeFileSync(
      path.join(workspace, other),
      document([receipt("PR-ccccccccc", 3)]).replace("TEST-x", "TEST-other"),
    );
    commit([first]);
    git("rm", "-q", other);
    git("mv", source, other);
    const judged = (receipts: object[]) =>
      receiptHistoryQuarantine(workspace, other, "TEST-x", receipts, "h");
    expect(judged([first])).toBeNull();
    expect(judged([{ ...first, outcome: "failed" }])).toEqual(
      expect.objectContaining({
        message: `Proof receipt history of ${other} was rewritten: committed receipt PR-aaaaaaaa1 was changed.`,
        fix: expect.stringContaining(`they are in ${source}:`),
      }),
    );
  });

  test("holds a committed document whose id changed to its own history", () => {
    const { workspace, commit } = repository();
    commit([first]);
    expect(
      receiptHistoryQuarantine(workspace, source, "TEST-renamed", [], "h"),
    ).not.toBeNull();
  });

  test("admits every source but those that failed ingestion or rewrote receipts", () => {
    const { workspace, commit } = repository();
    // A committed history that only a test is held to.
    writeFileSync(path.join(workspace, "kept.md"), document([first]));
    commit([first]);
    const result = (
      type: string,
      file: string,
      receipts?: object[],
      id = "TEST-x",
    ) =>
      ({
        entity: {
          id,
          type,
          source: path.join(workspace, file),
          proof_receipts: receipts,
        },
        relationships: [],
      }) as unknown as ExtractionResult;
    const results = [
      result("test", source),
      result("req", "failed.md"),
      result("req", "kept.md"),
      result("test", "tests/TEST-new.md", undefined, "TEST-new"),
    ];
    const run = (validateOnly: boolean) => {
      const failedCacheKeys = new Set<string>();
      const quarantined: SourceQuarantine[] = [];
      const admitted = admitExtractedSources({
        workspaceRoot: workspace,
        validateOnly,
        results,
        inventoryFailures: new Map([["failed.md", {}]]),
        hashes: { [source]: "h" },
        failedCacheKeys,
        quarantined,
      });
      return { admitted, failedCacheKeys: [...failedCacheKeys], quarantined };
    };
    // One Git process reads the committed copy of every test.
    const reads = spyOn(childProcess, "execFileSync");
    const shown = run(false);
    expect(
      reads.mock.calls.filter((call) => call[1]?.includes("cat-file")),
    ).toHaveLength(1);
    reads.mockRestore();
    expect(shown).toEqual({
      admitted: [results[2], results[3]] as ExtractionResult[],
      failedCacheKeys: [source],
      quarantined: [expect.objectContaining({ source, hash: "h" })],
    });
    // Validation judges what is written, not what history it replaces.
    expect(run(true)).toEqual({
      admitted: [results[0], results[2], results[3]] as ExtractionResult[],
      failedCacheKeys: [],
      quarantined: [],
    });
  });
});
