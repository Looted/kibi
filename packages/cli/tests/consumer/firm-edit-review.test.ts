import { afterEach, describe, expect, test } from "bun:test";
import {
  firmEditReceiptPath,
  firmEditStatementVersion,
} from "@getkibi/agent-core/firm-edit-review";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

let ws: ConsumerWorkspace | undefined;
afterEach(() => {
  ws?.cleanup();
  ws = undefined;
});

const STATEMENT = "API keys must expire ninety days after they are created.";
const SOURCE = `export function expireKey(createdAt: number, now: number): boolean {
  if (createdAt < 0) return true;
  return now - createdAt > 90 * 86_400_000;
}
`;

function firmWorkspace(): ConsumerWorkspace {
  const workspace = createConsumerWorkspace("kibi-firm-edit-review-");
  ws = workspace;
  workspace.write("src/keys.ts", SOURCE);
  workspace.write(
    ".kb/requirements/REQ-key-expiry.md",
    `---\nid: REQ-key-expiry\ntitle: API keys expire\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
  );
  workspace.write(
    ".kb/symbols.yaml",
    [
      "symbols:",
      "  - id: SYM-expire-key",
      "    title: expireKey",
      "    sourceFile: src/keys.ts",
      "    relationships:",
      "      - type: implements",
      "        target: REQ-key-expiry",
      "",
    ].join("\n"),
  );
  workspace.git("add", "-A");
  workspace.git("commit", "-q", "-m", "base");
  return workspace;
}

function firmFindings(workspace: ConsumerWorkspace): Json[] {
  const run = workspace.kibi(["check", "--staged", "--format", "json"]);
  const result = JSON.parse(run.stdout) as {
    structuredContent: { qualityDiagnostics?: Json[] };
  };
  return (result.structuredContent.qualityDiagnostics ?? []).filter((entry) =>
    String(entry.id).startsWith("firm_edit_"),
  );
}

/** The top-level firmEditReviewPlan of the staged gate's JSON, when it has one. */
function firmPlan(workspace: ConsumerWorkspace): Json | undefined {
  const run = workspace.kibi(["check", "--staged", "--format", "json"]);
  return (
    JSON.parse(run.stdout) as {
      structuredContent: { firmEditReviewPlan?: Json };
    }
  ).structuredContent.firmEditReviewPlan;
}

function review(
  workspace: ConsumerWorkspace,
  verdict: "keeps" | "changes",
  staged = false,
  statementVersion: string | null = firmEditStatementVersion(STATEMENT),
) {
  return workspace.json(["review-firm-edit"], {
    ...(staged ? { staged: true } : {}),
    reviews: [
      {
        requirementId: "REQ-key-expiry",
        sourceFile: "src/keys.ts",
        symbol: "expireKey",
        verdict,
        note: "The constant is written another way; still ninety days.",
        ...(statementVersion === null ? {} : { statementVersion }),
      },
    ],
  });
}

describe("firm-edit receipts through the real CLI", () => {
  test("a staged edit of firm code is blocked until a current keeps receipt exists", () => {
    const workspace = firmWorkspace();
    workspace.write(
      "src/keys.ts",
      SOURCE.replace("90 * 86_400_000", "90 * 24 * 3_600_000"),
    );
    workspace.git("add", "src/keys.ts");
    const [unreviewed, ...more] = firmFindings(workspace);
    expect(more).toEqual([]);
    expect(unreviewed).toMatchObject({
      id: "firm_edit_unreviewed",
      blocking: true,
      entityId: "REQ-key-expiry",
    });
    expect(String(unreviewed?.message)).toContain("expireKey in src/keys.ts");
    const version = firmEditStatementVersion(STATEMENT);
    expect(String(unreviewed?.message)).toContain(
      `Statement [version ${version}]: "${STATEMENT}"`,
    );
    expect(String(unreviewed?.suggestion)).toContain(
      `the statement version ${version}`,
    );

    // A keeps review without the statement's version, or with an old one,
    // is refused with the full statement to read; nothing is recorded.
    for (const given of [null, "0000abcd"]) {
      const refused = review(workspace, "keeps", false, given);
      expect(refused.status).toBe("error");
      const message = String(
        (refused as { error?: { message?: string } }).error?.message,
      );
      expect(message).toContain(
        `- REQ-key-expiry [statement version ${version}]`,
      );
      expect(message).toContain(STATEMENT);
      expect(message).toContain('record verdict "changes" instead');
    }
    expect(firmFindings(workspace)).toHaveLength(1);

    // The result carries one ready review input for the unreviewed edit,
    // with the note and the statement version left for the agent to fill.
    expect(firmPlan(workspace)).toEqual({
      reviews: [
        {
          requirementId: "REQ-key-expiry",
          sourceFile: "src/keys.ts",
          symbol: "expireKey",
          verdict: "keeps",
          note: "",
          statementVersion: "",
        },
      ],
    });

    const recorded = review(workspace, "keeps");
    expect(recorded.status, JSON.stringify(recorded)).toBe("success");
    const receiptPath = firmEditReceiptPath(
      "REQ-key-expiry",
      "src/keys.ts",
      "expireKey",
    ) as string;
    expect(JSON.parse(workspace.read(receiptPath)).verdict).toBe("keeps");
    // The receipt counts once it is staged with the change.
    expect(firmFindings(workspace)).toHaveLength(1);
    workspace.git("add", receiptPath);
    expect(firmFindings(workspace)).toEqual([]);

    // Editing the code again makes the receipt stale.
    workspace.write("src/keys.ts", SOURCE.replace("90", "91"));
    workspace.git("add", "src/keys.ts");
    expect(String(firmFindings(workspace)[0]?.message)).toContain(
      "the code changed after the review",
    );

    // A changes verdict keeps the change blocked and says why.
    review(workspace, "changes");
    workspace.git("add", receiptPath);
    expect(firmFindings(workspace)[0]?.id).toBe("firm_edit_breaks_rule");
    // A recorded "changes" verdict is never offered for a "keeps" overwrite.
    expect(firmPlan(workspace)).toBeUndefined();

    const signoff = workspace.text(["signoff", "--staged"]);
    expect(signoff).toContain(
      "expireKey in src/keys.ts: the agent judged that the change changes the rule",
    );
    expect(signoff).toContain("judged by the agent, not approved by you");
  }, 120_000);

  test("removed lines, a removed symbol and an edit beside a note are all gated", () => {
    const workspace = firmWorkspace();
    // A change that only removes lines inside the symbol.
    workspace.write(
      "src/keys.ts",
      SOURCE.replace("  if (createdAt < 0) return true;\n", ""),
    );
    workspace.git("add", "src/keys.ts");
    expect(firmFindings(workspace).map((entry) => entry.id)).toEqual([
      "firm_edit_unreviewed",
    ]);
    // A note on the requirement does not restate it.
    workspace.write(
      ".kb/requirements/REQ-key-expiry.md",
      `${workspace.read(".kb/requirements/REQ-key-expiry.md")}\n## Notes\n\nSee the key service for more about this rule.\n`,
    );
    workspace.git("add", ".kb/requirements/REQ-key-expiry.md");
    expect(firmFindings(workspace)).toHaveLength(1);
    workspace.git("reset", "-q", "--hard");
    // Removing the symbol and its record needs a review of the removal.
    workspace.write("src/keys.ts", "export const unrelated = 1;\n");
    workspace.write(".kb/symbols.yaml", "symbols: []\n");
    workspace.git("add", "-A");
    expect(String(firmFindings(workspace)[0]?.message)).toContain(
      "expireKey in src/keys.ts (removed, no review recorded)",
    );
    expect(review(workspace, "keeps").status).toBe("success");
    workspace.git("add", "-A");
    expect(firmFindings(workspace)).toEqual([]);
  }, 120_000);

  test("deleting, emptying, un-exporting or moving firm code with its record kept is gated", () => {
    const workspace = firmWorkspace();
    const removed = "expireKey in src/keys.ts (removed, no review recorded)";
    const cases: Array<[string, () => void]> = [
      ["delete", () => workspace.git("rm", "-q", "src/keys.ts")],
      ["empty", () => workspace.write("src/keys.ts", "")],
      [
        "un-export",
        () =>
          workspace.write(
            "src/keys.ts",
            SOURCE.replace("export function", "function").replace("90", "9000"),
          ),
      ],
      ["move", () => workspace.git("mv", "src/keys.ts", "src/keys2.ts")],
    ];
    for (const [name, change] of cases) {
      change();
      workspace.git("add", "-A");
      const findings = firmFindings(workspace);
      expect(
        findings.map((entry) => entry.id),
        name,
      ).toEqual(["firm_edit_unreviewed"]);
      expect(String(findings[0]?.message), name).toContain(removed);
      workspace.git("reset", "-q", "--hard");
    }
    // A keeps review of the un-export clears it too: the gate and the review
    // both take the hidden code as removed.
    workspace.write(
      "src/keys.ts",
      SOURCE.replace("export function", "function"),
    );
    const hidden = review(workspace, "keeps");
    expect(hidden.status, JSON.stringify(hidden)).toBe("success");
    workspace.git("add", "-A");
    expect(firmFindings(workspace)).toEqual([]);
    workspace.git("reset", "-q", "--hard");
    // A keeps review of the removal clears it, like a removed record.
    workspace.git("rm", "-q", "src/keys.ts");
    const kept = review(workspace, "keeps");
    expect(kept.status, JSON.stringify(kept)).toBe("success");
    workspace.git("add", "-A");
    expect(firmFindings(workspace)).toEqual([]);
  }, 180_000);

  for (const exported of [true, false]) {
    test(`moving ${exported ? "an exported" : "a non-exported"} declaration unchanged to a new file is reviewed with the receipts the gate lists`, () => {
      const workspace = createConsumerWorkspace("kibi-firm-edit-move-");
      ws = workspace;
      const dayStatement = "Dates are shown as year-month-day.";
      const formatDay =
        "function formatDay(d: Date): string {\n  return d.toISOString().slice(0, 10);\n}\n";
      const exportPrefix = exported ? "export " : "";
      workspace.write(
        "src/components/card.ts",
        `${exportPrefix}${formatDay}\nexport function metaLine(d: Date): string {\n  return \`on \${formatDay(d)}\`;\n}\n`,
      );
      workspace.write(
        ".kb/requirements/REQ-day-format.md",
        `---\nid: REQ-day-format\ntitle: Day format\nstatus: open\nsemantic_text: ${dayStatement}\n---\n\n${dayStatement}\n`,
      );
      const records = (formatDayFile: string) =>
        [
          "symbols:",
          "  - id: SYM-format-day",
          "    title: formatDay",
          `    sourceFile: ${formatDayFile}`,
          "    relationships:",
          "      - type: implements",
          "        target: REQ-day-format",
          "  - id: SYM-meta-line",
          "    title: metaLine",
          "    sourceFile: src/components/card.ts",
          "    relationships:",
          "      - type: implements",
          "        target: REQ-day-format",
          "",
        ].join("\n");
      workspace.write(".kb/symbols.yaml", records("src/components/card.ts"));
      workspace.git("add", "-A");
      workspace.git("commit", "-q", "-m", "base");

      workspace.write("src/utils/format-day.ts", `export ${formatDay}`);
      workspace.write(
        "src/components/card.ts",
        `import { formatDay } from "../utils/format-day";\n\nexport function metaLine(d: Date): string {\n  return \`on \${formatDay(d)}\`;\n}\n`,
      );
      workspace.write(".kb/symbols.yaml", records("src/utils/format-day.ts"));
      workspace.git("add", "-A");

      const [finding, ...more] = firmFindings(workspace);
      expect(more).toEqual([]);
      expect(finding?.id).toBe("firm_edit_unreviewed");
      const input = (finding?.evidence as { reviewInput: { reviews: Json[] } })
        .reviewInput;
      // One receipt, at the file the gate judges the moved declaration in.
      expect(input.reviews).toMatchObject([
        {
          requirementId: "REQ-day-format",
          symbol: "formatDay",
          sourceFile: exported
            ? "src/components/card.ts"
            : "src/utils/format-day.ts",
        },
      ]);
      const version = firmEditStatementVersion(dayStatement);
      const accepted = workspace.json(["review-firm-edit"], {
        reviews: input.reviews.map((entry) => ({
          ...entry,
          note: "Moved unchanged; the rule still holds.",
          statementVersion: version,
        })),
      });
      expect(accepted.status, JSON.stringify(accepted)).toBe("success");
      expect(firmFindings(workspace)).toHaveLength(1);
      workspace.git("add", ".kb/firm-edit-reviews");
      expect(firmFindings(workspace)).toEqual([]);
    }, 180_000);
  }

  const LEFT_BEHIND: Array<[string, string]> = [
    [
      "a wrapper",
      "export function formatDay(d: Date): string {\n  return impl(d);\n}\n",
    ],
    ["a const alias", "export const formatDay = impl;\n"],
  ];
  for (const [kind, leftBehind] of LEFT_BEHIND) {
    test(`moving a declaration and leaving ${kind} of the same name behind is reviewed with the receipt the gate lists`, () => {
      const workspace = createConsumerWorkspace("kibi-firm-edit-left-");
      ws = workspace;
      const dayStatement = "Dates are shown as year-month-day.";
      const formatDay =
        "export function formatDay(d: Date): string {\n  const iso = d.toISOString();\n  return iso.slice(0, 10);\n}\n";
      const metaLine =
        "export function metaLine(d: Date): string {\n  return `on ${formatDay(d)}`;\n}\n";
      workspace.write(
        "src/components/card.ts",
        `${formatDay}\nexport function unrelated(): number {\n  return 1;\n}\n\n${metaLine}`,
      );
      workspace.write(
        ".kb/requirements/REQ-day-format.md",
        `---\nid: REQ-day-format\ntitle: Day format\nstatus: open\nsemantic_text: ${dayStatement}\n---\n\n${dayStatement}\n`,
      );
      const records = (formatDayFile: string) =>
        [
          "symbols:",
          "  - id: SYM-format-day",
          "    title: formatDay",
          `    sourceFile: ${formatDayFile}`,
          "    relationships:",
          "      - type: implements",
          "        target: REQ-day-format",
          "  - id: SYM-meta-line",
          "    title: metaLine",
          "    sourceFile: src/components/card.ts",
          "    relationships:",
          "      - type: implements",
          "        target: REQ-day-format",
          "",
        ].join("\n");
      workspace.write(".kb/symbols.yaml", records("src/components/card.ts"));
      workspace.git("add", "-A");
      workspace.git("commit", "-q", "-m", "base");

      workspace.write(
        "src/utils/format-day.ts",
        `// Day formatting helpers.\nexport const DAY_LENGTH = 10;\n\n${formatDay}`,
      );
      workspace.write(
        "src/components/card.ts",
        `import { formatDay as impl } from "../utils/format-day";\n${leftBehind}\nexport function unrelated(): number {\n  return 1;\n}\n\n${metaLine}`,
      );
      workspace.write(".kb/symbols.yaml", records("src/utils/format-day.ts"));
      workspace.git("add", "-A");

      const [finding, ...more] = firmFindings(workspace);
      expect(more).toEqual([]);
      expect(finding?.id).toBe("firm_edit_unreviewed");
      const input = (finding?.evidence as { reviewInput: { reviews: Json[] } })
        .reviewInput;
      // The removal at the old file, and the declaration at its new file.
      expect(
        input.reviews.map((entry) => `${entry.sourceFile}:${entry.symbol}`),
      ).toEqual([
        "src/components/card.ts:formatDay",
        "src/utils/format-day.ts:formatDay",
      ]);
      const version = firmEditStatementVersion(dayStatement);
      const filled = (entries: readonly Json[]) => ({
        reviews: entries.map((entry) => ({
          ...entry,
          note: "Moved unchanged; the rule still holds.",
          statementVersion: version,
        })),
      });
      // A declaration that never implemented the rule is still refused.
      const refused = workspace.json(["review-firm-edit"], {
        reviews: [
          {
            ...(input.reviews[0] as Json),
            symbol: "unrelated",
            note: "Not part of the rule.",
            statementVersion: version,
          },
        ],
      });
      expect(refused.status).toBe("error");
      expect(JSON.stringify(refused.error)).toContain(
        "unrelated in src/components/card.ts does not implement REQ-day-format",
      );

      const accepted = workspace.json(
        ["review-firm-edit"],
        filled(input.reviews),
      );
      expect(accepted.status, JSON.stringify(accepted)).toBe("success");
      workspace.git("add", ".kb/firm-edit-reviews");
      expect(firmFindings(workspace)).toEqual([]);
    }, 180_000);
  }

  test("moving a module-private helper recorded with a granularity reason is reviewed with both receipts the gate lists", () => {
    const workspace = createConsumerWorkspace("kibi-firm-edit-private-");
    ws = workspace;
    const dayStatement = "Dates are shown as year-month-day.";
    const formatDay =
      "function formatDay(d: Date): string {\n  return d.toISOString().slice(0, 10);\n}\n";
    const metaLine =
      "export function metaLine(d: Date): string {\n  return `on ${formatDay(d)}`;\n}\n";
    workspace.write("src/components/card.ts", `${formatDay}\n${metaLine}`);
    workspace.write(
      ".kb/requirements/REQ-day-format.md",
      `---\nid: REQ-day-format\ntitle: Day format\nstatus: open\nsemantic_text: ${dayStatement}\n---\n\n${dayStatement}\n`,
    );
    const records = (formatDayFile: string) =>
      [
        "symbols:",
        "  - id: SYM-format-day",
        "    title: formatDay",
        `    sourceFile: ${formatDayFile}`,
        "    symbol_role: module",
        "    granularity_reason: extractor-miss",
        "    relationships:",
        "      - type: implements",
        "        target: REQ-day-format",
        "  - id: SYM-meta-line",
        "    title: metaLine",
        "    sourceFile: src/components/card.ts",
        "    relationships:",
        "      - type: implements",
        "        target: REQ-day-format",
        "",
      ].join("\n");
    workspace.write(".kb/symbols.yaml", records("src/components/card.ts"));
    workspace.git("add", "-A");
    workspace.git("commit", "-q", "-m", "base");

    workspace.write("src/utils/format-day.ts", `export ${formatDay}`);
    workspace.write(
      "src/components/card.ts",
      `import { formatDay } from "../utils/format-day";\n\n${metaLine}`,
    );
    workspace.write(".kb/symbols.yaml", records("src/utils/format-day.ts"));
    workspace.git("add", "-A");

    const [finding, ...more] = firmFindings(workspace);
    expect(more).toEqual([]);
    const input = (finding?.evidence as { reviewInput: { reviews: Json[] } })
      .reviewInput;
    expect(
      input.reviews.map((entry) => `${entry.sourceFile}:${entry.symbol}`),
    ).toEqual([
      "src/components/card.ts:formatDay",
      "src/utils/format-day.ts:formatDay",
    ]);
    const accepted = workspace.json(["review-firm-edit"], {
      reviews: input.reviews.map((entry) => ({
        ...entry,
        note: "Moved unchanged; the rule still holds.",
        statementVersion: firmEditStatementVersion(dayStatement),
      })),
    });
    expect(accepted.status, JSON.stringify(accepted)).toBe("success");
    workspace.git("add", ".kb/firm-edit-reviews");
    expect(firmFindings(workspace)).toEqual([]);
  }, 180_000);

  test("with unstaged edits in the file, a staged review clears the staged change", () => {
    const workspace = firmWorkspace();
    workspace.write("src/keys.ts", SOURCE.replace("90", "91"));
    workspace.git("add", "src/keys.ts");
    workspace.write(
      "src/keys.ts",
      SOURCE.replace("90", "91").replace("< 0", "<= 0"),
    );
    const [finding] = firmFindings(workspace);
    expect(finding?.evidence).toMatchObject({
      reviewInput: { staged: true },
    });
    expect(review(workspace, "keeps", true).status).toBe("success");
    workspace.git("add", ".kb/firm-edit-reviews");
    expect(firmFindings(workspace)).toEqual([]);
  }, 120_000);

  test("a review of firm code with no recorded reason asks first for the reason the person gave", () => {
    const workspace = firmWorkspace();
    const asked = (result: Json) => {
      const actions = (result.nextActions ?? []) as Json[];
      return actions.filter((action) => action.operation === "kb_upsert");
    };
    const withoutReason = review(workspace, "keeps", false);
    expect(withoutReason.status, JSON.stringify(withoutReason)).toBe("success");
    const [step, ...rest] = asked(withoutReason);
    expect(rest).toEqual([]);
    expect((withoutReason.nextActions as Json[])[0]).toEqual(step);
    expect(step).toMatchObject({
      required: true,
      input: { type: "req", id: "REQ-key-expiry" },
    });
    expect(String(step?.reason)).toBe(
      "No reason is recorded for REQ-key-expiry. Ask the person why, then record the reason they gave as why (kb_upsert or kb_record), in their words, or, only if they say they gave none, record that with their words.",
    );

    // Once a reason is recorded, the review asks nothing.
    workspace.write(
      ".kb/requirements/REQ-key-expiry.md",
      `${workspace.read(".kb/requirements/REQ-key-expiry.md")}\n## Context\n\nKeys that never expire stay valid after their holder leaves.\n`,
    );
    const withReason = review(workspace, "keeps", false);
    expect(withReason.status, JSON.stringify(withReason)).toBe("success");
    expect(asked(withReason)).toEqual([]);
  }, 120_000);

  test("refuses a review of a requirement that is not firm", () => {
    const workspace = firmWorkspace();
    workspace.write(
      ".kb/requirements/REQ-key-expiry.md",
      workspace
        .read(".kb/requirements/REQ-key-expiry.md")
        .replace("status: open\n", "status: open\nfirmness: default\n"),
    );
    const refused = review(workspace, "keeps");
    expect(refused.status).toBe("error");
    expect(JSON.stringify(refused.error)).toContain(
      "is not a current firm requirement",
    );
  }, 120_000);

  test("a coarse symbol linked to a firm requirement through a relationship shard hashes the whole file and clears the staged gate", () => {
    const workspace = createConsumerWorkspace("kibi-firm-edit-shard-");
    ws = workspace;
    const childStatement = "Prepare script configures build settings safely.";
    workspace.write(
      "scripts/prepare.sh",
      [
        "#!/usr/bin/env bash",
        "set -euo pipefail",
        "",
        "# prepare_env sets up the environment",
        "echo step 1",
        "echo step 2",
        "",
      ].join("\n"),
    );
    workspace.write(
      ".kb/requirements/REQ-prepare-parent.md",
      [
        "---",
        "id: REQ-prepare-parent",
        "title: Old prepare rule",
        "status: closed",
        "semantic_text: Old prepare rule.",
        "---",
        "",
        "Old prepare rule.",
        "",
      ].join("\n"),
    );
    workspace.write(
      ".kb/requirements/REQ-prepare-child.md",
      [
        "---",
        "id: REQ-prepare-child",
        "title: Prepare safely",
        "status: open",
        "firmness: firm",
        "origin:",
        "  kind: human",
        '  ref: "Always prepare safely"',
        `semantic_text: ${childStatement}`,
        "---",
        "",
        childStatement,
        "",
        "## Context",
        "",
        "The maintainer asked for this rule so build preparation stays safe across machines.",
        "",
      ].join("\n"),
    );
    workspace.write(
      ".kb/symbols.yaml",
      [
        "symbols:",
        "  - id: SYM-prepare-env",
        "    title: prepare_env",
        "    sourceFile: scripts/prepare.sh",
        "    symbol_role: config",
        "    granularity_reason: config-artifact",
        "    relationships:",
        "      - type: implements",
        "        target: REQ-prepare-parent",
        "",
      ].join("\n"),
    );
    workspace.write(
      ".kb/relationships/01.yaml",
      [
        "relationships:",
        "  - id: rel-prepare-supersedes",
        "    type: supersedes",
        "    from: REQ-prepare-child",
        "    to: REQ-prepare-parent",
        "    created_at: 2026-12-28T00:00:00Z",
        "    created_by: test",
        "    source: test",
        "  - id: rel-prepare-child-impl",
        "    type: implements",
        "    from: SYM-prepare-env",
        "    to: REQ-prepare-child",
        "    created_at: 2026-12-28T00:00:00Z",
        "    created_by: test",
        "    source: test",
        "",
      ].join("\n"),
    );
    workspace.git("add", "-A");
    workspace.git("commit", "-q", "-m", "base");

    workspace.write(
      "scripts/prepare.sh",
      [
        "#!/usr/bin/env bash",
        "set -euo pipefail",
        "",
        "# prepare_env sets up the environment",
        "echo step 1",
        "echo step 2 updated",
        "echo step 3",
        "",
      ].join("\n"),
    );
    workspace.git("add", "scripts/prepare.sh");

    const [finding] = firmFindings(workspace);
    expect(finding?.id).toBe("firm_edit_unreviewed");
    expect(finding?.entityId).toBe("REQ-prepare-child");

    const accepted = workspace.json(["review-firm-edit"], {
      reviews: [
        {
          requirementId: "REQ-prepare-child",
          sourceFile: "scripts/prepare.sh",
          symbol: "prepare_env",
          verdict: "keeps",
          note: "Still configures build settings safely.",
          statementVersion: firmEditStatementVersion(childStatement),
        },
      ],
    });
    expect(accepted.status, JSON.stringify(accepted)).toBe("success");
    const data = accepted.data as {
      receipts: Array<{ codeHash: string; startLine: number; endLine: number }>;
      check: { commitAllowed: boolean };
    };
    expect(data.receipts[0]?.codeHash).toMatch(/^sha256:/);
    expect(data.receipts[0]?.startLine).toBe(1);
    expect(data.receipts[0]?.endLine).toBe(8);
    expect(data.check.commitAllowed).toBe(true);

    workspace.git("add", ".kb/firm-edit-reviews");
    expect(firmFindings(workspace)).toEqual([]);
  }, 120_000);
});
