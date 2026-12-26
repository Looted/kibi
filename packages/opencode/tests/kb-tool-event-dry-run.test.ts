import { describe, expect, it } from "bun:test";
import {
  createKbFreshnessEvidenceStore,
  evaluateKbFreshness,
} from "../src/kb-freshness-state.js";
import {
  type KibiEventEnv,
  handleKbToolEvent,
  kibiToolName,
} from "../src/smart-enforcement-events.js";

function envRecording(tools: string[]): KibiEventEnv {
  return {
    input: { worktree: "/repo", sessionId: "s1" },
    rootWorkContext: { branch: "main" },
    freshnessStore: {
      recordToolEvidence: (_scope: unknown, tool: string) => {
        tools.push(tool);
      },
    },
    log: { info: () => {}, warn: () => {} },
  } as unknown as KibiEventEnv;
}

describe("kb tool evidence", () => {
  it("records a dry-run upsert as validation, not a KB mutation", () => {
    const tools: string[] = [];
    const env = envRecording(tools);
    handleKbToolEvent(
      env,
      {
        type: "tool.execute.after",
        properties: { tool: "kb_upsert", args: { dryRun: true } },
      } as never,
      "s1",
    );
    handleKbToolEvent(
      env,
      {
        type: "tool.execute.after",
        properties: { tool: "kb_upsert", args: { id: "REQ-x" } },
      } as never,
      "s1",
    );
    expect(tools).toEqual(["kb_validate_upsert", "kb_upsert"]);
  });

  it("records kb_record as the requirement write it is, and its dry run as validation", () => {
    const tools: string[] = [];
    const env = envRecording(tools);
    for (const args of [{ statement: "s", saidBy: "user" }, { dryRun: true }])
      handleKbToolEvent(
        env,
        {
          type: "tool.execute.after",
          properties: { tool: "kibi_kb_record", args },
        } as never,
        "s1",
      );
    handleKbToolEvent(
      env,
      {
        type: "tool.execute.after",
        properties: { tool: "kibi_kb_record" },
      } as never,
      "s1",
    );
    expect(tools).toEqual(["kb_record", "kb_validate_upsert", "kb_record"]);
  });

  it("records Kibi MCP tools under their server-prefixed host names", () => {
    const tools: string[] = [];
    const env = envRecording(tools);
    handleKbToolEvent(
      env,
      {
        type: "tool.execute.after",
        properties: { tool: "kibi_kb_upsert", args: { dryRun: true } },
      } as never,
      "s1",
    );
    handleKbToolEvent(
      env,
      {
        type: "tool.execute.after",
        properties: { tool: "kibi_kb_status", args: {} },
      } as never,
      "s1",
    );
    handleKbToolEvent(
      env,
      {
        type: "tool.execute.after",
        properties: { tool: "edit", args: {} },
      } as never,
      "s1",
    );
    expect(tools).toEqual(["kb_validate_upsert", "kb_status"]);
  });

  it("records a firm-edit review of files as the commit-gate check it ran", () => {
    const tools: string[] = [];
    const env = envRecording(tools);
    for (const args of [
      { reviews: [{ sourceFile: "src/a.ts" }] },
      { dryRun: true, reviews: [{ sourceFile: "src/a.ts" }] },
    ])
      handleKbToolEvent(
        env,
        {
          type: "tool.execute.after",
          properties: { tool: "kibi_kb_review_firm_edit", args },
        } as never,
        "s1",
      );
    expect(tools).toEqual(["kb_check", "kb_review_firm_edit"]);
  });

  it("does not count a kb_check of the index or a commit range as the check", () => {
    const freshnessStore = createKbFreshnessEvidenceStore();
    const env = {
      input: { worktree: "/repo", sessionId: "s1" },
      rootWorkContext: { branch: "main" },
      freshnessStore,
      log: { info: () => {}, warn: () => {} },
    } as unknown as KibiEventEnv;
    let scope: Parameters<typeof freshnessStore.getEvidence>[0] | undefined;
    const record = freshnessStore.recordToolEvidence.bind(freshnessStore);
    freshnessStore.recordToolEvidence = (used, tool, effect) => {
      scope = used;
      record(used, tool, effect);
    };
    const run = (tool: string, args: Record<string, unknown>) => {
      handleKbToolEvent(
        env,
        { type: "tool.execute.after", properties: { tool, args } } as never,
        "s1",
      );
      return evaluateKbFreshness(
        freshnessStore.getEvidence(scope as NonNullable<typeof scope>, [
          "src/a.ts",
        ]),
      );
    };

    run("kibi_kb_upsert", { id: "REQ-x" });
    for (const args of [
      { changed: true, base: "origin/develop" },
      { staged: true },
    ])
      expect(run("kibi_kb_check", args).missingEvidence).toEqual(["kbCheck"]);
    expect(run("kibi_kb_check", { changed: true }).state).toBe("updated");
  });

  it("maps host tool names to Kibi tool names", () => {
    expect(kibiToolName("kb_search")).toBe("kb_search");
    expect(kibiToolName("kibi_kb_search")).toBe("kb_search");
    expect(kibiToolName("my-kibi_kb_query")).toBe("kb_query");
    expect(kibiToolName("kibi_status")).toBeUndefined();
    expect(kibiToolName(undefined)).toBeUndefined();
  });
});
