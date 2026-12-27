import { afterEach, describe, expect, test } from "bun:test";
import { codeContradictionPath } from "@getkibi/agent-core/code-contradictions";
import { firmEditStatementVersion } from "@getkibi/agent-core/firm-edit-review";
import {
  type ConsumerWorkspace,
  type Json,
  checkViolations,
  createConsumerWorkspace,
} from "./workspace.js";

let ws: ConsumerWorkspace | undefined;
afterEach(() => {
  ws?.cleanup();
  ws = undefined;
});

const STATEMENT =
  "The webhook secret must be 16 to 128 characters; a default value stays in place.";
const SOURCE = `export const webhookSecret = { default: undefined, min: 16, max: 128 };
`;
const VERSION = firmEditStatementVersion(STATEMENT);
const MARK = codeContradictionPath(
  "REQ-webhook-secret",
  "src/config.ts",
  "webhookSecret",
) as string;

function firmWorkspace(): ConsumerWorkspace {
  const workspace = createConsumerWorkspace("kibi-code-contradiction-");
  ws = workspace;
  workspace.write("src/config.ts", SOURCE);
  // The code is committed before the record, so its behaviour predates it.
  workspace.git("add", "-A");
  workspace.git("commit", "-q", "-m", "base");
  workspace.write(
    ".kb/requirements/REQ-webhook-secret.md",
    `---\nid: REQ-webhook-secret\ntitle: Webhook secret\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
  );
  workspace.write(
    ".kb/symbols.yaml",
    [
      "symbols:",
      "  - id: SYM-webhook-secret",
      "    title: webhookSecret",
      "    sourceFile: src/config.ts",
      "    relationships:",
      "      - type: implements",
      "        target: REQ-webhook-secret",
      "",
    ].join("\n"),
  );
  workspace.git("add", "-A");
  workspace.git("commit", "-q", "-m", "record the rule");
  return workspace;
}

function review(
  workspace: ConsumerWorkspace,
  entry: Readonly<Record<string, unknown>>,
): Json {
  return workspace.json(["review-firm-edit"], {
    reviews: [
      {
        requirementId: "REQ-webhook-secret",
        sourceFile: "src/config.ts",
        symbol: "webhookSecret",
        ...entry,
      },
    ],
  });
}

function errorMessage(result: Json): string {
  return String((result as { error?: { message?: string } }).error?.message);
}

function gateFindings(workspace: ConsumerWorkspace): Json[] {
  const run = workspace.kibi(["check", "--staged", "--format", "json"]);
  const result = JSON.parse(run.stdout) as {
    structuredContent: { qualityDiagnostics?: Json[] };
  };
  return (result.structuredContent.qualityDiagnostics ?? []).filter(
    (entry) => entry.id === "firm_requirement_contradicted",
  );
}

const CONTRADICTED = {
  verdict: "contradicted",
  note: "The config has default: undefined, so no default stays in place.",
  statementVersion: VERSION,
};

describe("code contradictions through the real CLI", () => {
  test("a recorded contradiction puts the requirement in doubt until the person decides", () => {
    const workspace = firmWorkspace();

    // The statement version is required, as for keeps.
    const unattested = review(workspace, {
      ...CONTRADICTED,
      statementVersion: undefined,
    });
    expect(unattested.status).toBe("error");
    expect(errorMessage(unattested)).toContain(
      `- REQ-webhook-secret [statement version ${VERSION}]`,
    );

    const recorded = review(workspace, CONTRADICTED);
    expect(recorded.status, JSON.stringify(recorded)).toBe("success");
    const record = JSON.parse(workspace.read(MARK));
    expect(record).toMatchObject({
      requirementId: "REQ-webhook-secret",
      symbol: "webhookSecret",
      note: CONTRADICTED.note,
    });
    expect(record.confirmed).toBeUndefined();
    const data = recorded.data as Json;
    expect(data.receipts).toEqual([]);
    expect((data.contradictions as Json[])[0]?.path).toBe(MARK);

    // A lookup by id says the requirement is in doubt.
    const looked = workspace.json(["query"], {
      type: "req",
      id: "REQ-webhook-secret",
    });
    const [entity] = (looked.data as { entities: Json[] }).entities;
    expect(String(entity?.doubt)).toContain(
      "in doubt: the code was recorded as contradicting it",
    );

    // The commit gate blocks once the contradiction is in the change.
    workspace.git("add", MARK);
    const [finding, ...more] = gateFindings(workspace);
    expect(more).toEqual([]);
    expect(finding).toMatchObject({
      blocking: true,
      entityId: "REQ-webhook-secret",
      files: ["src/config.ts"],
    });
    expect(String(finding?.message)).toContain("in doubt");
    expect(String(finding?.message)).toContain(CONTRADICTED.note);

    // The whole-KB check reports the same.
    const [violation] = checkViolations(
      workspace,
      "firm-requirement-contradicted",
    );
    expect(violation).toMatchObject({
      rule: "firm-requirement-contradicted",
      entityId: "REQ-webhook-secret",
    });

    // A keeps receipt would make the code answer to the doubted record.
    const kept = review(workspace, {
      verdict: "keeps",
      note: "Restored the default.",
      statementVersion: VERSION,
    });
    expect(kept.status).toBe("error");
    expect(errorMessage(kept)).toContain("REQ-webhook-secret is in doubt");

    // The file was committed before the requirement, so its behaviour
    // predates the record: holds needs the question that named the commit and the
    // person's reply to it, and the request that prompted the edit is not it.
    const sha = workspace.git("rev-parse", "--short", "HEAD~1").trim();
    const unquoted = review(workspace, {
      verdict: "holds",
      note: "The person says the default stays.",
    });
    expect(unquoted.status).toBe("error");
    expect(errorMessage(unquoted)).toContain("conflictQuestion is missing");
    expect(errorMessage(unquoted)).toContain(`naming ${sha} and what it does`);
    const conflictQuestion = `${sha} removed the default for security; should the requirement still win?`;
    const echoed = review(workspace, {
      verdict: "holds",
      note: "The person says the default stays.",
      conflictQuestion,
      requestQuote: "should the requirement still win?",
    });
    expect(echoed.status).toBe("error");
    expect(errorMessage(echoed)).toContain("not the person's reply");
    const empty = review(workspace, {
      verdict: "holds",
      note: "The person says the default stays.",
      conflictQuestion,
    });
    expect(errorMessage(empty)).toContain("requestQuote is empty");

    const held = review(workspace, {
      verdict: "holds",
      note: "The person says the default stays.",
      conflictQuestion,
      requestQuote: "Yes, keep the default; restore it.",
    });
    expect(held.status, JSON.stringify(held)).toBe("success");
    expect(JSON.parse(workspace.read(MARK)).confirmed).toMatchObject({
      quote: "Yes, keep the default; restore it.",
      conflictQuestion,
    });
    workspace.git("add", MARK);
    expect(gateFindings(workspace)).toEqual([]);
    expect(checkViolations(workspace, "firm-requirement-contradicted")).toEqual(
      [],
    );

    // A second holds finds nothing open to confirm.
    const again = review(workspace, {
      verdict: "holds",
      note: "Again.",
      conflictQuestion,
      requestQuote: "Keep it.",
    });
    expect(errorMessage(again)).toContain("No open contradiction");
  }, 180_000);

  test("restating the requirement closes its contradiction", () => {
    const workspace = firmWorkspace();
    expect(review(workspace, CONTRADICTED).status).toBe("success");
    const restated =
      "The webhook secret must be 16 to 128 characters and has no default.";
    workspace.write(
      ".kb/requirements/REQ-webhook-secret.md",
      `---\nid: REQ-webhook-secret\ntitle: Webhook secret\nstatus: open\nsemantic_text: ${restated}\norigin:\n  kind: human\n  ref: "The default was removed on purpose; record that."\n---\n\n${restated}\n`,
    );
    workspace.git("add", "-A");
    expect(gateFindings(workspace)).toEqual([]);
  }, 120_000);

  test("one call cannot record a contradiction and keep the same requirement", () => {
    const workspace = firmWorkspace();
    const result = workspace.json(["review-firm-edit"], {
      reviews: [
        {
          requirementId: "REQ-webhook-secret",
          sourceFile: "src/config.ts",
          symbol: "webhookSecret",
          ...CONTRADICTED,
        },
        {
          requirementId: "REQ-webhook-secret",
          sourceFile: "src/config.ts",
          symbol: "webhookSecret",
          verdict: "keeps",
          note: "Kept.",
          statementVersion: VERSION,
        },
      ],
    });
    expect(result.status).toBe("error");
    expect(errorMessage(result)).toContain('both "contradicted" and "keeps"');
  }, 120_000);
});
