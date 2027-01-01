import { afterEach, describe, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * The titles and ids Kibi derives, through the built CLI: a title is a whole
 * phrase of the statement, never cut with an ellipsis, and a modeled
 * requirement is named from its words.
 */

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

const LONG =
  "The export job must write one report file for each tenant of the workspace, which the nightly run then uploads to the shared archive.";
const SHORT =
  "The export job must write one report file for each tenant of the workspace";

function data(ws: ConsumerWorkspace, operation: string, input: Json): Json {
  const result = ws.json([operation], input) as {
    status: string;
    data: Json;
    error?: Json;
  };
  expect(result.status, JSON.stringify(result.error ?? result.data)).toBe(
    "success",
  );
  return result.data;
}

describe("derived titles and ids", () => {
  test("a long statement is titled with a whole phrase by record and supersede", () => {
    const ws = createConsumerWorkspace("kibi-titles-");
    workspace = ws;
    ws.write("src/export.ts", "export function exportReport(): void {}\n");
    ws.git("add", "-A");
    ws.git("commit", "-q", "-m", "fixture");
    ws.sync();
    const recorded = data(ws, "record", {
      statement: LONG,
      why: "Auditors ask for the figures of one tenant at a time.",
      saidBy: "agent",
      code: [{ file: "src/export.ts", symbol: "exportReport" }],
    });
    const id = String(recorded.id);
    const titleOf = (entity: string) =>
      String(
        (data(ws, "query", { type: "req", id: entity }).entities as Json[])[0]
          ?.title,
      );
    expect(titleOf(id)).toBe(SHORT);
    const input = {
      from: id,
      to: "REQ-export-report-per-tenant",
      statement: LONG.replace("nightly", "weekly"),
      why: "The archive is read once a week, so a nightly upload was wasted work for everyone.",
      origin: { kind: "agent" },
    };
    const preview = data(ws, "supersede", input);
    data(ws, "supersede", {
      ...input,
      approvedPlanHash: preview.planHash,
    });
    expect(titleOf("REQ-export-report-per-tenant")).toBe(SHORT);
  }, 300_000);

  test("kb_record takes the title the caller passes and names the id from it", () => {
    const ws = createConsumerWorkspace("kibi-titles-passed-");
    workspace = ws;
    ws.write("src/export.ts", "export function exportReport(): void {}\n");
    ws.git("add", "-A");
    ws.git("commit", "-q", "-m", "fixture");
    ws.sync();
    const recorded = data(ws, "record", {
      statement: LONG,
      title: "  One export report per tenant ",
      why: "Auditors ask for the figures of one tenant at a time.",
      saidBy: "agent",
      code: [{ file: "src/export.ts", symbol: "exportReport" }],
    });
    expect(recorded.id).toBe("REQ-one-export-report-per-tenant");
    const [entity] = data(ws, "query", {
      type: "req",
      id: String(recorded.id),
    }).entities as Json[];
    expect(entity?.title).toBe("One export report per tenant");
  }, 300_000);

  test("kb_model names a requirement from the statement when no id is passed", () => {
    const ws = createConsumerWorkspace("kibi-model-id-");
    workspace = ws;
    const modeled = data(ws, "model", {
      mode: "requirement",
      text: "Orders must be kept at most 7 days.",
      source: "docs/r.md",
      subjectKey: "order.retention",
      propertyKey: "max_days",
      operator: "lte",
      value: 7,
    });
    const steps = modeled.applyPlan as Array<{
      id: string;
      type: string;
      properties: Json;
    }>;
    const requirement = steps.find((step) => step.type === "req");
    expect(requirement?.id).toBe("REQ-orders-kept-most-7-days");
    expect(requirement?.properties.title).toBe(
      "Orders must be kept at most 7 days",
    );
    for (const step of steps.filter((entry) => entry.type === "fact"))
      expect(String(step.properties.title)).not.toMatch(/ = | <= |clause \d/);
  }, 300_000);
});
