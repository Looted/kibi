import { afterEach, describe, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * The fact ids kb_model mints, through the built CLI: values that differ only
 * in symbols are different facts and never share one id.
 */

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

function factId(ws: ConsumerWorkspace, value: string): string {
  const result = ws.json(["model"], {
    mode: "requirement",
    text: "The search box must accept the operator.",
    source: "docs/r.md",
    subjectKey: "search.box",
    propertyKey: "operator",
    operator: "eq",
    value,
  }) as { status: string; data: { applyPlan: Json[] }; error?: Json };
  expect(result.status, JSON.stringify(result.error ?? result.data)).toBe(
    "success",
  );
  const property = result.data.applyPlan.find((step) =>
    String(step.id).startsWith("FACT-PROP-"),
  );
  return String(property?.id);
}

describe("fact ids of symbol values", () => {
  test("kb_model gives values that differ only in symbols their own ids", () => {
    const ws = createConsumerWorkspace("kibi-value-ids-");
    workspace = ws;
    const ids = ["a+b", "a*b", "^^", "**"].map((value) => factId(ws, value));
    for (const id of ids) expect(id).toMatch(/^FACT-PROP-[0-9A-F]{16}$/);
    expect(new Set(ids).size).toBe(ids.length);
    expect(factId(ws, "a+b")).toBe(ids[0] as string);
  }, 300_000);
});
