import { afterEach, describe, expect, test } from "bun:test";
import { firmEditStatementVersion } from "@getkibi/agent-core/firm-edit-review";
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

const SERVICE = `import { days } from "./limits";
import { now } from "./clock";

export function expireKey(createdAt: number): boolean {
  return now() - createdAt > days * 86_400_000;
}
`;

const SWAPPED = SERVICE.replace("./limits", "./grace-limits");

const REORDERED = `import { now } from "./clock";
import { unused } from "./unused";
import { days } from "./limits";

export function expireKey(createdAt: number): boolean {
  return now() - createdAt > days * 86_400_000;
}
`;

function workspaceWith(
  files: Record<string, string>,
  symbols: string[],
): ConsumerWorkspace {
  const workspace = createConsumerWorkspace("kibi-firm-import-change-");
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

describe("import changes of firm code, through the real CLI", () => {
  test("a declaration is asked about only when an import it uses is swapped", () => {
    const workspace = workspaceWith({ "src/keys.ts": SERVICE }, [
      ...placedSymbol("expireKey", "src/keys.ts"),
    ]);
    expect(editAndReview(workspace, "src/keys.ts", REORDERED).asked).toBe(
      false,
    );
    reset(workspace);
    workspace.write("src/keys.ts", SWAPPED);
    workspace.git("add", "src/keys.ts");
    expect(String(blocking(findings(workspace))[0]?.message)).toContain(
      "expireKey in src/keys.ts (uses an import the change swapped: days; no review recorded)",
    );
    expect(editAndReview(workspace, "src/keys.ts", SWAPPED).asked).toBe(true);
  }, 300_000);

  test("a review recorded before the swap is stale", () => {
    const workspace = workspaceWith({ "src/keys.ts": SERVICE }, [
      ...placedSymbol("expireKey", "src/keys.ts"),
    ]);
    workspace.write("src/keys.ts", SERVICE.replace("86_400_000", "86_400"));
    workspace.git("add", "src/keys.ts");
    const [asked] = findings(workspace);
    expect(reviewAsked(workspace, asked as Finding).status).toBe("success");
    workspace.git("add", ".kb/firm-edit-reviews");
    workspace.git("commit", "-q", "--no-verify", "-m", "reviewed edit");
    workspace.write("src/keys.ts", SWAPPED.replace("86_400_000", "86_400"));
    workspace.git("add", "src/keys.ts");
    expect(String(blocking(findings(workspace))[0]?.message)).toContain(
      "an import it uses changed after the review",
    );
  }, 300_000);

  test("a whole-file record is noted for unused imports and asked about for used ones", () => {
    const workspace = workspaceWith({ "src/setup.ts": SERVICE }, [
      ...coarseSymbol("setup", "src/setup.ts"),
    ]);
    const quiet = editAndReview(workspace, "src/setup.ts", REORDERED);
    expect(quiet.asked).toBe(false);
    expect(quiet.notes).toMatchObject([
      {
        id: "firm_edit_import_only_skipped",
        blocking: false,
        files: ["src/setup.ts"],
      },
    ]);
    expect(editAndReview(workspace, "src/setup.ts", SWAPPED).asked).toBe(true);
  }, 300_000);
});
