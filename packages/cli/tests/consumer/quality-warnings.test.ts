import { afterEach, describe, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * The write-time quality warnings through the built CLI. Each write below is
 * applied: a warning advises and never refuses.
 */

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

function warnings(ws: ConsumerWorkspace, input: Json): string[] {
  const result = ws.json(["upsert"], input) as {
    status: string;
    data: { warnings?: string[] };
    error?: Json;
  };
  expect(result.status, JSON.stringify(result.error)).toBe("success");
  return result.data.warnings ?? [];
}

const requirement = (id: string, title: string, statement: string): Json => ({
  type: "req",
  id,
  properties: { title, status: "open", semantic_text: statement },
  document: {
    body: `${statement}\n\n## Context\n\nThe on-call team asked for this after a night without any export.\n`,
  },
});

const of = (all: string[], kind: string) =>
  all.filter((warning) => warning.startsWith(`${kind}:`));

describe("write-time quality warnings", () => {
  test("a cut title, a bundled statement, a near duplicate and a shared test are warned on and written", () => {
    const ws = createConsumerWorkspace("kibi-quality-");
    workspace = ws;
    const first = warnings(
      ws,
      requirement(
        "REQ-export-nightly",
        "The export job must run…",
        "The export job must run nightly.",
      ),
    );
    expect(of(first, "title-cut")).toHaveLength(1);
    expect(of(first, "similar-requirements")).toEqual([]);

    const bundled = warnings(
      ws,
      requirement(
        "REQ-export-rules",
        "Export job rules",
        "The export job must run nightly, must never skip a tenant, must always write a report and must stop on errors.",
      ),
    );
    expect(of(bundled, "requirement-bundled")).toHaveLength(1);
    expect(of(bundled, "similar-requirements")[0]).toContain(
      "REQ-export-nightly (The export job must run…)",
    );

    warnings(ws, {
      type: "test",
      id: "TEST-export",
      properties: { title: "The export runs", status: "pending" },
      document: {
        body: "Runs the nightly export once and reads its report.\n",
      },
    });
    for (const name of ["a", "b"])
      warnings(
        ws,
        requirement(
          `REQ-export-${name}`,
          `Export rule ${name}`,
          `The export job must keep report ${name} for a week.`,
        ),
      );
    const shared: string[] = [];
    for (const id of [
      "REQ-export-nightly",
      "REQ-export-rules",
      "REQ-export-a",
      "REQ-export-b",
    ])
      shared.push(
        ...warnings(ws, {
          type: "req",
          id,
          properties: {},
          relationships: [{ type: "verified_by", from: id, to: "TEST-export" }],
        }),
      );
    expect(of(shared, "linked-to-many-requirements")).toEqual([
      expect.stringContaining(
        "TEST-export is linked to 4 current requirements",
      ),
    ]);

    const fact = warnings(ws, {
      type: "fact",
      id: "FACT-export-note",
      properties: {
        title: "Export retention = 7",
        status: "active",
        fact_kind: "observation",
      },
      document: {
        body: "Reports are kept for seven days by the export job.\n",
      },
    });
    expect(of(fact, "fact-title-key-shaped")).toHaveLength(1);
  }, 300_000);
});
