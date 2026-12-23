import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { firmEditStatementHash } from "@getkibi/agent-core/firm-edit-review";
import {
  assertRangeSiblingRules,
  listSnapshotReviews,
  mergeInheritsKnowledge,
  rangeSiblingRuleDiagnostics,
  readBaseKnowledgeForSnapshot,
  siblingReviewListing,
} from "../../../src/public/impact/sibling-rules-range.js";
import {
  serializeSiblingReview,
  siblingReviewPath,
} from "../../../src/public/impact/sibling-rules.js";
import {
  captureDiffSnapshot,
  captureStagedSnapshot,
} from "../../../src/traceability/git-change-snapshot.js";
import { readSnapshotKnowledge } from "../../../src/traceability/snapshot-knowledge.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

const STATEMENT = "Every write route records who asked.";
const requirement = (id: string) =>
  `---\nid: ${id}\ntitle: ${id}\nstatus: open\nsemantic_text: ${STATEMENT}\nsemantic_inventory:\n  - claim_key: CLAIM-0000000000000000\n    claim_text: x\n    role: normative\n    status: ambiguous\n    span: {start: 0, end: 1}\n    subjects: [write.route]\n---\n\n${STATEMENT}\n`;

function repository() {
  const root = mkdtempSync(join(tmpdir(), "kibi-sibling-range-"));
  roots.push(root);
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  const write = (path: string, value: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), value);
  };
  git("init", "-q", "-b", "main");
  git("config", "user.name", "fixture");
  git("config", "user.email", "fixture@example.invalid");
  write(".kb/requirements/REQ-evidence.md", requirement("REQ-evidence"));
  write(".kb/requirements/REQ-new.md", requirement("REQ-new"));
  write("src/one.ts", "export function one(): number {\n  return 1;\n}\n");
  write(
    ".kb/symbols.yaml",
    "symbols:\n  - id: SYM-one\n    title: one\n    sourceFile: src/one.ts\n    relationships:\n      - type: implements\n        target: REQ-evidence\n",
  );
  git("add", ".");
  git("commit", "-qm", "base");
  const base = git("rev-parse", "HEAD");
  write("src/bulk.ts", "export function bulk(): number {\n  return 2;\n}\n");
  write(
    ".kb/symbols.yaml",
    "symbols:\n  - id: SYM-one\n    title: one\n    sourceFile: src/one.ts\n    relationships:\n      - type: implements\n        target: REQ-evidence\n  - id: SYM-bulk\n    title: bulk\n    sourceFile: src/bulk.ts\n    relationships:\n      - type: implements\n        target: REQ-new\n",
  );
  git("add", ".");
  git("commit", "-qm", "link the bulk route");
  return { root, git, write, base, head: () => git("rev-parse", "HEAD") };
}

describe("sibling rules of a range of commits", () => {
  test("names the siblings of a link the range adds, until a verdict is in it", async () => {
    const repo = repository();
    const snapshot = () =>
      captureDiffSnapshot(repo.root, repo.base, repo.head());
    const [finding] = await rangeSiblingRuleDiagnostics(snapshot());
    expect(finding).toMatchObject({
      id: "sibling_rule_unreviewed",
      entityId: "SYM-bulk",
    });
    await expect(assertRangeSiblingRules(snapshot())).rejects.toThrow(
      /sibling_rule_unreviewed: .*REQ-evidence/,
    );

    // A verdict whose code hash is out of date still counts here: the range
    // judges the requirement and the test, not the code.
    const file = siblingReviewPath("REQ-evidence", "src/bulk.ts", "bulk");
    repo.write(
      file as string,
      serializeSiblingReview({
        version: 1,
        requirementId: "REQ-evidence",
        sourceFile: "src/bulk.ts",
        symbol: "bulk",
        verdict: "not_applicable",
        note: "The bulk route never writes through that path.",
        statementHash: firmEditStatementHash(STATEMENT),
        codeHash: "sha256:from-an-earlier-commit",
        recordedAt: "2026-12-18T00:00:00.000Z",
      }),
    );
    repo.git("add", ".");
    repo.git("commit", "-qm", "verdict");
    expect(await rangeSiblingRuleDiagnostics(snapshot())).toEqual([]);
    await expect(assertRangeSiblingRules(snapshot())).resolves.toBeUndefined();
  });

  test("a sibling's statement edited in the range stales a verdict recorded against the old one", async () => {
    const repo = repository();
    repo.write(
      siblingReviewPath("REQ-evidence", "src/bulk.ts", "bulk") as string,
      serializeSiblingReview({
        version: 1,
        requirementId: "REQ-evidence",
        sourceFile: "src/bulk.ts",
        symbol: "bulk",
        verdict: "not_applicable",
        note: "The bulk route never writes through that path.",
        statementHash: firmEditStatementHash(STATEMENT),
        codeHash: "sha256:x",
        recordedAt: "2026-12-18T00:00:00.000Z",
      }),
    );
    repo.git("add", ".");
    repo.git("commit", "-qm", "verdict");
    const snapshot = () =>
      captureDiffSnapshot(repo.root, repo.base, repo.head());
    expect(await rangeSiblingRuleDiagnostics(snapshot())).toEqual([]);
    repo.write(
      ".kb/requirements/REQ-evidence.md",
      requirement("REQ-evidence").replaceAll(STATEMENT, `${STATEMENT} Always.`),
    );
    repo.git("add", ".");
    repo.git("commit", "-qm", "restate");
    const [finding, ...more] = await rangeSiblingRuleDiagnostics(snapshot());
    expect(more).toEqual([]);
    expect(finding?.message).toContain("the requirement changed after");
    await expect(assertRangeSiblingRules(snapshot())).rejects.toThrow(
      /sibling_rule_unreviewed/,
    );
  });

  test("a range that revives a retired symbol judges its links, and one that leaves it retired does not", async () => {
    const repo = repository();
    const symbols = (status: string) =>
      `symbols:\n  - id: SYM-one\n    title: one\n    sourceFile: src/one.ts\n    relationships:\n      - type: implements\n        target: REQ-evidence\n  - id: SYM-bulk\n    title: bulk\n    sourceFile: src/bulk.ts\n${status}    relationships:\n      - type: implements\n        target: REQ-new\n`;
    // The commit after the repository's own gives the symbol a retired status.
    repo.write(".kb/symbols.yaml", symbols("    status: deprecated\n"));
    repo.git("add", ".");
    repo.git("commit", "-qm", "retire the bulk route");
    const retired = repo.head();
    const snapshot = (base: string) =>
      captureDiffSnapshot(repo.root, base, repo.head());
    // A symbol that only changes to retired adds no link.
    expect(await rangeSiblingRuleDiagnostics(snapshot(repo.base))).toHaveLength(
      1,
    );
    // Dropping the status in a later commit revives it: its links are new.
    repo.write(".kb/symbols.yaml", symbols(""));
    repo.git("add", ".");
    repo.git("commit", "-qm", "revive the bulk route");
    const [revived, ...more] = await rangeSiblingRuleDiagnostics(
      snapshot(retired),
    );
    expect(more).toEqual([]);
    expect(revived).toMatchObject({
      id: "sibling_rule_unreviewed",
      entityId: "SYM-bulk",
    });
    await expect(assertRangeSiblingRules(snapshot(retired))).rejects.toThrow(
      /sibling_rule_unreviewed/,
    );
  });

  test("a range that adds no link has nothing to judge", async () => {
    const repo = repository();
    expect(
      await rangeSiblingRuleDiagnostics(
        captureDiffSnapshot(repo.root, repo.head(), repo.head()),
      ),
    ).toEqual([]);
  });
});

describe("listSnapshotReviews", () => {
  test("lists the verdict files of the tree, and none when git cannot list them", () => {
    const names = [
      ".kb/sibling-reviews/REQ-a/x--1.json",
      ".kb/sibling-reviews/REQ-a/y.txt",
    ];
    expect(
      listSnapshotReviews({
        headTree: "tree",
        readGit: () => Buffer.from(`${names.join("\0")}\0`),
      }),
    ).toEqual([names[0] as string]);
    expect(
      listSnapshotReviews({
        headTree: "tree",
        readGit: () => {
          throw new Error("no tree");
        },
      }),
    ).toEqual([]);
  });

  test("the gate option lists the same files", () => {
    const readGit = () => Buffer.from(".kb/sibling-reviews/REQ-a/x--1.json\0");
    expect(
      siblingReviewListing({
        headTree: "tree",
        baseTree: "base",
        readGit,
      }).listReviews(),
    ).toEqual([".kb/sibling-reviews/REQ-a/x--1.json"]);
  });

  test("the gate option reads a verdict file from the base tree and carries a merge's inherited paths", () => {
    const shown: string[] = [];
    const option = siblingReviewListing({
      headTree: "tree",
      baseTree: "base",
      readGit: (args) => {
        shown.push(args.join(" "));
        if (args.at(-1) === "base:gone.json") throw new Error("not there");
        return Buffer.from("text");
      },
      mergeInherited: [".kb/requirements/REQ-a.md"],
    });
    expect(option.readBaseReview("x.json")).toBe("text");
    expect(shown).toEqual(["show base:x.json"]);
    expect(option.readBaseReview("gone.json")).toBeUndefined();
    expect(option.mergeInherited).toEqual([".kb/requirements/REQ-a.md"]);
    expect(
      "mergeInherited" in
        siblingReviewListing({
          headTree: "tree",
          baseTree: "base",
          readGit: () => Buffer.from(""),
        }),
    ).toBe(false);
  });

  test("only knowledge files taken from a merged parent count", () => {
    expect(mergeInheritsKnowledge(undefined)).toBe(false);
    expect(mergeInheritsKnowledge([])).toBe(false);
    expect(mergeInheritsKnowledge(["src/a.ts", "docs/.kb/x"])).toBe(false);
    expect(mergeInheritsKnowledge(["src/a.ts", ".kb/requirements/R.md"])).toBe(
      true,
    );
  });

  test("readBaseKnowledgeForSnapshot reads baseTree on non-merge and falls back to empty on invalid trees", () => {
    const repo = repository();
    const diff = captureDiffSnapshot(repo.root, repo.base, repo.head());
    expect(
      readBaseKnowledgeForSnapshot(diff).map((r) => r.entity.id),
    ).toContain("SYM-one");
    expect(
      readBaseKnowledgeForSnapshot({
        ...diff,
        mergeParentTrees: [],
      }).map((r) => r.entity.id),
    ).toContain("SYM-one");
    expect(
      readBaseKnowledgeForSnapshot({
        readGit: () => {
          throw new Error("corrupt");
        },
        baseTree: "deadbeef",
        readBlobs: () => new Map(),
      }),
    ).toEqual([]);
  });

  test("readBaseKnowledgeForSnapshot reads real merge parent trees when synthetic mergeResolutionBase has missing relationship endpoints", () => {
    const repo = repository();
    // Base has REQ-evidence, REQ-new, SYM-one. Create a side branch from base
    // that adds a new symbol + a relationship shard referencing it, and revives
    // SYM-one while main retires SYM-one and adds SYM-main in .kb/symbols.yaml.
    repo.git("checkout", "-q", "-b", "side", repo.base);
    repo.write(
      ".kb/tests/TEST-side.md",
      "---\nid: TEST-side\ntitle: Side test\nstatus: open\n---\n",
    );
    repo.write(
      ".kb/symbols.yaml",
      "symbols:\n  - id: SYM-one\n    title: one\n    sourceFile: src/one.ts\n    status: active\n    relationships:\n      - type: implements\n        target: REQ-evidence\n      - type: covered_by\n        target: TEST-side\n  - id: SYM-side\n    title: side\n    sourceFile: src/side.ts\n    status: active\n    relationships:\n      - type: implements\n        target: REQ-new\n",
    );
    repo.write(
      ".kb/relationships/aa.yaml",
      "relationships:\n  - from: SYM-side\n    type: covered_by\n    to: TEST-side\n",
    );
    repo.git("add", ".");
    repo.git("commit", "-qm", "side adds symbol and relationship shard");

    repo.git("checkout", "-q", "main");
    repo.write(
      ".kb/symbols.yaml",
      "symbols:\n  - id: SYM-one\n    title: one\n    sourceFile: src/one.ts\n    status: retired\n    relationships:\n      - type: implements\n        target: REQ-evidence\n  - id: SYM-bulk\n    title: bulk\n    sourceFile: src/bulk.ts\n    status: active\n    relationships:\n      - type: implements\n        target: REQ-new\n",
    );
    repo.git("add", ".");
    repo.git("commit", "-qm", "main edits symbols.yaml");

    // Start a merge without committing; resolve .kb/symbols.yaml to include
    // both sides while .kb/relationships/aa.yaml is inherited unchanged from side.
    try {
      repo.git("merge", "--no-commit", "--no-ff", "side");
    } catch {
      // Expected conflict on .kb/symbols.yaml.
    }
    repo.write(
      ".kb/symbols.yaml",
      "symbols:\n  - id: SYM-one\n    title: one\n    sourceFile: src/one.ts\n    status: active\n    relationships:\n      - type: implements\n        target: REQ-evidence\n      - type: covered_by\n        target: TEST-side\n  - id: SYM-bulk\n    title: bulk\n    sourceFile: src/bulk.ts\n    status: active\n    relationships:\n      - type: implements\n        target: REQ-new\n  - id: SYM-side\n    title: side\n    sourceFile: src/side.ts\n    status: active\n    relationships:\n      - type: implements\n        target: REQ-new\n",
    );
    repo.git("add", ".");

    const snapshot = captureStagedSnapshot(repo.root);
    expect(snapshot.mergeParentTrees).toHaveLength(2);
    // Synthetic baseTree has main's symbols.yaml (no SYM-side) + side's aa.yaml
    // referencing SYM-side, so direct compilation throws.
    expect(() =>
      readSnapshotKnowledge(
        snapshot.readGit,
        snapshot.baseTree,
        snapshot.readBlobs,
      ),
    ).toThrow(/missing endpoint/);

    const knowledge = readBaseKnowledgeForSnapshot(snapshot);
    const byId = new Map(knowledge.map((r) => [r.entity.id, r]));
    expect(byId.has("SYM-bulk")).toBe(true);
    expect(byId.has("SYM-side")).toBe(true);
    const symOne = byId.get("SYM-one");
    expect(symOne?.entity.status).toBe("active");
    expect(symOne?.relationships).toEqual([
      { from: "SYM-one", type: "implements", to: "REQ-evidence" },
      { from: "SYM-one", type: "covered_by", to: "TEST-side" },
    ]);
  });
});
