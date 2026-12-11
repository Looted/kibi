import { describe, expect, test } from "bun:test";
import { buildBaseTools } from "../../../packages/mcp/src/tools-config";
import { REQUIRED_KIBI_TOOLS } from "../runtime/mcp-broker";
import {
  routedOperationName,
  scoredOperationName,
} from "../runtime/mcp-tool-names";

describe("broker tool list", () => {
  test("advertises exactly the MCP server's default full tool list, in its order", () => {
    const serverTools = buildBaseTools(new Set()).map(({ name }) => name);

    expect<readonly string[]>([...REQUIRED_KIBI_TOOLS]).toEqual(serverTools);
  });

  test("includes the tools the skills teach for recording and firm-edit receipts", () => {
    expect(REQUIRED_KIBI_TOOLS).toContain("kb_record");
    expect(REQUIRED_KIBI_TOOLS).toContain("kb_review_firm_edit");
    expect(REQUIRED_KIBI_TOOLS).toContain("kb_find_gaps");
  });
});

describe("scored operation names", () => {
  test("a committed kb_record is scored as the kb_upsert write it performs", () => {
    expect(scoredOperationName("kb_record", { statement: "x must y" })).toBe(
      "kb_upsert",
    );
    expect(scoredOperationName("kb_record", { dryRun: false })).toBe(
      "kb_upsert",
    );
  });

  test("a kb_record dry run writes nothing and keeps its own name", () => {
    expect(scoredOperationName("kb_record", { dryRun: true })).toBe(
      "kb_record",
    );
  });

  test("a firm-edit review is a receipt, not a knowledge base write", () => {
    expect(scoredOperationName("kb_review_firm_edit", {})).toBe(
      "kb_review_firm_edit",
    );
  });

  test("every other call scores as the server routes it", () => {
    for (const [tool, args] of [
      ["kb_upsert", { dryRun: true }],
      ["kb_upsert", {}],
      ["kb_model", { mode: "analyze" }],
      ["kb_skills", { action: "load" }],
      ["kb_check", {}],
    ] as const) {
      expect(scoredOperationName(tool, args)).toBe(
        routedOperationName(tool, args),
      );
    }
  });

  test("the usage log name stays the routed name, so receipts reconcile", () => {
    expect(routedOperationName("kb_record", { statement: "x" })).toBe(
      "kb_record",
    );
  });
});
