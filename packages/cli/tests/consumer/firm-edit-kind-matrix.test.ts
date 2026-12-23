import { afterAll, describe, expect, test } from "bun:test";
import { firmEditStatementVersion } from "@getkibi/agent-core/firm-edit-review";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * The staged firm-edit gate over the whole matrix of edit kinds: for a symbol
 * that implements a firm requirement, every part of a declaration (leading
 * decorator, JSDoc, signature, body code, body comment) is added, changed and
 * deleted, and the gate's verdict is asserted per cell. Plain `//` prose
 * comments are the only edits it may skip; everything else is a firm edit
 * that must be reviewed, and the review the gate names must clear it.
 */

const STATEMENT = "API keys must expire ninety days after they are created.";
const requirement = `---\nid: REQ-key-expiry\ntitle: API keys expire\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`;

type Verdict = "firm edit" | "comment only";
type Cell = Readonly<{
  name: string;
  before: string;
  after: string;
  verdict: Verdict;
  /** Also record the review the gate asks for and check that it clears. */
  clears?: true;
}>;

const workspaces: ConsumerWorkspace[] = [];
afterAll(() => {
  for (const workspace of workspaces) workspace.cleanup();
});

function workspaceFor(file: string, symbolTitle: string): ConsumerWorkspace {
  const workspace = createConsumerWorkspace("kibi-firm-kind-");
  workspaces.push(workspace);
  workspace.write(file, "export const placeholder = 1;\n");
  workspace.write(".kb/requirements/REQ-key-expiry.md", requirement);
  workspace.write(
    ".kb/symbols.yaml",
    [
      "symbols:",
      `  - id: SYM-${symbolTitle.replace(/\W/g, "-")}`,
      `    title: ${symbolTitle}`,
      `    sourceFile: ${file}`,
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

type Finding = Json & { id: string; blocking?: boolean };

function stagedFindings(workspace: ConsumerWorkspace): Finding[] {
  const run = workspace.kibi(["check", "--staged", "--format", "json"]);
  expect(run.stdout + run.stderr).not.toContain("Ambiguous declaration");
  const result = JSON.parse(run.stdout) as {
    structuredContent: { qualityDiagnostics?: Json[] };
  };
  return (result.structuredContent.qualityDiagnostics ?? []).filter((entry) =>
    String(entry.id).startsWith("firm_edit_"),
  ) as Finding[];
}

/** Runs one cell: the committed `before`, the staged `after`, the verdict. */
function runCell(
  workspace: ConsumerWorkspace,
  base: string,
  file: string,
  cell: Cell,
): Verdict | `unseen (${string})` {
  workspace.git("reset", "-q", "--hard", base);
  workspace.git("clean", "-fdq");
  workspace.write(file, cell.before);
  workspace.git("add", file);
  workspace.git("commit", "-q", "-m", "before");
  workspace.write(file, cell.after);
  workspace.git("add", file);
  const all = stagedFindings(workspace);
  const asked = all.filter((entry) => entry.blocking);
  if (asked.length === 0) {
    // Anything but the one note for a skipped comment-only edit means the
    // gate did not see the edit at all.
    const ids = all.map((entry) => entry.id).join(",");
    return ids === "firm_edit_comment_only_skipped"
      ? "comment only"
      : `unseen (${ids || "no finding"})`;
  }
  expect(
    asked.map((entry) => entry.id),
    cell.name,
  ).toEqual(["firm_edit_unreviewed"]);
  if (cell.clears === undefined) return "firm edit";
  // The review the gate names is accepted and clears it.
  const input = (asked[0] as Finding).evidence as {
    reviewInput: { reviews: Json[] };
  };
  const recorded = workspace.json(["review-firm-edit"], {
    ...input.reviewInput,
    reviews: input.reviewInput.reviews.map((entry) => ({
      ...entry,
      note: "The edit keeps the rule: keys still expire after ninety days.",
      statementVersion: firmEditStatementVersion(STATEMENT),
    })),
  });
  expect(recorded.status, `${cell.name}: ${JSON.stringify(recorded)}`).toBe(
    "success",
  );
  workspace.git("add", ".kb/firm-edit-reviews");
  expect(
    stagedFindings(workspace).filter((entry) => entry.blocking),
    cell.name,
  ).toEqual([]);
  return "firm edit";
}

function runMatrix(
  workspace: ConsumerWorkspace,
  file: string,
  cells: readonly Cell[],
) {
  const base = workspace.git("rev-parse", "HEAD");
  // Every cell is reported, not only the first to differ.
  const outcome = cells.map((cell) => [
    cell.name,
    runCell(workspace, base, file, cell),
  ]);
  expect(outcome).toEqual(cells.map((cell) => [cell.name, cell.verdict]));
}

/** Every part of a pair of cells for a part: add, change and delete. */
function partCells(
  part: string,
  render: (value: string | null) => string,
  values: Readonly<{ first: string; second: string }>,
  verdict: Verdict,
  kinds: readonly ("added" | "changed" | "deleted")[] = [
    "added",
    "changed",
    "deleted",
  ],
): Cell[] {
  return [
    {
      name: `${part} added`,
      before: render(null),
      after: render(values.first),
      verdict,
    },
    {
      name: `${part} changed`,
      before: render(values.first),
      after: render(values.second),
      verdict,
    },
    {
      name: `${part} deleted`,
      before: render(values.first),
      after: render(null),
      verdict,
      ...(verdict === "firm edit" ? { clears: true as const } : {}),
    },
  ].filter((cell) =>
    kinds.some((kind) => cell.name === `${part} ${kind}`),
  ) as Cell[];
}

/** A method of a class: decorator, JSDoc, signature and a body of lines. */
function method(
  parts: Readonly<{
    decorator?: string | null;
    jsdoc?: string | null;
    signature?: string;
    body?: readonly string[];
  }>,
  lead: "other member first" | "declaration first" = "other member first",
): string {
  const {
    decorator = null,
    jsdoc = null,
    signature = "expire(createdAt: number, now: number): boolean {",
    body = ["return now - createdAt > 90 * 86_400_000;"],
  } = parts;
  const indent = (line: string) => `  ${line}`;
  return [
    "export class Keys {",
    ...(lead === "other member first"
      ? ["  other(): number {", "    return 1;", "  }", ""]
      : []),
    ...(jsdoc === null ? [] : [indent(`/** ${jsdoc} */`)]),
    ...(decorator === null ? [] : [indent(decorator)]),
    indent(signature),
    ...body.map((line) => indent(indent(line))),
    "  }",
    "}",
    "",
  ].join("\n");
}

/** A template whose `${ }` holds a block and a template with `//` text. */
const GENERATED = (text: string) =>
  `return \`\${keys.map((key) => { const { id } = key; return \`// key \${id} ${text} \${days} days\`; }).join("\\n")}\`;`;

const TWO_STATEMENTS = [
  "const limit = 90 * 86_400_000;",
  "return now - createdAt > limit;",
];

function methodCells(lead: "other member first" | "declaration first"): Cell[] {
  const render = (parts: Parameters<typeof method>[0]) => method(parts, lead);
  const cells: Cell[] = [
    ...partCells(
      "decorator",
      (value) => render({ decorator: value }),
      { first: "@sealed()", second: "@frozen()" },
      "firm edit",
      ["changed", "deleted"],
    ),
    ...partCells(
      "JSDoc",
      (value) => render({ jsdoc: value }),
      { first: "Expires a key.", second: "Expires the key." },
      "firm edit",
      ["added", "deleted"],
    ),
    // Deleting the first of two leading lines leaves the other one in place.
    {
      name: "decorator deleted below a JSDoc",
      before: render({ jsdoc: "Expires a key.", decorator: "@sealed()" }),
      after: render({ jsdoc: "Expires a key." }),
      verdict: "firm edit",
    },
    {
      name: "JSDoc deleted above a decorator",
      before: render({ jsdoc: "Expires a key.", decorator: "@sealed()" }),
      after: render({ decorator: "@sealed()" }),
      verdict: "firm edit",
    },
    ...partCells(
      "signature parameter",
      (value) =>
        render({
          signature: `expire(createdAt: number, now: number${value === null ? "" : `, ${value}`}): boolean {`,
        }),
      { first: "days = 90", second: "days = 30" },
      "firm edit",
      ["added"],
    ),
    {
      name: "body statement added",
      before: render({ body: [TWO_STATEMENTS[1] as string] }),
      after: render({ body: TWO_STATEMENTS }),
      verdict: "firm edit",
    },
    {
      name: "body statement deleted",
      before: render({ body: TWO_STATEMENTS }),
      after: render({ body: [TWO_STATEMENTS[1] as string] }),
      verdict: "firm edit",
    },
    {
      name: "body code changed",
      before: render({}),
      after: render({
        body: ["return now - createdAt > 91 * 86_400_000;"],
      }),
      verdict: "firm edit",
    },
    ...partCells(
      "body comment",
      (value) =>
        render({
          body: [
            ...(value === null ? [] : [`// ${value}`]),
            "return now - createdAt > 90 * 86_400_000;",
          ],
        }),
      { first: "ninety days", second: "ninety days, in milliseconds" },
      "comment only",
    ),
    // Escape: a template literal nested in a template literal, whose braces
    // must be counted as code, hides no comment: `// expires` is text.
    ...[
      [
        "text after a nested template changed",
        "`key ${`${createdAt}`} // expires`",
        "`key ${`${createdAt}`} // lapses`",
        "firm edit",
      ],
      [
        "code inside a nested template changed",
        "`a ${`b ${createdAt + 1} c`} // d`",
        "`a ${`b ${createdAt + 2} c`} // d`",
        "firm edit",
      ],
    ].map(
      ([name, before, after, verdict]): Cell => ({
        name: name as string,
        before: render({ body: [`const label = ${before};`, "return label;"] }),
        after: render({ body: [`const label = ${after};`, "return label;"] }),
        verdict: verdict as Verdict,
      }),
    ),
    // A nested template after a block in a `${ }` expression holds `//` text
    // that is not a comment.
    {
      name: "text of a template nested after a block changed",
      before: render({ body: [GENERATED("expires after")] }),
      after: render({ body: [GENERATED("lapses after")] }),
      verdict: "firm edit",
    },
    {
      name: "comment after a template nested after a block changed",
      before: render({ body: [`${GENERATED("expires after")} // a`] }),
      after: render({ body: [`${GENERATED("expires after")} // b`] }),
      verdict: "comment only",
    },
    {
      name: "comment after a nested template changed",
      before: render({
        body: ["const label = `${`${createdAt}`}`; // key", "return label;"],
      }),
      after: render({
        body: [
          "const label = `${`${createdAt}`}`; // the key",
          "return label;",
        ],
      }),
      verdict: "comment only",
    },
  ];
  // A declaration at the top of its class puts the deleted lines at the top of
  // the span the gate compares: only the leading parts differ from above.
  return lead === "declaration first"
    ? cells.filter((cell) => /^(decorator|JSDoc).* deleted/.test(cell.name))
    : cells;
}

describe("the staged firm-edit gate over every edit kind of a declaration", () => {
  test("a class member, with other members before it", () => {
    const workspace = workspaceFor("src/keys.ts", "Keys.expire");
    runMatrix(workspace, "src/keys.ts", methodCells("other member first"));
  }, 600_000);

  test("a class member that is the first declaration of its class", () => {
    const workspace = workspaceFor("src/keys.ts", "Keys.expire");
    runMatrix(workspace, "src/keys.ts", methodCells("declaration first"));
  }, 600_000);

  test("a top-level function", () => {
    const workspace = workspaceFor("src/keys.ts", "expireKey");
    const render = (
      parts: Readonly<{
        jsdoc?: string | null;
        signature?: string;
        body?: readonly string[];
      }>,
    ) =>
      [
        "// Keys module.",
        "",
        ...(parts.jsdoc ? [`/** ${parts.jsdoc} */`] : []),
        parts.signature ??
          "export function expireKey(createdAt: number, now: number) {",
        ...(parts.body ?? ["return now - createdAt > 90 * 86_400_000;"]).map(
          (line) => `  ${line}`,
        ),
        "}",
        "",
      ].join("\n");
    runMatrix(workspace, "src/keys.ts", [
      ...partCells(
        "JSDoc",
        (value) => render({ jsdoc: value }),
        { first: "Whether a key expired.", second: "Whether a key lapsed." },
        "firm edit",
        ["added", "deleted"],
      ),
      {
        name: "signature parameter added",
        before: render({}),
        after: render({
          signature:
            "export function expireKey(createdAt: number, now: number, days = 90) {",
        }),
        verdict: "firm edit",
      },
      {
        name: "body code changed",
        before: render({}),
        after: render({
          body: ["return now - createdAt > 91 * 86_400_000;"],
        }),
        verdict: "firm edit",
      },
      ...partCells(
        "body comment",
        (value) =>
          render({
            body: [
              ...(value === null ? [] : [`// ${value}`]),
              "return now - createdAt > 90 * 86_400_000;",
            ],
          }),
        { first: "ninety days", second: "three months" },
        "comment only",
        ["added"],
      ),
    ]);
  }, 600_000);

  test("a value and a type of one name (the schema idiom)", () => {
    const workspace = workspaceFor("src/key.ts", "Key");
    const render = (
      parts: Readonly<{
        value?: string;
        type?: string | null;
        typeDoc?: string | null;
        comment?: string | null;
      }>,
    ) =>
      [
        'import { z } from "zod";',
        "",
        "export const Key = z.object({",
        ...(parts.comment ? [`  // ${parts.comment}`] : []),
        "  id: z.string(),",
        `  createdAt: ${parts.value ?? "z.number()"},`,
        "});",
        ...(parts.typeDoc ? [`/** ${parts.typeDoc} */`] : []),
        ...(parts.type === null
          ? []
          : [`export type Key = ${parts.type ?? "z.infer<typeof Key>"};`]),
        "",
      ].join("\n");
    runMatrix(workspace, "src/key.ts", [
      {
        name: "value code changed",
        before: render({}),
        after: render({ value: "z.number().int()" }),
        verdict: "firm edit",
      },
      {
        name: "type changed",
        before: render({}),
        after: render({ type: "z.input<typeof Key>" }),
        verdict: "firm edit",
      },
      {
        name: "type deleted",
        before: render({}),
        after: render({ type: null }),
        verdict: "firm edit",
      },
      {
        name: "comment added in the value",
        before: render({}),
        after: render({ comment: "ninety days" }),
        verdict: "comment only",
      },
      {
        name: "type JSDoc added",
        before: render({}),
        after: render({ typeDoc: "A key." }),
        verdict: "firm edit",
      },
    ]);
  }, 600_000);

  test("the review clears an edit of a value that has a type of its name", () => {
    const workspace = workspaceFor("src/key.ts", "Key");
    const render = (field: string) =>
      [
        'import { z } from "zod";',
        "",
        "export const Key = z.object({",
        `  createdAt: ${field},`,
        "});",
        "export type Key = z.infer<typeof Key>;",
        "",
      ].join("\n");
    const base = workspace.git("rev-parse", "HEAD");
    const file = "src/key.ts";
    expect(
      runCell(workspace, base, file, {
        name: "value changed",
        before: render("z.number()"),
        after: render("z.number().int()"),
        verdict: "firm edit",
        clears: true,
      }),
    ).toBe("firm edit");
  }, 120_000);

  test("deleting a paired type in a replacement hunk flags the pair, while deleting an unrelated intervening function does not", () => {
    const workspace = workspaceFor("src/retention.ts", "Retention");
    const base = workspace.git("rev-parse", "HEAD");
    const file = "src/retention.ts";

    // Deleting `export type Retention` in the same hunk as editing `other`
    // must be caught as a firm edit and cleared by a review.
    expect(
      runCell(workspace, base, file, {
        name: "paired type deleted in replacement hunk with adjacent edit",
        before: [
          "export const Retention = { days: 90 };",
          "export type Retention = typeof Retention;",
          "export const other = 1;",
          "",
        ].join("\n"),
        after: [
          "export const Retention = { days: 90 };",
          "export const other = 2;",
          "",
        ].join("\n"),
        verdict: "firm edit",
        clears: true,
      }),
    ).toBe("firm edit");

    // Editing `other` without touching `Retention` must produce no firm-edit finding.
    workspace.git("reset", "-q", "--hard", base);
    workspace.git("clean", "-fdq");
    workspace.write(
      file,
      [
        "export const Retention = { days: 90 };",
        "export type Retention = typeof Retention;",
        "export const other = 1;",
        "",
      ].join("\n"),
    );
    workspace.git("add", file);
    workspace.git("commit", "-q", "-m", "before-other-only");
    workspace.write(
      file,
      [
        "export const Retention = { days: 90 };",
        "export type Retention = typeof Retention;",
        "export const other = 2;",
        "",
      ].join("\n"),
    );
    workspace.git("add", file);
    expect(stagedFindings(workspace)).toEqual([]);

    // Deleting an unrelated function between `const Retention` and `type Retention`
    // must produce no firm-edit finding.
    workspace.git("reset", "-q", "--hard", base);
    workspace.git("clean", "-fdq");
    workspace.write(
      file,
      [
        "export const Retention = { days: 90 };",
        "",
        "export function unrelated(): number {",
        "  return 1;",
        "}",
        "",
        "export type Retention = typeof Retention;",
        "",
      ].join("\n"),
    );
    workspace.git("add", file);
    workspace.git("commit", "-q", "-m", "before-delete-unrelated");
    workspace.write(
      file,
      [
        "export const Retention = { days: 90 };",
        "",
        "",
        "export type Retention = typeof Retention;",
        "",
      ].join("\n"),
    );
    workspace.git("add", file);
    expect(stagedFindings(workspace)).toEqual([]);
  }, 180_000);
});
