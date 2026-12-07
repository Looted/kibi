import { afterEach, describe, expect, mock, test } from "bun:test";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { PrologProcess } from "@getkibi/cli/prolog";
import { handleKbCheck } from "../../src/tools/check.js";

const tempDirs: string[] = [];
const originalWorkspace = process.env.KIBI_WORKSPACE;

function emptyFullQualityResult(goal: string) {
  if (goal.includes("kb_entity")) {
    // Bounded full-KB projection: id enumeration, then id-batched pages.
    return {
      success: true,
      bindings: { Results: "[]", Ids: "[]" },
    };
  }

  if (goal.includes("kb_query_entities")) {
    // Paged entity reads, such as the predicate-schema conformance fact scan.
    return {
      success: true,
      bindings: { Results: "[]", Count: "0" },
    };
  }

  if (goal.includes("kb_relationship")) {
    return {
      success: true,
      bindings: { Rels: "[]" },
    };
  }

  return undefined;
}

async function createWorkspace(): Promise<string> {
  const workspaceRoot = await fs.mkdtemp(
    path.join(os.tmpdir(), "kibi-mcp-check-error-"),
  );
  tempDirs.push(workspaceRoot);
  return workspaceRoot;
}

afterEach(async () => {
  if (originalWorkspace === undefined) {
    Reflect.deleteProperty(process.env, "KIBI_WORKSPACE");
  } else {
    process.env.KIBI_WORKSPACE = originalWorkspace;
  }

  await Promise.all(
    tempDirs
      .splice(0)
      .map((dir) => fs.rm(dir, { recursive: true, force: true })),
  );

  mock.restore();
});

describe("kb_check error and edge branches", () => {
  test("leftover invalid .kb/config.json cannot weaken canonical checks", async () => {
    const workspaceRoot = await createWorkspace();
    process.env.KIBI_WORKSPACE = workspaceRoot;

    await fs.mkdir(path.join(workspaceRoot, ".kb"), { recursive: true });
    await fs.writeFile(path.join(workspaceRoot, ".kb", "config.json"), "{oops");

    const query = mock(async (goal: string) => {
      const fullQualityResult = emptyFullQualityResult(goal);
      if (fullQualityResult !== undefined) {
        return fullQualityResult;
      }

      return {
        success: true,
        bindings: {
          JsonString: JSON.stringify({}),
        },
      };
    });

    const result = await handleKbCheck(
      { query, invalidateCache: () => {} } as unknown as PrologProcess,
      {},
    );

    expect(result.structuredContent?.count).toBe(0);
    // The rules, the symbol-granularity projections (symbols and their
    // links), the fact-pair count of domain-contradictions, the quality
    // scan and the symbol-debt projection each read the engine.
    expect(query).toHaveBeenCalledTimes(30);
  });

  test("returns early when all requested rules are invalid", async () => {
    const query = mock(async () => ({
      success: true,
      bindings: {
        JsonString: JSON.stringify({}),
      },
    }));

    const result = await handleKbCheck(
      { query, invalidateCache: () => {} } as unknown as PrologProcess,
      {
        rules: ["not-a-rule"],
      },
    );

    expect(result.content[0]?.text).toBe(
      "No violations found\nEvaluated no rules.",
    );
    expect(result.structuredContent).toMatchObject({
      violations: [],
      count: 0,
      evaluated: { rules: [] },
      diagnostics: [],
      migrationPlan: { version: "kibi.migration-plan.v2" },
    });
  });

  test("wraps aggregated query failures", async () => {
    const query = mock(async () => ({
      success: false,
      bindings: {},
      error: "aggregated boom",
    }));

    await expect(
      handleKbCheck(
        { query, invalidateCache: () => {} } as unknown as PrologProcess,
        {
          rules: ["required-fields"],
        },
      ),
    ).rejects.toThrow(
      "Check execution failed: Aggregated checks query failed: aggregated boom",
    );
  });

  test("wraps missing JsonString bindings as parse failures", async () => {
    const query = mock(async () => ({
      success: true,
      bindings: {},
    }));

    await expect(
      handleKbCheck(
        { query, invalidateCache: () => {} } as unknown as PrologProcess,
        {
          rules: ["required-fields"],
        },
      ),
    ).rejects.toThrow(
      "Check execution failed: Failed to parse violations JSON: No JSON string in binding",
    );
  });
});
