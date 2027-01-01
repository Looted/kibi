import { afterEach, describe, expect, spyOn, test } from "bun:test";
import fs, { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { classifyDiagnosticError } from "../src/diagnostics-helpers.js";
import {
  appendUsageLogLine,
  deriveDiagnosticFields as derive,
  initializeDiagnosticMode,
  readMcpPackageVersion,
  routedBusinessArgs,
  routedOperationName,
} from "../src/diagnostics.js";

const restorers: (() => void)[] = [];
afterEach(() => {
  while (restorers.length > 0) restorers.pop()?.();
});

function setEnv(key: string, value: string | undefined): void {
  const previous = process.env[key];
  restorers.push(() => {
    if (previous === undefined) Reflect.deleteProperty(process.env, key);
    else process.env[key] = previous;
  });
  if (value === undefined) Reflect.deleteProperty(process.env, key);
  else process.env[key] = value;
}

describe("routed names never read inherited members", () => {
  test("unknown selectors keep the composite name and arguments", () => {
    for (const [tool, args] of [
      ["kb_model", { mode: "constructor" }],
      ["kb_model", { mode: "toString" }],
      ["kb_model", { mode: 1 }],
      ["kb_skills", { action: "hasOwnProperty" }],
      ["kb_skills", { action: ["list"] }],
    ] as const) {
      expect(routedOperationName(tool, args)).toBe(tool);
      expect(routedBusinessArgs(tool, args)).toBe(args);
    }
    expect(routedOperationName("kb_skills", { action: "read" })).toBe(
      "kb_skills_read",
    );
  });
});

describe("derived fields edges", () => {
  test("coverage rows that are not records are skipped", () => {
    const fields = derive("kb_coverage", {}, null, {
      structuredContent: {
        kibiProtocol: 1,
        data: {
          rows: [
            null,
            "x",
            { id: "REQ-1", proofGaps: ["stale_proof_receipt"] },
          ],
        },
      },
    });
    expect(fields.coverage_requirement_count).toBe(1);
    expect(fields.coverage_receipt_gaps).toStrictEqual([
      { requirementId: "REQ-1", testIds: [], codes: ["stale_proof_receipt"] },
    ]);
  });

  test("only the semantic advisor reads an advisor receipt", () => {
    const result = {
      structuredContent: {
        kibiProtocol: 1,
        data: {
          receipt: { logic_readiness: "ready", candidate_lane: "facts" },
        },
      },
    };
    const query = derive("kb_graph", {}, null, result);
    expect(query).not.toHaveProperty("semantic_logic_readiness");
    expect(query.result_summary).toBe("kb_graph completed");
    expect(derive("kb_semantic_advisor", {}, null, result).result_summary).toBe(
      "semantic advisor ready via facts",
    );
  });
});

describe("contradiction ids", () => {
  test("any run of spaces may separate the ids", () => {
    expect(
      classifyDiagnosticError(
        new Error(
          "Contradiction detected for requirement \t REQ-1: Conflicts with   REQ-2",
        ),
      ),
    ).toMatchObject({
      semantic_checked_req_id: "REQ-1",
      semantic_conflicting_req_ids: ["REQ-2"],
    });
  });
});

describe("usage log rows", () => {
  test("rows name the trimmed host and are appended as JSON lines", () => {
    const root = mkdtempSync(path.join(tmpdir(), "kibi-mcp-edges-"));
    restorers.push(() => rmSync(root, { recursive: true, force: true }));
    const log = path.join(root, "nested", "usage.log");
    setEnv("KIBI_WORKSPACE", root);
    setEnv("KIBI_MCP_DIAGNOSTIC_USAGE_LOG_PATH", log);
    setEnv("KIBI_MCP_HOST", "  cursor  ");
    restorers.push(() => initializeDiagnosticMode(false));
    initializeDiagnosticMode(true);
    appendUsageLogLine({ tool: "kb_query", note: "é" });
    appendUsageLogLine({ tool: "kb_search" });
    const rows = readFileSync(log, "utf8")
      .trimEnd()
      .split("\n")
      .map((line) => JSON.parse(line));
    expect(rows).toStrictEqual([
      {
        interface: "mcp",
        host: "cursor",
        package_version: readMcpPackageVersion(),
        workspace_root: root,
        tool: "kb_query",
        note: "é",
        run_kind: "normal",
      },
      {
        interface: "mcp",
        host: "cursor",
        package_version: readMcpPackageVersion(),
        workspace_root: root,
        tool: "kb_search",
        run_kind: "normal",
      },
    ]);
    setEnv("KIBI_MCP_HOST", "   ");
    initializeDiagnosticMode(true);
    appendUsageLogLine({ tool: "kb_status" });
    expect(
      JSON.parse(readFileSync(log, "utf8").trimEnd().split("\n")[2] ?? "").host,
    ).toBe("unknown");
  });

  test("go to a new run file once a long-lived server sat idle", () => {
    const root = mkdtempSync(path.join(tmpdir(), "kibi-mcp-edges-"));
    const folder = path.join(root, "runs");
    restorers.push(() => rmSync(root, { recursive: true, force: true }));
    setEnv("KIBI_WORKSPACE", root);
    setEnv("KIBI_DIAGNOSTIC_DIR", folder);
    setEnv("KIBI_MCP_DIAGNOSTIC_USAGE_LOG_PATH", undefined);
    setEnv("TMPDIR", root);
    restorers.push(() => initializeDiagnosticMode(false));
    initializeDiagnosticMode(true);
    // Opting in alone starts no run.
    expect(fs.existsSync(folder)).toBe(false);
    appendUsageLogLine({ tool: "kb_query" });
    const markers = path.join(
      root,
      `kibi-diagnostic-runs-${process.getuid?.()}`,
    );
    const [marker] = fs.readdirSync(markers);
    const used = new Date(Date.now() - 7 * 60 * 60 * 1000);
    fs.utimesSync(path.join(markers, marker as string), used, used);
    appendUsageLogLine({ tool: "kb_search" });
    const files = fs.readdirSync(folder);
    expect(files).toHaveLength(2);
    const rows = files.map((name) => {
      const row = JSON.parse(readFileSync(path.join(folder, name), "utf8"));
      expect(row.run_id).toBe(path.basename(name, ".log"));
      return row.tool;
    });
    expect(rows.sort()).toStrictEqual(["kb_query", "kb_search"]);
  });

  test("keep no copy of a secret the call's arguments held", () => {
    const root = mkdtempSync(path.join(tmpdir(), "kibi-mcp-edges-"));
    restorers.push(() => rmSync(root, { recursive: true, force: true }));
    const log = path.join(root, "usage.log");
    setEnv("KIBI_WORKSPACE", root);
    setEnv("KIBI_MCP_DIAGNOSTIC_USAGE_LOG_PATH", log);
    restorers.push(() => initializeDiagnosticMode(false));
    initializeDiagnosticMode(true);
    // Made here, so the file itself holds no secret.
    const value = ["Zx9v", "Q2wE77", "kLm4"].join("");
    const surplus = `use ${value} now`;
    appendUsageLogLine({
      tool: "kb_record",
      business_args: { api_key: value, surplus },
      error_message: surplus,
      note: `password=${value}`,
    });
    const row = JSON.parse(readFileSync(log, "utf8"));
    expect(row.note).toBe("<redacted>");
    expect(row.error_message).toBe("use <redacted> now");
    expect(row.business_args).toEqual({
      api_key: "<redacted>",
      surplus: "use <redacted> now",
    });
  });
});

describe("readMcpPackageVersion stops at the first package.json", () => {
  test("an unreadable nearest package.json is not skipped", () => {
    const original = fs.readFileSync;
    let reads = 0;
    const read = spyOn(fs, "readFileSync").mockImplementation(((
      ...args: Parameters<typeof fs.readFileSync>
    ) => {
      reads += 1;
      return reads === 1 ? "not json" : original(...args);
    }) as typeof fs.readFileSync);
    restorers.push(() => read.mockRestore());
    expect(readMcpPackageVersion()).toBeNull();
    expect(reads).toBe(1);
  });
});
