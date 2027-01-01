/**
 * A rule the person has just stated, which no commit holds yet, takes no
 * contradicted verdict: code that does not do it yet is the change to make.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { codeContradictionPath } from "@getkibi/agent-core/code-contradictions";
import { firmEditStatementVersion } from "@getkibi/agent-core/firm-edit-review";
import {
  type FirmEditReviewEntry,
  REVIEW_FIRM_EDIT_DEPS,
  executeReviewFirmEdit,
} from "../../src/public/operations/firm-edit-review.js";
import type { OperationContext } from "../../src/public/operations/types.js";

const ID = "REQ-purge-log";
const FILE = "src/purge.ts";
const STATEMENT = "The purge of trashed documents must log a summary line.";
const PURGE = (body: string) =>
  `export function purgeTrash(count: number): number {\n  ${body}\n}\n`;

let root: string;

function write(file: string, text: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
}

function git(...args: string[]): string {
  return execFileSync("git", ["-C", root, ...args], {
    encoding: "utf8",
  }).trim();
}

function commit(message: string): void {
  git("add", "-A");
  git("commit", "-q", "-m", message);
}

function rule(kind: "human" | "agent"): void {
  write(
    `.kb/requirements/${ID}.md`,
    `---\nid: ${ID}\ntitle: Purge log\ntype: req\nstatus: open\nfirmness: firm\norigin:\n  kind: ${kind}\n  ref: 'log the purge summary'\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
  );
}

async function review(
  verdict: FirmEditReviewEntry["verdict"],
  extra: Partial<FirmEditReviewEntry> = {},
): Promise<string> {
  const entry = {
    requirementId: ID,
    sourceFile: FILE,
    symbol: "purgeTrash",
    verdict,
    note: "It writes no summary line.",
    statementVersion: firmEditStatementVersion(STATEMENT),
    ...extra,
  } as FirmEditReviewEntry;
  try {
    return JSON.stringify(
      await executeReviewFirmEdit(
        { reviews: [entry] },
        { workspaceRoot: root } as OperationContext,
        {
          ...REVIEW_FIRM_EDIT_DEPS,
          changedGate: async () => ({
            exitCode: 0,
            stdout: JSON.stringify({ structuredContent: { messages: [] } }),
          }),
        },
      ),
    );
  } catch (error) {
    return `refused: ${(error as Error).message}`;
  }
}

const contradiction = () =>
  existsSync(
    path.join(root, codeContradictionPath(ID, FILE, "purgeTrash") as string),
  );

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "kibi-new-rule-"));
  git("init", "-q", "-b", "main");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  write(FILE, PURGE("return count;"));
  write(".kb/manifest.json", "{}\n");
  write(
    ".kb/symbols.yaml",
    `symbols:\n  - id: SYM-purge-trash\n    title: purgeTrash\n    sourceFile: ${FILE}\n    relationships:\n      - type: implements\n        target: ${ID}\n`,
  );
  commit("feat: purge the trash");
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("a contradicted verdict on a rule just stated", () => {
  test("is refused, and keeps is taken once the change is made", async () => {
    rule("human");
    const answer = await review("contradicted");
    expect(answer).toContain(
      `refused: ${ID} is a rule the person stated that no commit holds yet`,
    );
    expect(answer).toContain(
      'make the change and record verdict "keeps" for purgeTrash. Nothing was recorded.',
    );
    expect(contradiction()).toBe(false);
    write(FILE, PURGE('console.info("purged", count);\n  return count;'));
    expect(await review("keeps")).toContain("receipts");
  }, 120_000);

  test("leaves every other verdict its own answer", async () => {
    rule("human");
    expect(await review("holds", { requestQuote: "it holds" })).toContain(
      "holds only confirms an open contradiction or assumption",
    );
  }, 120_000);

  test("is accepted once a commit holds the rule", async () => {
    rule("human");
    commit("docs: record the purge log rule");
    expect(await review("contradicted")).not.toContain("refused:");
    expect(contradiction()).toBe(true);
  }, 120_000);

  test("is accepted for a rule an agent wrote", async () => {
    rule("agent");
    expect(await review("contradicted")).not.toContain("refused:");
    expect(contradiction()).toBe(true);
  }, 120_000);
});
