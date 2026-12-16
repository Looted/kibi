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
      "No reason is recorded for REQ-key-expiry. Record the reason the person gave as why (kb_upsert or kb_record), in their words, or say they gave none.",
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
});
