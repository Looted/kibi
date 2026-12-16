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

const requirement = `---\nid: REQ-key-expiry\ntitle: API keys expire\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`;

/** A declaration with a plain comment above, in and after its code. */
const PLACED = `// Keys module.
/** Whether a key has expired. */
export function expireKey(createdAt: number, now: number): boolean {
  // keys are never negative, see REQ-a
  if (createdAt < 0) return true; // negative means invalid
  return now - createdAt > 90 * 86_400_000;
}
`;

/** A class whose method carries a decorator and documentation. */
const DECORATED = `export class Keys {
  /** Expires a key. */
  @sealed()
  expire(createdAt: number, now: number): boolean {
    return now - createdAt > 90 * 86_400_000;
  }
}
`;

/** A whole-file record: module behavior with a header and a comment inside. */
const COARSE = `// Registers the handlers when the module loads.
registerHandlers(); // wires everything up, see REQ-a

export function helper() {
  return 1; // always one
}
`;

function workspaceWith(
  files: Record<string, string>,
  symbols: string[],
): ConsumerWorkspace {
  const workspace = createConsumerWorkspace("kibi-firm-comment-only-");
  ws = workspace;
  for (const [file, text] of Object.entries(files)) workspace.write(file, text);
  workspace.write(".kb/requirements/REQ-key-expiry.md", requirement);
  workspace.write(".kb/symbols.yaml", ["symbols:", ...symbols, ""].join("\n"));
  workspace.git("add", "-A");
  workspace.git("commit", "-q", "-m", "base");
  return workspace;
}

const placedSymbol = (title: string, file: string) => [
  `  - id: SYM-${title.replace(/\W/g, "-")}`,
  `    title: ${title}`,
  `    sourceFile: ${file}`,
  "    relationships:",
  "      - type: implements",
  "        target: REQ-key-expiry",
];

const coarseSymbol = (title: string, file: string) => [
  ...placedSymbol(title, file),
  "    granularity_reason: module-level-behavior",
];

type Finding = Json & { id: string };

function findings(workspace: ConsumerWorkspace): Finding[] {
  const run = workspace.kibi(["check", "--staged", "--format", "json"]);
  const result = JSON.parse(run.stdout) as {
    structuredContent: { qualityDiagnostics?: Json[] };
  };
  return (result.structuredContent.qualityDiagnostics ?? []).filter((entry) =>
    String(entry.id).startsWith("firm_edit_"),
  ) as Finding[];
}

const blocking = (all: Finding[]) => all.filter((entry) => entry.blocking);

function reset(workspace: ConsumerWorkspace) {
  workspace.git("reset", "-q", "--hard");
  workspace.git("clean", "-fdq");
}

/** Records the review the gate's own finding asks for, as the agent would. */
function reviewAsked(workspace: ConsumerWorkspace, finding: Finding) {
  const input = finding.evidence as {
    reviewInput: { reviews: Json[]; staged?: boolean };
  };
  return workspace.json(["review-firm-edit"], {
    ...input.reviewInput,
    reviews: input.reviewInput.reviews.map((entry) => ({
      ...entry,
      note: "Only the wording changed; the rule still holds.",
      statementVersion: firmEditStatementVersion(STATEMENT),
    })),
  });
}

/**
 * Stages `after` in place of `file` and returns the findings; when the gate
 * asks for a review, checks that `kibi review-firm-edit` accepts exactly
 * what the finding names and that its receipt clears the gate.
 */
function editAndReview(
  workspace: ConsumerWorkspace,
  file: string,
  after: string,
): { asked: boolean; notes: Finding[] } {
  reset(workspace);
  workspace.write(file, after);
  workspace.git("add", file);
  const all = findings(workspace);
  const asked = blocking(all);
  if (asked.length === 0)
    return { asked: false, notes: all.filter((entry) => !entry.blocking) };
  expect(asked.map((entry) => entry.id)).toEqual(["firm_edit_unreviewed"]);
  const recorded = reviewAsked(workspace, asked[0] as Finding);
  expect(recorded.status, JSON.stringify(recorded)).toBe("success");
  workspace.git("add", ".kb/firm-edit-reviews");
  expect(blocking(findings(workspace))).toEqual([]);
  return { asked: true, notes: [] };
}

describe("comment-only edits of firm code, through the real CLI", () => {
  test("a placed declaration: only plain `// ` prose comments skip the review", () => {
    const workspace = workspaceWith({ "src/keys.ts": PLACED }, [
      ...placedSymbol("expireKey", "src/keys.ts"),
    ]);
    const plain: Array<[string, string]> = [
      [
        "a requirement id renamed inside a comment",
        PLACED.replace("see REQ-a", "see REQ-b"),
      ],
      [
        "a comment line added",
        PLACED.replace(
          "  if (createdAt < 0)",
          "  // checked first\n  if (createdAt < 0)",
        ),
      ],
      [
        "a comment line removed",
        PLACED.replace("  // keys are never negative, see REQ-a\n", ""),
      ],
      [
        "a trailing comment reworded",
        PLACED.replace("negative means invalid", "a negative age is invalid"),
      ],
    ];
    for (const [name, after] of plain) {
      const result = editAndReview(workspace, "src/keys.ts", after);
      expect(result.asked, name).toBe(false);
      // Nothing is skipped silently: a non-blocking note names the file.
      expect(result.notes, name).toHaveLength(1);
      expect(result.notes[0], name).toMatchObject({
        id: "firm_edit_comment_only_skipped",
        blocking: false,
        files: ["src/keys.ts"],
      });
    }
    const guarded: Array<[string, string]> = [
      ["a code change", PLACED.replace("90", "91")],
      [
        "a comment above the declaration changed in its JSDoc",
        PLACED.replace("Whether a key has expired.", "Whether a key lapsed."),
      ],
      [
        "a block comment added",
        PLACED.replace("  if (", "  /* checked first */\n  if ("),
      ],
      [
        "a directive comment added",
        PLACED.replace("  if (", "  // @ts-expect-error\n  if ("),
      ],
      [
        "a tool comment added",
        PLACED.replace("  if (", "  // eslint-disable-next-line\n  if ("),
      ],
      [
        "a comment with a colon",
        PLACED.replace("  if (", "  // TODO: fix\n  if ("),
      ],
      [
        "a plain comment turned into one with a directive",
        PLACED.replace("see REQ-a", "see REQ-a #1"),
      ],
      [
        "code commented out",
        PLACED.replace(
          "  if (createdAt < 0) return true;",
          "  // return true;",
        ),
      ],
    ];
    for (const [name, after] of guarded)
      expect([
        name,
        editAndReview(workspace, "src/keys.ts", after).asked,
      ]).toEqual([name, true]);
  }, 600_000);

  test("a decorator or a documentation comment of a member is code", () => {
    const workspace = workspaceWith({ "src/keys.ts": DECORATED }, [
      ...placedSymbol("Keys.expire", "src/keys.ts"),
    ]);
    for (const [name, after] of [
      ["decorator", DECORATED.replace("@sealed()", "@frozen()")],
      ["JSDoc", DECORATED.replace("Expires a key.", "Expires the key.")],
    ] as const)
      expect([
        name,
        editAndReview(workspace, "src/keys.ts", after).asked,
      ]).toEqual([name, true]);
    expect(
      editAndReview(
        workspace,
        "src/keys.ts",
        DECORATED.replace(
          "    return now",
          "    // ninety days in milliseconds\n    return now",
        ),
      ).asked,
    ).toBe(false);
  }, 300_000);

  test("a receipt survives a later plain-comment edit and is the same for the same code", () => {
    const workspace = workspaceWith({ "src/keys.ts": PLACED }, [
      ...placedSymbol("expireKey", "src/keys.ts"),
    ]);
    const receiptPath = firmEditReceiptPath(
      "REQ-key-expiry",
      "src/keys.ts",
      "expireKey",
    ) as string;
    workspace.write("src/keys.ts", PLACED.replace("90", "91"));
    workspace.git("add", "src/keys.ts");
    const [asked] = findings(workspace);
    expect(reviewAsked(workspace, asked as Finding).status).toBe("success");
    workspace.git("add", ".kb/firm-edit-reviews");
    expect(blocking(findings(workspace))).toEqual([]);
    const recorded = JSON.parse(workspace.read(receiptPath)) as Json;
    // Reword, add and remove plain comments: the receipt still holds.
    workspace.write(
      "src/keys.ts",
      PLACED.replace("90", "91")
        .replace("see REQ-a", "see REQ-c")
        .replace("  if (", "  // one more note\n  if ("),
    );
    workspace.git("add", "src/keys.ts");
    expect(blocking(findings(workspace))).toEqual([]);
    // Recording the review again binds it to the same code.
    expect(
      reviewAsked(workspace, {
        ...(asked as Finding),
      }).status,
    ).toBe("success");
    expect((JSON.parse(workspace.read(receiptPath)) as Json).codeHash).toBe(
      recorded.codeHash,
    );
    // A change of code after the review makes it stale.
    workspace.write("src/keys.ts", PLACED.replace("90", "92"));
    workspace.git("add", "src/keys.ts");
    expect(String(blocking(findings(workspace))[0]?.message)).toContain(
      "the code changed after the review",
    );
  }, 300_000);

  test("a whole-file record skips plain comments below its first declaration only", () => {
    const workspace = workspaceWith({ "src/setup.ts": COARSE }, [
      ...coarseSymbol("setup", "src/setup.ts"),
    ]);
    const below = editAndReview(
      workspace,
      "src/setup.ts",
      COARSE.replace("always one", "one, always"),
    );
    expect(below.asked).toBe(false);
    expect(below.notes[0]).toMatchObject({
      id: "firm_edit_comment_only_skipped",
      files: ["src/setup.ts"],
    });
    for (const [name, after] of [
      [
        "a comment above the first declaration",
        COARSE.replace("when the module loads", "at load"),
      ],
      [
        "a comment on module-level code above the first declaration",
        COARSE.replace("see REQ-a", "see REQ-b"),
      ],
      ["a code change", COARSE.replace("return 1", "return 2")],
      [
        "a block comment",
        COARSE.replace("  return 1;", "  /* one */\n  return 1;"),
      ],
    ] as const)
      expect([
        name,
        editAndReview(workspace, "src/setup.ts", after).asked,
      ]).toEqual([name, true]);
  }, 300_000);

  test("other languages keep comparing every line", () => {
    const python = "def expire(created, now):\n    return now - created > 90\n";
    const workspace = workspaceWith({ "src/keys.py": python }, [
      ...coarseSymbol("keys", "src/keys.py"),
    ]);
    expect(
      editAndReview(
        workspace,
        "src/keys.py",
        python.replace("    return", "    # a note\n    return"),
      ).asked,
    ).toBe(true);
  }, 300_000);
});
