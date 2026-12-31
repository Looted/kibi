/**
 * The verdicts a firm-edit review accepts, named before it is written and
 * carried by each refusal, in one process. The consumer suite
 * firm-edit-verdicts.test.ts drives the same through the installed commands.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { firmEditStatementVersion } from "@getkibi/agent-core/firm-edit-review";
import {
  type FirmEditGateOptions,
  createFirmEditGateDiagnostics,
  firmEditReviewPlan,
  firmEditReviewVerdicts,
} from "../../src/public/impact/firm-edit-gate.js";
import { firmEditDiagnosticsWithVerdicts } from "../../src/public/impact/firm-edit-verdicts.js";
import { readWorkspaceRequirement } from "../../src/public/impact/requirement-statements.js";
import {
  REVIEW_FIRM_EDIT_DEPS,
  type ReviewFirmEditDeps,
  type ReviewFirmEditInput,
  executeReviewFirmEdit,
  firmVerdictGuidance,
} from "../../src/public/operations/firm-edit-review.js";
import type { OperationContext } from "../../src/public/operations/types.js";

const OLD = "REQ-inline";
const NEW = "REQ-name";
const FILE = "src/serve.ts";
const OLD_STATEMENT =
  "A document file must be served inline to the browser; an image file must be served inline too.";
const NEW_STATEMENT = "A display name must be trimmed before it is shown.";
const SERVE = (disposition: string) =>
  `export function serveDocument(name: string): string {\n  return \`${disposition}; filename=\${name}\`;\n}\n\nexport function serveImage(name: string): string {\n  return \`${disposition}; image=\${name}\`;\n}\n`;
const SHOW =
  "export function showName(name: string): string {\n  return name.trim();\n}\n";

let root: string;
let behaviour: string;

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

const requirement = (id: string, statement: string) =>
  `---\nid: ${id}\ntitle: ${id}\ntype: req\nstatus: open\nfirmness: firm\nsemantic_text: "${statement}"\n---\n\n${statement}\n`;

const record = (title: string, file: string, id: string) =>
  `  - id: SYM-${title}\n    title: ${title}\n    sourceFile: ${file}\n    relationships:\n      - type: implements\n        target: ${id}\n`;

const deps: ReviewFirmEditDeps = {
  ...REVIEW_FIRM_EDIT_DEPS,
  changedGate: async () => {
    throw new Error("no gate here");
  },
};

async function run(input: unknown): Promise<string> {
  const result = await executeReviewFirmEdit(
    input as ReviewFirmEditInput,
    { workspaceRoot: root } as OperationContext,
    deps,
  );
  return (result.content[0] as { text: string }).text;
}

type Refusal = {
  message: string;
  retry?: { input: { reviews: Record<string, string>[] }; reason: string };
};

async function refusal(input: unknown): Promise<Refusal> {
  try {
    await run(input);
  } catch (error) {
    return error as Refusal;
  }
  throw new Error("expected a refusal");
}

const entry = (
  requirementId: string,
  symbol: string,
  verdict: string,
  rest: Record<string, unknown> = {},
  sourceFile = FILE,
) => ({ requirementId, sourceFile, symbol, verdict, note: "n", ...rest });

const preview = (...reviews: unknown[]) => ({ dryRun: true, reviews });

beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), "kibi-verdicts-"));
  git("init", "-q", "-b", "main");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  write(FILE, SERVE("inline"));
  commit("feat: serve files inline");
  write(FILE, SERVE("attachment"));
  behaviour = commit("fix: serve files as attachments");
  write(".kb/manifest.json", "{}\n");
  write(`.kb/requirements/${OLD}.md`, requirement(OLD, OLD_STATEMENT));
  write(
    ".kb/symbols.yaml",
    `symbols:\n${record("serveDocument", FILE, OLD)}${record("serveImage", FILE, OLD)}`,
  );
  commit("docs: record the inline rule");
  write(`.kb/requirements/${NEW}.md`, requirement(NEW, NEW_STATEMENT));
  write("src/name.ts", SHOW);
  write(
    ".kb/symbols.yaml",
    `symbols:\n${record("serveDocument", FILE, OLD)}${record("serveImage", FILE, OLD)}${record("showName", "src/name.ts", NEW)}`,
  );
  commit("feat: trim display names");
  write(FILE, SERVE("inline"));
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

const guidance = (requirementId: string, symbol: string, file = FILE) =>
  firmVerdictGuidance(
    root,
    { requirementId, sourceFile: file, symbol },
    false,
    deps,
  );

const gateOptions = (): FirmEditGateOptions => ({
  symbolsByFile: new Map(),
  removedSymbols: [
    { sourceFile: FILE, symbol: "serveDocument", requirementIds: [OLD] },
    { sourceFile: FILE, symbol: "serveImage", requirementIds: [OLD] },
    { sourceFile: "src/name.ts", symbol: "showName", requirementIds: [NEW] },
  ],
  readContent: () => undefined,
  readRequirement: (id) => readWorkspaceRequirement(root, id),
  requirementChanged: () => false,
  readReceipt: () => undefined,
});

describe("the verdicts accepted before anything is recorded", () => {
  test("follow the code's history", async () => {
    const old = await guidance(OLD, "serveDocument");
    expect(old?.allowedVerdicts).toEqual([
      "assumption",
      "contradicted",
      "changes",
    ]);
    expect(old?.why).toContain(behaviour);
    const fresh = await guidance(NEW, "showName", "src/name.ts");
    expect(fresh?.allowedVerdicts).toEqual([
      "keeps",
      "changes",
      "contradicted",
    ]);
    expect(await guidance("REQ-absent", "showName")).toBeUndefined();
  });

  test("keep the assumption where the edit raises no question", async () => {
    write(FILE, SERVE("attachment"));
    const unchanged = await guidance(OLD, "serveDocument");
    write(FILE, SERVE("inline"));
    expect(unchanged?.allowedVerdicts).toEqual([
      "keeps",
      "changes",
      "contradicted",
      "assumption",
    ]);
    expect(unchanged?.why).toContain("keeps is accepted");
  });

  test("are named on the gate's finding, its input, its plan and its rows", async () => {
    const found = await firmEditDiagnosticsWithVerdicts(
      root,
      gateOptions(),
      deps,
    );
    const rows = firmEditReviewVerdicts(found) as Record<string, unknown>[];
    expect(rows.map((row) => row.symbol).sort()).toEqual([
      "serveDocument",
      "serveImage",
      "showName",
    ]);
    const plan = firmEditReviewPlan(found);
    expect(plan?.reviews.map((review) => review.verdict)).toEqual([
      "assumption",
      "assumption",
      "keeps",
    ]);
    const text = found.map((each) => each.suggestion).join("\n");
    expect(text).toContain("Kibi will not take keeps");
    expect(text).toContain("Verdicts Kibi accepts now for showName");
    expect(firmEditReviewVerdicts([{ id: "other" }])).toBeUndefined();
    expect(
      firmEditReviewVerdicts([{ id: "firm_edit_unreviewed", evidence: {} }]),
    ).toBeUndefined();
  });

  test("are left out where the code cannot be judged", async () => {
    const broken = {
      ...deps,
      readHead: () => {
        throw new Error("unreadable");
      },
    };
    const found = await firmEditDiagnosticsWithVerdicts(
      root,
      gateOptions(),
      broken,
    );
    expect(found).toEqual(createFirmEditGateDiagnostics(gateOptions()));
    expect(firmEditReviewVerdicts(found)).toBeUndefined();
  });

  test("leave the verdict blank where neither keeps nor assumption is taken", () => {
    const found = createFirmEditGateDiagnostics({
      ...gateOptions(),
      verdictFor: (_id, _file, symbol) =>
        symbol === "showName"
          ? { allowedVerdicts: ["contradicted", "changes"], why: "w" }
          : undefined,
    });
    const plan = firmEditReviewPlan(found);
    expect(
      plan?.reviews.find((review) => review.symbol === "showName")?.verdict,
    ).toBe("");
  });
});

describe("a refusal carries the review to send", () => {
  test("for a changes review on the wrong side", async () => {
    const refused = await refusal(
      preview(
        entry(OLD, "serveDocument", "changes", {
          side: "keep_code",
          conflictQuestion: "Which?",
        }),
      ),
    );
    expect(refused.retry?.input.reviews[0]?.side).toBe("make_change");
  });

  test("for an assumption without its side", async () => {
    const refused = await refusal(
      preview(entry(OLD, "serveDocument", "assumption")),
    );
    const review = refused.retry?.input.reviews[0];
    expect(review?.side).toStartWith("<keep_code");
    expect(review?.conflictQuestion).toStartWith("<");
  });

  test("for a holds with nothing to confirm, without the keeps beside it", async () => {
    const version = firmEditStatementVersion(OLD_STATEMENT);
    write(FILE, SERVE("attachment"));
    const refused = await refusal(
      preview(
        entry(OLD, "serveDocument", "holds"),
        entry(OLD, "serveImage", "keeps", { statementVersion: version }),
      ),
    );
    write(FILE, SERVE("inline"));
    expect(refused.message).toContain('"verdict":"holds"');
    expect(refused.message).toContain("conflictQuestion");
    expect(refused.retry?.input.reviews).toHaveLength(1);
    expect(refused.retry?.input.reviews[0]).toMatchObject({
      verdict: "contradicted",
      statementVersion: version,
    });
  });

  test("for a keeps and a holds while the code is recorded as contradicting", async () => {
    await run({
      reviews: [
        entry(OLD, "serveDocument", "contradicted", {
          statementVersion: firmEditStatementVersion(OLD_STATEMENT),
        }),
      ],
    });
    const open = await guidance(OLD, "serveDocument");
    expect(open?.allowedVerdicts).toEqual([
      "assumption",
      "contradicted",
      "changes",
      "holds",
    ]);
    expect(open?.why).toContain("requestQuote");

    const kept = await refusal(preview(entry(OLD, "serveDocument", "keeps")));
    expect(kept.retry?.input.reviews[0]?.verdict).toBe("assumption");

    const asked = await refusal(
      preview(
        entry(OLD, "serveDocument", "holds", { requestQuote: "Yes, inline." }),
      ),
    );
    expect(asked.retry?.input.reviews[0]?.conflictQuestion).toStartWith("<");
    expect(asked.retry?.input.reviews[0]?.requestQuote).toBe("Yes, inline.");

    const question = `Should ${behaviour} stand?`;
    for (const requestQuote of [undefined, "Should"]) {
      const unquoted = await refusal(
        preview(
          entry(OLD, "serveDocument", "holds", {
            conflictQuestion: question,
            requestQuote,
          }),
        ),
      );
      expect(unquoted.retry?.input.reviews[0]?.conflictQuestion).toBe(question);
      expect(unquoted.retry?.input.reviews[0]?.requestQuote).toStartWith("<");
    }
  });

  test("quoting each clause a note attests to, and offering holds on an assumption", async () => {
    rmSync(path.join(root, ".kb/code-contradictions"), {
      recursive: true,
      force: true,
    });
    write(FILE, SERVE("attachment"));
    const refused = await refusal(preview(entry(OLD, "serveImage", "keeps")));
    write(FILE, SERVE("inline"));
    expect(refused.message).toContain('(2) "an image file must be served');
    await run({
      reviews: [
        entry(OLD, "serveImage", "assumption", {
          side: "keep_code",
          conflictQuestion: `Should ${behaviour} stand?`,
        }),
      ],
    });
    expect((await guidance(OLD, "serveImage"))?.allowedVerdicts).toContain(
      "holds",
    );
    rmSync(path.join(root, ".kb/assumptions"), { recursive: true });
  });

  test("leaves a review alone where no verdict would be recorded", async () => {
    // Nothing sets the rule against NEW's code, which a record elsewhere
    // puts in doubt, so neither keeps nor an assumption would be taken.
    write(
      `.kb/code-contradictions/${NEW}/other.json`,
      `${JSON.stringify({
        version: 1,
        requirementId: NEW,
        sourceFile: "src/other.ts",
        symbol: "other",
        note: "says otherwise",
        statementHash: (
          await import("@getkibi/agent-core/firm-edit-review")
        ).firmEditStatementHash(NEW_STATEMENT),
        codeHash: "sha256:0",
        startLine: 1,
        endLine: 1,
        recordedAt: "2026-01-01T00:00:00.000Z",
      })}\n`,
    );
    const open = await guidance(NEW, "showName", "src/name.ts");
    expect(open?.allowedVerdicts).toEqual(["contradicted", "changes"]);
    const kept = await refusal(
      preview(entry(NEW, "showName", "keeps", {}, "src/name.ts")),
    );
    expect(kept.retry).toBeUndefined();
    const assumed = await refusal(
      preview(
        entry(
          NEW,
          "showName",
          "assumption",
          { side: "keep_code", conflictQuestion: "Which?" },
          "src/name.ts",
        ),
      ),
    );
    expect(assumed.retry).toBeUndefined();
    rmSync(path.join(root, ".kb/code-contradictions", NEW), {
      recursive: true,
    });
  });
});
