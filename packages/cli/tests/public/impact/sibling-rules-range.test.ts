import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { firmEditStatementHash } from "@getkibi/agent-core/firm-edit-review";
import {
  assertRangeSiblingRules,
  rangeSiblingRuleDiagnostics,
} from "../../../src/public/impact/sibling-rules-range.js";
import {
  serializeSiblingReview,
  siblingReviewPath,
} from "../../../src/public/impact/sibling-rules.js";
import { captureDiffSnapshot } from "../../../src/traceability/git-change-snapshot.js";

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

  test("a range that adds no link has nothing to judge", async () => {
    const repo = repository();
    expect(
      await rangeSiblingRuleDiagnostics(
        captureDiffSnapshot(repo.root, repo.head(), repo.head()),
      ),
    ).toEqual([]);
  });
});
