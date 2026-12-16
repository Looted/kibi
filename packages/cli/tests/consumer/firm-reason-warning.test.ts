import { afterEach, describe, expect, test } from "bun:test";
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
  return now - createdAt > 90 * 86_400_000;
}
`;

function requirement(id: string, context: string, front = ""): string {
  return `---\nid: ${id}\ntitle: API keys expire\nstatus: open\nsemantic_text: ${STATEMENT}\n${front}---\n\n${STATEMENT}\n${context === "" ? "" : `\n## Context\n\n${context}\n`}`;
}

/** A workspace whose firm requirement `REQ-key-expiry` has `context` as its reason. */
function workspaceWith(context: string, front = ""): ConsumerWorkspace {
  const workspace = createConsumerWorkspace("kibi-firm-reason-warning-");
  ws = workspace;
  workspace.write("src/keys.ts", SOURCE);
  workspace.write(
    ".kb/requirements/REQ-key-expiry.md",
    requirement("REQ-key-expiry", context, front),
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
  workspace.write("src/keys.ts", SOURCE.replace("90", "91"));
  workspace.git("add", "src/keys.ts");
  return workspace;
}

function reasonWarnings(
  workspace: ConsumerWorkspace,
  args: string[],
): { warnings: Json[]; status: number | null } {
  const run = workspace.kibi([...args, "--format", "json"]);
  const result = JSON.parse(run.stdout.trim().split("\n").pop() as string) as {
    structuredContent: {
      qualityDiagnostics?: Json[];
      diagnostics?: Json[];
    };
  };
  const all = [
    ...(result.structuredContent.qualityDiagnostics ?? []),
    ...(result.structuredContent.diagnostics ?? []),
  ];
  return {
    warnings: all.filter((entry) => entry.id === "firm_reason_missing"),
    status: run.status,
  };
}

describe("kibi check warns about a firm requirement with no recorded reason", () => {
  test("a staged edit of its code warns without blocking, through --staged and --changed", () => {
    const workspace = workspaceWith("");
    const withoutReview = reasonWarnings(workspace, ["check", "--staged"]);
    // The firm-edit gate still blocks this commit for its own reason.
    expect(withoutReview.status).toBe(1);
    for (const args of [
      ["check", "--staged"],
      ["check", "--changed"],
    ]) {
      const { warnings } = reasonWarnings(workspace, args);
      expect(warnings, args.join(" ")).toHaveLength(1);
      expect(warnings[0]).toMatchObject({
        severity: "warning",
        blocking: false,
        entityId: "REQ-key-expiry",
        message:
          "No reason is recorded for REQ-key-expiry. Ask the person why, then record the reason they gave as why (kb_upsert or kb_record), in their words, or, only if they say they gave none, record that with their words.",
      });
      expect(warnings[0]?.evidence).toMatchObject({
        reasonInput: { type: "req", id: "REQ-key-expiry" },
      });
    }
  }, 120_000);

  test("it does not change the exit code of the check", () => {
    const withReason = workspaceWith(
      "Keys that never expire stay valid after their holder leaves.",
    );
    const expected = reasonWarnings(withReason, ["check", "--staged"]);
    expect(expected.warnings).toEqual([]);
    withReason.cleanup();
    const without = reasonWarnings(workspaceWith(""), ["check", "--staged"]);
    expect(without.warnings).toHaveLength(1);
    expect(without.status).toBe(expected.status);
  }, 120_000);

  test("a recorded reason, or a recorded 'Reason not stated', adds no warning", () => {
    for (const context of [
      "Keys that never expire stay valid after their holder leaves.",
      "Reason not stated.",
    ]) {
      const workspace = workspaceWith(context);
      expect(
        reasonWarnings(workspace, ["check", "--staged"]).warnings,
        context,
      ).toEqual([]);
      workspace.cleanup();
      ws = undefined;
    }
  }, 120_000);

  test("an import's 'Reason not stated' placeholder is no answer, so it warns, until the person's words are cited", () => {
    const imported =
      "origin:\n  kind: import\n  ref: docs/rules.md#L12\nfirmness: firm\n";
    const cases: [string, string, number][] = [
      ["import placeholder", imported, 1],
      [
        "import placeholder with the person's words cited",
        `${imported}approval_ref: "Asked: no reason, they said"\n`,
        0,
      ],
      [
        "agent-recorded none quoting the person",
        'origin:\n  kind: human\n  ref: "the person: keys expire"\nfirmness: firm\n',
        0,
      ],
    ];
    for (const [label, front, count] of cases) {
      const workspace = workspaceWith("Reason not stated.", front);
      expect(
        reasonWarnings(workspace, ["check", "--staged"]).warnings,
        label,
      ).toHaveLength(count);
      workspace.cleanup();
      ws = undefined;
    }
  }, 120_000);

  test("recording 'Reason not stated' with the person's words clears the warning for an import-origin requirement", () => {
    const workspace = workspaceWith(
      "Reason not stated.",
      "origin:\n  kind: import\n  ref: docs/rules.md#L12\nfirmness: firm\n",
    );
    expect(
      reasonWarnings(workspace, ["check", "--staged"]).warnings,
    ).toHaveLength(1);
    const run = workspace.kibi(["upsert", "--input", "-"], {
      input: {
        type: "req",
        id: "REQ-key-expiry",
        properties: { approval_ref: "The person: I gave no reason." },
        why: "Reason not stated",
      },
    });
    expect(run.status).toBe(0);
    workspace.git("add", "-A");
    expect(reasonWarnings(workspace, ["check", "--staged"]).warnings).toEqual(
      [],
    );
  }, 120_000);
});
