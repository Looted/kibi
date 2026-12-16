import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { firmEditStatementVersion } from "@getkibi/agent-core/firm-edit-review";
import { otherRulesQuestion } from "@getkibi/agent-core/read-context";
import {
  executeQuery,
  executeSearch,
} from "../../../src/public/operations/discovery-executors.js";
import {
  type ReviewFirmEditDeps,
  executeReviewFirmEdit,
} from "../../../src/public/operations/firm-edit-review.js";
import { nodeFilesystem } from "../../../src/public/operations/node-ports.js";
import type { OperationContext } from "../../../src/public/operations/runtime-types.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

const CAP = "A refund never exceeds the amount paid.";

function write(root: string, file: string, text: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
}

function requirement(
  root: string,
  id: string,
  statement: string,
  extra: { firm?: boolean; why?: string } = {},
): void {
  write(
    root,
    `.kb/requirements/${id}.md`,
    `---\nid: ${id}\ntitle: ${statement}\nstatus: open\n${extra.firm === false ? "firmness: default\n" : "firmness: firm\n"}semantic_text: ${statement}\n---\n\n${statement}\n${extra.why === undefined ? "" : `\n## Context\n\n${extra.why}\n`}`,
  );
}

/** A workspace where `src/refund.ts` holds one symbol per requirement id. */
function workspace(others: string[], firmOthers = false): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "kibi-other-rules-result-"));
  roots.push(root);
  requirement(root, "REQ-refund-cap", CAP, {
    why: "A refund above the amount paid loses the shop money.",
  });
  const symbols = [
    ["capRefund", "REQ-refund-cap"],
    ...others.map((id, index) => [`rule${index}`, id] as const),
  ];
  for (const id of others)
    requirement(root, id, `The rule ${id} applies to a refund.`, {
      firm: firmOthers,
      why: `The rule ${id} is there so that refunds can be traced to their order.`,
    });
  write(
    root,
    ".kb/symbols.yaml",
    `symbols:\n${symbols
      .map(
        ([title, id]) =>
          `  - id: SYM-${title}\n    title: ${title}\n    sourceFile: src/refund.ts\n    relationships:\n      - type: implements\n        target: ${id}\n`,
      )
      .join("")}`,
  );
  write(root, "src/refund.ts", "export function capRefund() {}\n");
  return root;
}

function context(root: string, extra: Record<string, unknown>) {
  return {
    workspaceRoot: root,
    signal: new AbortController().signal,
    clock: () => new Date("2026-12-02T00:00:00Z"),
    fs: nodeFilesystem,
    prolog: {
      query: async () => ({ success: true, bindings: {} }),
      nextSolution: async () => null,
      save: async () => ({ success: true, bindings: {} }),
      ...extra,
    },
  } as unknown as OperationContext;
}

async function lookup(root: string, id: string) {
  const rows = [
    {
      id,
      type: "req",
      title: CAP,
      status: "open",
      firmness: "firm",
    },
  ];
  const result = await executeQuery(
    { type: "req", id },
    context(root, {
      queryEntities: async () => ({ entities: rows, count: rows.length }),
    }),
  );
  return {
    text: result.content.map((part) => part.text).join("\n"),
    data: result.structuredContent as unknown as {
      otherRules?: Array<{ id: string; reason?: string; statement: string }>;
      nextActions?: Array<{ operation: string; reason: string }>;
    },
  };
}

async function search(root: string) {
  const entities = [
    { id: "REQ-refund-cap", type: "req", title: CAP, status: "open" },
  ];
  const result = await executeSearch(
    { query: "refund never exceeds the amount paid" },
    context(root, {
      searchEntities: async (input: { offset: number; limit: number }) => ({
        entities: entities.slice(input.offset, input.offset + input.limit),
        count: entities.length,
      }),
    }),
  );
  return {
    text: result.content.map((part) => part.text).join("\n"),
    data: result.structuredContent as unknown as {
      otherRules?: Array<{ id: string }>;
      nextActions?: Array<{
        operation: string;
        reason: string;
        input?: { requirementIds?: string[] };
      }>;
    },
  };
}

const QUESTION =
  "Ask the person one question that names every requirement here the change touches";

describe("kb_query beside a firm requirement", () => {
  test("lists the other current requirements on its code path with their reasons and asks one question", async () => {
    const root = workspace(["REQ-refund-audit", "REQ-refund-fee"]);
    const found = await lookup(root, "REQ-refund-cap");
    expect(found.data.otherRules?.map((rule) => rule.id)).toEqual([
      "REQ-refund-audit",
      "REQ-refund-fee",
    ]);
    expect(found.data.otherRules?.[0]?.reason).toBe(
      "The rule REQ-refund-audit is there so that refunds can be traced to their order",
    );
    expect(found.text).toContain(
      "Other current requirements on the same code path:",
    );
    expect(found.text).toContain(
      "- REQ-refund-audit: The rule REQ-refund-audit",
    );
    expect(found.data.nextActions).toHaveLength(1);
    expect(found.data.nextActions?.[0]?.operation).toBe("ask_person");
    expect(found.data.nextActions?.[0]?.reason).toContain(QUESTION);
    expect(found.data.nextActions?.[0]?.reason).toContain(
      "REQ-refund-audit, REQ-refund-fee",
    );
  });

  test("a firm requirement alone on its code path adds no section", async () => {
    const root = workspace([]);
    const found = await lookup(root, "REQ-refund-cap");
    expect(found.data.otherRules).toBeUndefined();
    expect(found.data.nextActions).toBeUndefined();
    expect(found.text).not.toContain("Other current requirements");
  });

  test("lists five at most", async () => {
    const root = workspace(
      Array.from({ length: 8 }, (_, index) => `REQ-refund-rule-${index}`),
    );
    const found = await lookup(root, "REQ-refund-cap");
    expect(found.data.otherRules).toHaveLength(5);
    expect(found.text.match(/^- REQ-refund-rule-/gm)).toHaveLength(5);
  });

  test("keeps the listing inside its character budget", async () => {
    const root = workspace(["REQ-refund-audit", "REQ-refund-fee"]);
    const long = "word ".repeat(120).trim();
    requirement(root, "REQ-refund-audit", long, { why: `${long}.` });
    const found = await lookup(root, "REQ-refund-cap");
    const rows = found.text
      .split("\n")
      .filter((line) => line.startsWith("- REQ-refund-"));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.join("\n").length).toBeLessThanOrEqual(1500);
    for (const row of rows) expect(row.length).toBeLessThan(450);
  });
});

describe("kb_query beside a firm requirement whose code reads a setting", () => {
  test("lists a requirement linked only to the setting, with source setting, ahead of unrelated rules of the file", async () => {
    const root = workspace(["REQ-refund-audit"]);
    requirement(
      root,
      "REQ-export-rows",
      "An export holds at most the maximum number of rows.",
      { firm: false, why: "Large exports time out the worker." },
    );
    write(
      root,
      "src/refund.ts",
      "export function capRefund(order) {\n  return order.paid;\n}\nexport function auditRefund(rows) {\n  return rows.slice(0, config.maxExportRows);\n}\n",
    );
    write(
      root,
      "src/exports.config.ts",
      "export const exportLimits = {\n  maxExportRows: 1000,\n};\n",
    );
    write(
      root,
      ".kb/symbols.yaml",
      [
        "symbols:",
        "  - id: SYM-capRefund\n    title: capRefund\n    sourceFile: src/refund.ts\n    sourceLine: 1\n    sourceEndLine: 3\n    relationships:\n      - type: implements\n        target: REQ-refund-cap",
        "  - id: SYM-rule0\n    title: rule0\n    sourceFile: src/refund.ts\n    sourceLine: 4\n    sourceEndLine: 6\n    relationships:\n      - type: implements\n        target: REQ-refund-audit",
        "  - id: SYM-exportLimits\n    title: exportLimits\n    sourceFile: src/exports.config.ts\n    sourceLine: 1\n    sourceEndLine: 3\n    relationships:\n      - type: implements\n        target: REQ-export-rows",
        "",
      ].join("\n"),
    );
    const found = await lookup(root, "REQ-refund-cap");
    const rules = found.data.otherRules as unknown as Array<{
      id: string;
      via: { kind: string; symbol: string };
    }>;
    expect(rules.map((rule) => rule.id)).toEqual([
      "REQ-refund-audit",
      "REQ-export-rows",
    ]);
    expect(rules[1]?.via).toMatchObject({
      kind: "setting",
      symbol: "maxExportRows",
    });
    expect(found.text).toContain("setting read: maxExportRows");
  });
});

describe("kb_search beside a firm first result", () => {
  test("lists the other requirements on its code path and asks one question", async () => {
    const root = workspace(["REQ-refund-audit"]);
    const found = await search(root);
    expect(found.data.otherRules?.map((rule) => rule.id)).toEqual([
      "REQ-refund-audit",
    ]);
    expect(found.text).toContain(
      "Other current requirements on the same code path:",
    );
    const ask = found.data.nextActions?.find(
      (action) => action.operation === "ask_person",
    );
    expect(ask?.reason).toContain(QUESTION);
  });

  test("the question leaves the other rules' ids to requirementIds and loses nothing", async () => {
    const root = workspace(["REQ-refund-audit", "REQ-refund-fee"]);
    const found = await search(root);
    const asks = (found.data.nextActions ?? []).filter(
      (action) => action.operation === "ask_person",
    );
    expect(asks).toHaveLength(1);
    const ids = asks[0]?.input?.requirementIds ?? [];
    expect(ids).toEqual([
      "REQ-refund-cap",
      "REQ-refund-audit",
      "REQ-refund-fee",
    ]);
    expect(asks[0]?.reason).not.toContain("REQ-refund-audit");
    // The full sentence is rebuilt from what the result still shows: the ids
    // after the firm requirement, which `otherRules` lists as well.
    const rest = ids.slice(1);
    const otherRules = found.data.otherRules;
    if (!otherRules) throw new Error("expected otherRules");
    expect(rest).toEqual(otherRules.map((rule) => rule.id));
    expect(
      asks[0]?.reason.replace(
        "(the rest of requirementIds)",
        `(${rest.join(", ")})`,
      ),
    ).toBe(otherRulesQuestion(rest.map((id) => ({ id }) as never)));
  });

  test("a firm first result with no others adds no section", async () => {
    const root = workspace([]);
    const found = await search(root);
    expect(found.data.otherRules).toBeUndefined();
    expect(found.text).not.toContain("Other current requirements");
    expect(
      (found.data.nextActions ?? []).some(
        (action) => action.operation === "ask_person",
      ),
    ).toBe(false);
  });

  test("a first result that is not firm adds no section", async () => {
    const root = workspace(["REQ-refund-audit"]);
    requirement(root, "REQ-refund-cap", CAP, { firm: false });
    const found = await search(root);
    expect(found.data.otherRules).toBeUndefined();
  });
});

describe("kb_review_firm_edit beside a firm requirement", () => {
  const deps = (): ReviewFirmEditDeps => ({
    symbolsOf: async () => [
      {
        id: "SYM-capRefund",
        name: "capRefund",
        kind: "function",
        role: "behavioral",
        location: { file: "src/refund.ts", startLine: 1, endLine: 1 },
        hunkRanges: [],
        reqLinks: ["REQ-refund-cap"],
      },
    ],
    readStaged: () => undefined,
    indexedSymbols: () => [],
    headKnowledge: () => [],
    readHead: () => undefined,
    changedGate: async () => ({
      exitCode: 0,
      stdout: JSON.stringify({ structuredContent: { messages: [] } }),
    }),
    now: () => new Date("2026-12-02T00:00:00.000Z"),
  });

  async function review(root: string) {
    const result = await executeReviewFirmEdit(
      {
        reviews: [
          {
            requirementId: "REQ-refund-cap",
            sourceFile: "src/refund.ts",
            symbol: "capRefund",
            verdict: "keeps",
            note: "Still capped.",
            statementVersion: firmEditStatementVersion(CAP),
          },
        ],
        dryRun: true,
      },
      { workspaceRoot: root } as OperationContext,
      deps(),
    );
    return {
      text: result.content.map((part) => part.text).join("\n"),
      data: result.structuredContent as {
        otherRules?: Array<{ id: string }>;
        nextActions?: Array<{ operation: string; reason: string }>;
      },
    };
  }

  test("lists the other requirements on the reviewed code path and asks one question", async () => {
    const root = workspace(["REQ-refund-audit"]);
    const found = await review(root);
    expect(found.data.otherRules?.map((rule) => rule.id)).toEqual([
      "REQ-refund-audit",
    ]);
    expect(found.text).toContain("- REQ-refund-audit:");
    expect(found.data.nextActions?.[0]?.reason).toContain(QUESTION);
  });

  test("puts the ask for a missing reason before the question to the person", async () => {
    const root = workspace(["REQ-refund-audit"]);
    requirement(root, "REQ-refund-cap", CAP);
    const found = await review(root);
    expect(found.text).toStartWith("No reason is recorded for REQ-refund-cap.");
    expect(found.data.nextActions?.map((action) => action.operation)).toEqual([
      "kb_upsert",
      "ask_person",
    ]);
  });

  test("adds no section when nothing else is on the code path", async () => {
    const root = workspace([]);
    const found = await review(root);
    expect(found.data.otherRules).toBeUndefined();
    expect(found.data.nextActions).toBeUndefined();
    expect(found.text).not.toContain("Other current requirements");
  });
});
