import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import type { EntitySummary, IndexedSymbol } from "../src/knowledge-index";
import {
  MAX_OTHER_RULES,
  MAX_OTHER_RULES_CHARS,
  describeOtherRules,
  otherRuleLine,
  otherRulesOnCodePath,
} from "../src/read-context";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    fs.rmSync(root, { recursive: true, force: true });
});

function workspace(files: Record<string, string> = {}): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-other-rules-"));
  roots.push(root);
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
  return root;
}

function symbol(
  title: string,
  ids: string[],
  extra: Partial<IndexedSymbol> = {},
): IndexedSymbol {
  return {
    id: `SYM-${title}`,
    title,
    implements: ids,
    coveredBy: [],
    executableFor: [],
    ...extra,
  };
}

const RECORDS: Record<string, EntitySummary> = {
  "REQ-refund-cap": {
    id: "REQ-refund-cap",
    title: "A refund never exceeds the amount paid",
    status: "open",
    firmness: "firm",
    statement: "A refund never exceeds the amount paid.",
  },
  "REQ-refund-audit": {
    id: "REQ-refund-audit",
    title: "Every refund is audited",
    status: "open",
    statement: "Every refund is written to the audit log.",
    why: {
      recorded: true,
      text: "Finance reconciles refunds monthly. The log is there so that a refund can be traced to its order.",
      from: "rationale",
    },
  },
  "REQ-export-format": {
    id: "REQ-export-format",
    title: "Exports are CSV",
    status: "open",
    statement: "Exports are written as CSV.",
  },
  "REQ-refund-window": {
    id: "REQ-refund-window",
    title: "Refund window in days",
    status: "open",
    statement: "A refund is accepted only within the refund window in days.",
  },
  "REQ-export-rows": {
    id: "REQ-export-rows",
    title: "Export rows are limited",
    status: "open",
    statement: "An export holds at most the maximum number of rows.",
  },
  "REQ-old": { id: "REQ-old", title: "Old rule", status: "superseded" },
  "REQ-replaced": {
    id: "REQ-replaced",
    title: "Replaced rule",
    status: "closed",
    supersededBy: "REQ-refund-audit",
  },
};

const summarize = (id: string): EntitySummary =>
  RECORDS[id] ?? {
    id,
    title: `Rule ${id}`,
    status: "open",
    statement: `Rule ${id} holds.`,
  };

describe("otherRulesOnCodePath", () => {
  test("lists the current requirements of the firm one's file, with the reason, and leaves out retired ones and itself", () => {
    const root = workspace();
    const rules = otherRulesOnCodePath({
      workspaceRoot: root,
      requirementIds: ["REQ-refund-cap"],
      files: {
        "src/refund.ts": [
          symbol("capRefund", ["REQ-refund-cap"]),
          symbol("auditRefund", ["REQ-refund-audit", "REQ-old"]),
          symbol("oldRule", ["REQ-replaced"]),
        ],
        "src/export.ts": [symbol("writeExport", ["REQ-export-format"])],
      },
      summarize,
    });
    expect(rules.map((rule) => rule.id)).toEqual(["REQ-refund-audit"]);
    expect(rules[0]).toMatchObject({
      statement: "Every refund is written to the audit log.",
      reason: "The log is there so that a refund can be traced to its order",
      via: { kind: "same_file", symbol: "auditRefund", file: "src/refund.ts" },
    });
    expect(describeOtherRules(rules)).toContain(
      "- REQ-refund-audit: Every refund is written to the audit log.; why: The log is there so that a refund can be traced to its order (same file as auditRefund (src/refund.ts))",
    );
    expect(describeOtherRules(rules)).toContain(
      "Ask the person one question that names every requirement here the change touches (REQ-refund-audit)",
    );
  });

  test("a firm requirement with no others on its path lists nothing", () => {
    const root = workspace();
    expect(
      otherRulesOnCodePath({
        workspaceRoot: root,
        requirementIds: ["REQ-refund-cap"],
        files: {
          "src/refund.ts": [symbol("capRefund", ["REQ-refund-cap"])],
          "src/export.ts": [symbol("writeExport", ["REQ-export-format"])],
        },
        summarize,
      }),
    ).toEqual([]);
    expect(describeOtherRules([])).toBe("");
  });

  test("reaches the requirements of a symbol the firm one's code calls, and the setting it reads", () => {
    const root = workspace({
      "src/refund.ts":
        "export function capRefund(order) {\n  return recordAudit(order);\n}\n",
      "src/audit.ts": "export function recordAudit(order) {}\n",
    });
    const rules = otherRulesOnCodePath({
      workspaceRoot: root,
      requirementIds: ["REQ-refund-cap"],
      files: {
        "src/refund.ts": [
          symbol("capRefund", ["REQ-refund-cap"], { line: 1, endLine: 3 }),
        ],
        "src/audit.ts": [symbol("recordAudit", ["REQ-refund-audit"])],
      },
      summarize,
    });
    expect(rules).toHaveLength(1);
    expect(rules[0]?.via).toEqual({
      kind: "call",
      symbol: "recordAudit",
      file: "src/audit.ts",
    });
    expect(otherRuleLine(rules[0] as never)).toContain(
      "(called: recordAudit (src/audit.ts))",
    );
  });

  test("a call outside the firm requirement's lines is not on its path", () => {
    const root = workspace({
      "src/refund.ts":
        "export function capRefund(order) {\n  return order.paid;\n}\nexport function other(order) {\n  return recordAudit(order);\n}\n",
      "src/audit.ts": "export function recordAudit(order) {}\n",
    });
    expect(
      otherRulesOnCodePath({
        workspaceRoot: root,
        requirementIds: ["REQ-refund-cap"],
        files: {
          "src/refund.ts": [
            symbol("capRefund", ["REQ-refund-cap"], { line: 1, endLine: 3 }),
          ],
          "src/audit.ts": [symbol("recordAudit", ["REQ-refund-audit"])],
        },
        summarize,
      }),
    ).toEqual([]);
  });

  test("lists at most five, firm ones before the rest", () => {
    const root = workspace();
    const ids = Array.from({ length: 8 }, (_, i) => `REQ-extra-${i}`);
    const firmed = (id: string): EntitySummary =>
      id === "REQ-extra-7"
        ? { ...summarize(id), firmness: "firm" }
        : summarize(id);
    const rules = otherRulesOnCodePath({
      workspaceRoot: root,
      requirementIds: ["REQ-refund-cap"],
      files: {
        "src/refund.ts": [
          symbol("capRefund", ["REQ-refund-cap"]),
          ...ids.map((id, i) => symbol(`rule${i}`, [id])),
        ],
      },
      summarize: firmed,
    });
    expect(rules).toHaveLength(MAX_OTHER_RULES);
    expect(rules[0]?.id).toBe("REQ-extra-7");
    expect(rules.map((rule) => rule.id).slice(1)).toEqual([
      "REQ-extra-0",
      "REQ-extra-1",
      "REQ-extra-2",
      "REQ-extra-3",
    ]);
  });

  test("stays within the character budget: long rows lose their reason, then the list ends", () => {
    const root = workspace();
    const long = "word ".repeat(80).trim();
    const heavy = (id: string): EntitySummary => ({
      id,
      title: id,
      status: "open",
      statement: long,
      why: { recorded: true, text: `${long}.`, from: "rationale" },
    });
    const rules = otherRulesOnCodePath({
      workspaceRoot: root,
      requirementIds: ["REQ-refund-cap"],
      files: {
        "src/refund.ts": [
          symbol("capRefund", ["REQ-refund-cap"]),
          ...Array.from({ length: 5 }, (_, i) =>
            symbol(`rule${i}`, [`REQ-long-${"x".repeat(200)}-${i}`]),
          ),
        ],
      },
      summarize: heavy,
    });
    const text = describeOtherRules(rules);
    const rows = rules.map(otherRuleLine).join("\n");
    expect(rules.length).toBeGreaterThan(0);
    expect(rules.length).toBeLessThan(5);
    expect(rows.length).toBeLessThanOrEqual(MAX_OTHER_RULES_CHARS);
    expect(text).toContain(rows);
    for (const rule of rules) {
      expect(rule.statement.length).toBeLessThanOrEqual(110);
      expect((rule.reason ?? "").length).toBeLessThanOrEqual(130);
    }
  });

  test("a requirement with no recorded reason says so", () => {
    const root = workspace();
    const [rule] = otherRulesOnCodePath({
      workspaceRoot: root,
      requirementIds: ["REQ-refund-cap"],
      files: {
        "src/refund.ts": [
          symbol("capRefund", ["REQ-refund-cap"]),
          symbol("writeExport", ["REQ-export-format"]),
        ],
      },
      summarize,
    });
    expect(rule?.reason).toBeUndefined();
    expect(otherRuleLine(rule as never)).toContain("why: no reason recorded");
  });

  describe("through a setting the code reads", () => {
    const USE_CASE = [
      "export function capRefund(order) {",
      "  return Math.min(order.paid, order.asked) && order.age <= config.refundWindowDays;",
      "}",
      "export function auditRefund(order) {}",
      "export function buildExport(rows) {",
      "  return rows.slice(0, config.maxExportRows);",
      "}",
      "",
    ].join("\n");
    const files = {
      "src/refunds.ts": [
        symbol("capRefund", ["REQ-refund-cap"], { line: 1, endLine: 3 }),
        symbol("auditRefund", ["REQ-refund-audit"], { line: 4, endLine: 4 }),
        symbol("buildExport", ["REQ-export-format"], { line: 5, endLine: 7 }),
      ],
      "src/refunds.config.ts": [
        symbol("refundLimits", ["REQ-refund-window"], { line: 1, endLine: 3 }),
      ],
      "src/exports.config.ts": [
        symbol("exportLimits", ["REQ-export-rows"], { line: 1, endLine: 3 }),
      ],
    };
    const root = () =>
      workspace({
        "src/refunds.ts": USE_CASE,
        "src/refunds.config.ts":
          "export const refundLimits = {\n  refundWindowDays: 30,\n};\n",
        "src/exports.config.ts":
          "export const exportLimits = {\n  maxExportRows: 1000,\n};\n",
      });

    test("lists a requirement linked only to a setting, ranked before unrelated rules of the file when the firm requirement's own function reads it", () => {
      const rules = otherRulesOnCodePath({
        workspaceRoot: root(),
        requirementIds: ["REQ-refund-cap"],
        files,
        summarize,
      });
      expect(rules.map((rule) => rule.id)).toEqual([
        "REQ-refund-window",
        "REQ-export-format",
        "REQ-refund-audit",
        "REQ-export-rows",
      ]);
      expect(rules[0]?.via).toEqual({
        kind: "setting",
        symbol: "refundWindowDays",
        file: "src/refunds.config.ts",
      });
      // Read by another function of the same file: still on the path, but last.
      expect(rules[3]?.via).toEqual({
        kind: "setting",
        symbol: "maxExportRows",
        file: "src/exports.config.ts",
      });
      expect(otherRuleLine(rules[3] as never)).toContain("setting read");
    });

    test("keeps the cap of five", () => {
      const extra = Array.from({ length: 6 }, (_, i) =>
        symbol(`rule${i}`, [`REQ-extra-${i}`]),
      );
      const rules = otherRulesOnCodePath({
        workspaceRoot: root(),
        requirementIds: ["REQ-refund-cap"],
        files: {
          ...files,
          "src/refunds.ts": [...files["src/refunds.ts"], ...extra],
        },
        summarize,
      });
      expect(rules).toHaveLength(MAX_OTHER_RULES);
      expect(rules[0]?.id).toBe("REQ-refund-window");
    });
  });
});
