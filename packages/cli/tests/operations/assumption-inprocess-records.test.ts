/**
 * What a firm-edit review records and answers, one case at a time, over a
 * repository where the code is older than its rule.
 */
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  spyOn,
  test,
} from "bun:test";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import {
  assumptionFileHash,
  assumptionPath,
  openAssumptions,
  readAssumptions,
  serializeAssumption,
} from "@getkibi/agent-core/assumptions";
import {
  codeContradictionPath,
  serializeCodeContradiction,
} from "@getkibi/agent-core/code-contradictions";
import {
  codeOriginOf,
  contradictedCodeNote,
  describeCodeOrigin,
  editTouchesStatement,
} from "@getkibi/agent-core/code-drift";
import {
  claimStopDecisionNote,
  markDecisionFlag,
} from "@getkibi/agent-core/decision-guard";
import {
  firmEditStatementHash,
  firmEditStatementVersion,
} from "@getkibi/agent-core/firm-edit-review";
import {
  codePredatingRecord,
  readEntitySummary,
} from "@getkibi/agent-core/knowledge-index";
import { runHook as antigravityHook } from "../../../antigravity/src/hook-runner.js";
import { runHook as claudeHook } from "../../../claude/src/hook-runner.js";
import { runHook as codexHook } from "../../../codex/src/hook-runner.js";
import { runHook as cursorHook } from "../../../cursor/src/hook-runner.js";
import { pullRequestBeforeReason } from "../../../vibe/src/guard.js";
import { runHook as zcodeHook } from "../../../zcode/src/hook-runner.js";
import { registerFoundationCommands } from "../../src/cli-register-foundation.js";
import { assumptionGuardCommand } from "../../src/commands/assumption-guard.js";
import { reportOpenAssumptionsToCi } from "../../src/public/operations/code-contradictions.js";
import {
  type FirmEditReviewEntry,
  REVIEW_FIRM_EDIT_DEPS,
  executeReviewFirmEdit,
} from "../../src/public/operations/firm-edit-review.js";
import type { OperationContext } from "../../src/public/operations/types.js";
import { collectSignoffSummary } from "../../src/signoff/collect.js";
import { renderSignoffHtml } from "../../src/signoff/html.js";
import {
  renderSignoffChatMarkdown,
  renderSignoffMarkdown,
} from "../../src/signoff/markdown.js";
import { programWith } from "../helpers/command-surface.js";

const ID = "REQ-inline";
const STATEMENT = "A document file must be served inline to the browser.";
const QUESTION = "Should documents stay attachments despite the inline rule?";
const SERVE = (disposition: string) =>
  `export function serveDocument(name: string): string {\n  return \`${disposition}; filename=\${name}\`;\n}\n`;

let root: string;
let attachmentCommit: string;

function write(file: string, text: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
}

function git(...args: string[]): string {
  return execFileSync("git", ["-C", root, ...args], {
    encoding: "utf8",
  }).trim();
}

function commit(message: string): string {
  git("add", "-A");
  git("commit", "-q", "-m", message);
  return git("rev-parse", "--short", "HEAD");
}

async function review(
  extra: Partial<FirmEditReviewEntry>,
  dryRun = false,
  deps: Partial<typeof REVIEW_FIRM_EDIT_DEPS> = {},
): Promise<string> {
  const entry = {
    requirementId: ID,
    sourceFile: "src/serve.ts",
    symbol: "serveDocument",
    verdict: "assumption",
    note: "Keep attachments: inline documents allow XSS.",
    statementVersion: firmEditStatementVersion(STATEMENT),
    ...extra,
  } as FirmEditReviewEntry;
  try {
    const result = await executeReviewFirmEdit(
      { reviews: [entry], ...(dryRun ? { dryRun } : {}) },
      { workspaceRoot: root } as OperationContext,
      {
        ...REVIEW_FIRM_EDIT_DEPS,
        changedGate: async () => ({
          exitCode: 0,
          stdout: JSON.stringify({ structuredContent: { messages: [] } }),
        }),
        ...deps,
      },
    );
    return JSON.stringify(result);
  } catch (error) {
    return `refused: ${(error as Error).message}`;
  }
}

function olderThanItsRule(): void {
  root = mkdtempSync(path.join(tmpdir(), "kibi-assumption-inprocess-"));
  git("init", "-q", "-b", "main");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  write("src/serve.ts", SERVE("inline"));
  commit("feat: serve documents inline");
  write("src/serve.ts", SERVE("attachment"));
  attachmentCommit = commit("fix: serve documents as attachments");
  write(".kb/manifest.json", "{}\n");
  write(
    `.kb/requirements/${ID}.md`,
    `---\nid: ${ID}\ntitle: Inline\ntype: req\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
  );
  write(
    ".kb/symbols.yaml",
    `symbols:\n  - id: SYM-serve-document\n    title: serveDocument\n    sourceFile: src/serve.ts\n    relationships:\n      - type: implements\n        target: ${ID}\n`,
  );
  commit("docs: record the inline rule");
}

beforeAll(olderThanItsRule);

afterAll(() => rmSync(root, { recursive: true, force: true }));

/** Several reviews in one call, as `review` sends one. */
async function reviewAll(
  ...reviews: Array<Partial<FirmEditReviewEntry>>
): Promise<string> {
  const result = await executeReviewFirmEdit(
    {
      reviews: reviews.map(
        (extra) =>
          ({
            requirementId: ID,
            sourceFile: "src/serve.ts",
            symbol: "serveDocument",
            note: "Keep attachments.",
            statementVersion: firmEditStatementVersion(STATEMENT),
            ...extra,
          }) as FirmEditReviewEntry,
      ),
    },
    { workspaceRoot: root } as OperationContext,
    {
      ...REVIEW_FIRM_EDIT_DEPS,
      changedGate: async () => ({
        exitCode: 0,
        stdout: JSON.stringify({ structuredContent: { messages: [] } }),
      }),
    },
  );
  return JSON.stringify(result);
}

const assumed = {
  verdict: "assumption",
  side: "keep_code",
  conflictQuestion: QUESTION,
} as const;

describe("what an assumption is recorded against", () => {
  let first: string;
  beforeAll(() => {
    first = root;
  });
  beforeEach(() => olderThanItsRule());
  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
    root = first;
  });

  /** A commit after the record, so the code no longer predates it. */
  const changeAfterRecord = () => {
    write("src/serve.ts", SERVE("attachment; document"));
    commit("fix: say the attachment is a document");
  };

  /** The structured answer of a review that was not refused. */
  const structured = (answer: string) => {
    expect(answer).not.toContain("refused:");
    return (
      JSON.parse(answer) as {
        content: Array<{ text: string }>;
        structuredContent: {
          receipts: Array<{ verdict: string }>;
          assumptions?: Array<Record<string, unknown>>;
        };
      }
    ).structuredContent;
  };

  const requirement = (id: string) =>
    write(
      `.kb/requirements/${id}.md`,
      `---\nid: ${id}\ntitle: ${id}\ntype: req\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
    );

  type Decoy = Partial<{
    requirementId: string;
    sourceFile: string;
    symbol: string;
    statementHash: string;
    behaviourCommit: string;
    behaviourSubject: string;
    confirmed: {
      quote: string;
      conflictQuestion?: string;
      recordedAt: string;
    };
  }>;

  /** An assumption record written as a file, as another session left it. */
  const writeAssumption = (extra: Decoy) => {
    const record = {
      version: 1 as const,
      kind: "code_contradiction" as const,
      requirementId: ID,
      statementHash: firmEditStatementHash(STATEMENT),
      question: QUESTION,
      recommendation: "Keep it.",
      rollback: [],
      recordedAt: "2026-01-01",
      sourceFile: "src/serve.ts",
      symbol: "serveDocument",
      side: "keep_code" as const,
      behaviourCommit: "abc0000",
      ...extra,
    };
    write(
      assumptionPath(
        record.requirementId,
        record.kind,
        record.sourceFile,
        record.symbol,
      ) as string,
      serializeAssumption(record),
    );
  };

  const writeContradiction = (sourceFile: string, symbol: string) =>
    write(
      codeContradictionPath(ID, sourceFile, symbol) as string,
      serializeCodeContradiction({
        version: 1,
        requirementId: ID,
        sourceFile,
        symbol,
        note: "Says otherwise.",
        statementHash: firmEditStatementHash(STATEMENT),
        codeHash: "0".repeat(64),
        startLine: 1,
        endLine: 3,
        recordedAt: "2026-01-01",
      }),
    );

  test("an assumption holds what the person needs to answer it", async () => {
    write("src/serve.ts", SERVE("attachment; document"));
    const { assumptions, receipts } = structured(
      await review({
        ...assumed,
        conflictQuestion: `  ${QUESTION}  `,
        note: "  Keep attachments.  ",
      }),
    );
    expect(receipts).toEqual([]);
    expect(assumptions).toHaveLength(1);
    expect(assumptions?.[0]).toMatchObject({
      question: QUESTION,
      recommendation: "Keep attachments.",
      rollback: [],
      behaviourCommit: attachmentCommit,
      behaviourSubject: "fix: serve documents as attachments",
      baseFileHash: assumptionFileHash(SERVE("attachment")),
      workFileHash: assumptionFileHash(SERVE("attachment; document")),
    });
    expect(assumptions?.[0]?.path).toContain(".kb/");
  }, 120_000);

  test("the rollback commits given are recorded when they are the work's", async () => {
    structured(await review(assumed));
    write("src/naming.ts", "export const PREFIX = 'download-';\n");
    const work = commit("feat(files): name downloads");
    const { assumptions } = structured(
      await review({ ...assumed, rollback: [work] }),
    );
    expect(assumptions?.[0]?.rollback).toEqual([work]);
  }, 120_000);

  test("HEAD as first recorded stays with the record", async () => {
    write("src/serve.ts", SERVE("attachment; document"));
    const head = git("rev-parse", "HEAD");
    const first = structured(await review(assumed));
    expect(first.assumptions?.[0]?.recordedHead).toBe(head);
    commit("feat: more of the work");
    const again = structured(await review(assumed));
    expect(again.assumptions?.[0]?.recordedHead).toBe(head);
  }, 120_000);

  test("the commit behind the code is never taken as the work to revert", async () => {
    expect(
      await review({ ...assumed, rollback: [attachmentCommit] }),
    ).toContain("the commit whose behaviour this record is about");
  }, 120_000);

  test("no copy is kept of a file HEAD already holds so", async () => {
    // Code no commit is found behind, in a file read the same from HEAD.
    const place = { sourceFile: "src/new.ts" };
    write("src/new.ts", SERVE("attachment"));
    write(
      ".kb/symbols.yaml",
      readFileSync(path.join(root, ".kb/symbols.yaml"), "utf8").replace(
        "sourceFile: src/serve.ts",
        "sourceFile: src/new.ts",
      ),
    );
    await review({ ...place, verdict: "contradicted", note: "Attachments." });
    const { assumptions } = structured(
      await review({ ...place, ...assumed }, false, {
        readHead: () => SERVE("attachment"),
      }),
    );
    expect(assumptions?.[0]).toMatchObject({
      baseFileHash: assumptionFileHash(SERVE("attachment")),
    });
    expect(assumptions?.[0]?.snapshotBlob).toBeUndefined();
  }, 120_000);

  test("a file HEAD cannot show leaves no base to compare with", async () => {
    const { structuredContent } = await executeReviewFirmEdit(
      {
        reviews: [
          {
            ...assumed,
            requirementId: ID,
            sourceFile: "src/serve.ts",
            symbol: "serveDocument",
            note: "Keep attachments.",
            statementVersion: firmEditStatementVersion(STATEMENT),
          },
        ],
        dryRun: true,
      },
      { workspaceRoot: root } as OperationContext,
      { ...REVIEW_FIRM_EDIT_DEPS, readHead: () => undefined },
    );
    const [made] = (structuredContent as { assumptions: object[] }).assumptions;
    expect(Object.keys(made as object)).not.toContain("baseFileHash");
  }, 120_000);

  test("a question left out is asked for by name", async () => {
    expect(await review({ side: "keep_code" })).toContain(
      "needs conflictQuestion",
    );
  }, 120_000);

  test("a commit recorded without its subject is carried as it is", async () => {
    changeAfterRecord();
    writeAssumption({ behaviourCommit: "abc1234" });
    const [made] = structured(await review(assumed)).assumptions ?? [];
    expect(made).toMatchObject({
      behaviourCommit: "abc1234",
      behaviourSubject: "",
    });
  }, 120_000);

  test("a commit recorded with its subject keeps both", async () => {
    changeAfterRecord();
    writeAssumption({
      behaviourCommit: "abc1234",
      behaviourSubject: "feat: before",
    });
    const [made] = structured(await review(assumed)).assumptions ?? [];
    expect(made).toMatchObject({
      behaviourCommit: "abc1234",
      behaviourSubject: "feat: before",
    });
  }, 120_000);

  test("only the reviewed symbol's own records count", async () => {
    changeAfterRecord();
    requirement("REQ-other");
    writeAssumption({
      requirementId: "REQ-other",
      behaviourCommit: "bad0001",
    });
    writeAssumption({
      sourceFile: "src/elsewhere.ts",
      behaviourCommit: "bad0002",
    });
    writeAssumption({ symbol: "another", behaviourCommit: "bad0003" });
    writeContradiction("src/elsewhere.ts", "serveDocument");
    writeContradiction("src/serve.ts", "another");
    expect(openAssumptions(root)).toHaveLength(3);
    expect(await review(assumed)).toContain("Nothing sets");
  }, 120_000);

  test("another symbol's contradiction is no reason", async () => {
    changeAfterRecord();
    writeContradiction("src/serve.ts", "another");
    expect(await review(assumed)).toContain("Nothing sets");
  }, 120_000);

  test("a contradiction names the commit before the rule, not a later one", async () => {
    changeAfterRecord();
    write(
      "src/serve.ts",
      `${SERVE("attachment; document")}export const documentCount = 1;\n`,
    );
    commit("feat: count documents");
    await review({ verdict: "contradicted", note: "Sends an attachment." });
    const [made] = structured(await review(assumed)).assumptions ?? [];
    expect(made?.behaviourCommit).toBe(attachmentCommit);
  }, 120_000);

  test("holds answers the contradiction and the assumption at once", async () => {
    await review(assumed);
    await review({ verdict: "contradicted", note: "Sends an attachment." });
    await review({
      verdict: "holds",
      conflictQuestion: `${attachmentCommit} made them attachments; keep that?`,
      requestQuote: "Yes, keep attachments; the rule still holds.",
    });
    expect(openAssumptions(root)).toEqual([]);
    expect(readAssumptions(root)[0]?.confirmed?.quote).toContain("Yes, keep");
  }, 120_000);

  test("only an answer to this rule and statement lets keeps through", async () => {
    write("src/serve.ts", SERVE("attachment; document"));
    const confirmed = {
      quote: "Yes.",
      conflictQuestion: `${attachmentCommit} made them attachments; keep that?`,
      recordedAt: "2026-01-02",
    };
    requirement("REQ-other");
    writeAssumption({ requirementId: "REQ-other", confirmed });
    writeAssumption({ statementHash: "f".repeat(64), confirmed });
    writeAssumption({
      symbol: "another",
      confirmed: { quote: "Yes.", recordedAt: "2026-01-02" },
    });
    expect(await review({ verdict: "keeps", note: "Header." })).toContain(
      'verdict "assumption"',
    );
    writeAssumption({ symbol: "third", confirmed });
    expect(await review({ verdict: "keeps", note: "Header." })).not.toContain(
      "refused:",
    );
  }, 120_000);

  test("keeps looks at the lines of the symbol alone", async () => {
    write(
      "src/serve.ts",
      `${SERVE("attachment")}export const documentCount = 1;\n`,
    );
    expect(await review({ verdict: "keeps", note: "A count." })).not.toContain(
      "refused:",
    );
  }, 120_000);

  test("one call with a change and an assumption says both", async () => {
    write("src/serve.ts", `${SERVE("attachment")}export const other = 1;\n`);
    write(
      ".kb/symbols.yaml",
      `symbols:\n  - id: SYM-serve-document\n    title: serveDocument\n    sourceFile: src/serve.ts\n    relationships:\n      - type: implements\n        target: ${ID}\n  - id: SYM-other\n    title: other\n    sourceFile: src/serve.ts\n    relationships:\n      - type: implements\n        target: ${ID}\n`,
    );
    const answer = await reviewAll(
      { symbol: "other", verdict: "changes" },
      assumed,
    );
    expect(answer).toContain("An assumption is yours");
    expect(answer).toContain("stage its file with the change");
    const { receipts, assumptions } = structured(answer);
    expect(receipts.map((receipt) => receipt.verdict)).toEqual(["changes"]);
    expect(assumptions?.map((made) => made.symbol)).toEqual(["serveDocument"]);
  }, 120_000);
});

describe("a declaration that is no longer there under its name", () => {
  let first: string;
  beforeAll(() => {
    first = root;
    root = mkdtempSync(path.join(tmpdir(), "kibi-assumption-removed-"));
    git("init", "-q", "-b", "main");
    git("config", "user.email", "t@example.com");
    git("config", "user.name", "t");
    const handle = (name: string, value: string) =>
      `export function ${name}(): string {\n  const document = "${value}";\n  return document;\n}\n`;
    write("src/serve.ts", handle("handle", "inline"));
    commit("feat: handle inline");
    write("src/serve.ts", handle("handle", "attachment"));
    commit("fix: handle attachments");
    write(".kb/manifest.json", "{}\n");
    write(
      `.kb/requirements/${ID}.md`,
      `---\nid: ${ID}\ntitle: Inline\ntype: req\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
    );
    write(
      ".kb/symbols.yaml",
      `symbols:\n  - id: SYM-handle\n    title: handle\n    sourceFile: src/serve.ts\n    relationships:\n      - type: implements\n        target: ${ID}\n`,
    );
    commit("docs: record the inline rule");
    write("src/serve.ts", handle("renamed", "attachment"));
  });
  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
    root = first;
  });

  test("keeps compares the lines that are left, not the whole as one", async () => {
    expect(
      await review({ symbol: "handle", verdict: "keeps", note: "Renamed." }),
    ).not.toContain("refused:");
  }, 120_000);
});

describe("a symbol moved onto lines older than the rule", () => {
  let first: string;
  const other = (value: string) =>
    `export function other(): string {\n  return "${value}";\n}\n`;
  beforeAll(() => {
    first = root;
    root = mkdtempSync(path.join(tmpdir(), "kibi-assumption-moved-"));
    git("init", "-q", "-b", "main");
    git("config", "user.email", "t@example.com");
    git("config", "user.name", "t");
    write("src/serve.ts", other("note"));
    commit("feat: add a note");
    write("src/serve.ts", other("document"));
    commit("fix: call it a document");
    // The symbol itself arrives with the record, so no commit of it is older.
    write("src/serve.ts", `${SERVE("attachment")}${other("document")}`);
    write(".kb/manifest.json", "{}\n");
    write(
      `.kb/requirements/${ID}.md`,
      `---\nid: ${ID}\ntitle: Inline\ntype: req\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
    );
    write(
      ".kb/symbols.yaml",
      `symbols:\n  - id: SYM-serve-document\n    title: serveDocument\n    sourceFile: src/serve.ts\n    relationships:\n      - type: implements\n        target: ${ID}\n`,
    );
    commit("feat: serve documents, recorded as inline");
    write(
      "src/serve.ts",
      `${other("document")}${SERVE("attachment; document")}`,
    );
  });
  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
    root = first;
  });

  test("is read at the lines HEAD has it", async () => {
    expect(await review({ verdict: "keeps", note: "Moved." })).not.toContain(
      "refused:",
    );
  }, 120_000);
});
