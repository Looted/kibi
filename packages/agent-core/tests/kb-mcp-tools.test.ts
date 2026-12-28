import { describe, expect, test } from "bun:test";

import { SHELL_TOOL_NAMES } from "../src/bash-command";
import {
  KIBI_WORKSPACE_ARGUMENT,
  canonicalKbToolName,
  effectiveKbOperation,
  extractKbMcpToolCall,
  extractKbMcpToolName,
  hostKbOperation,
  isKibiMcpToolName,
  kbCallEffect,
  kibiCliOperation,
  ranCommitGate,
  reviewedSourceFiles,
  stampKibiWorkspace,
} from "../src/kb-mcp-tools";

const IMPACT = {
  includeImpactDiagnostics: true,
  includeWorkingTreeDiff: true,
  sourceFiles: ["src/a.ts"],
};

describe("canonicalKbToolName", () => {
  test("trims and strips only leading prefixes", () => {
    expect(canonicalKbToolName("  kb_check ")).toBe("kb_check");
    expect(canonicalKbToolName("kb_MCP:x")).toBe("kb_MCP:x");
    expect(canonicalKbToolName("kb_kibi_x")).toBe("kb_kibi_x");
    expect(canonicalKbToolName("mcp__kibi__")).toBeUndefined();
    expect(canonicalKbToolName("mcp_kibi.kb_upsert")).toBe("kb_upsert");
    expect(canonicalKbToolName("mcp_kibi.kb_record")).toBe("kb_record");
    expect(canonicalKbToolName("mcp_kibi.kibi_kb_search")).toBe("kb_search");
  });
});

describe("isKibiMcpToolName", () => {
  test("Cursor names and server-prefixed names from a kibi server", () => {
    for (const name of [
      "MCP:kb_check",
      " mcp:KB_query ",
      "mcp__kibi__kb_check",
      "mcp__plugin_x_KIBI__kb_search",
      "mcp__a__kibi__kb_find_gaps",
      "mcp_kibi.kb_upsert",
      "mcp_kibi.kibi_kb_search",
    ]) {
      expect([name, isKibiMcpToolName(name)]).toEqual([name, true]);
    }
    for (const name of [
      undefined,
      "",
      "kb_check",
      "xMCP:kb_check",
      "MCP:kb_check1",
      "MCP:kb_",
      "mcp__kibi",
      "mcp__kibi__",
      "mcp__github__kb_check",
      "MCP__kibi__kb_check",
      "x__kibi__kb_check",
      "mcp__kibi__kb_check1",
      "mcp__kibi__xkb_check",
      "mcp__kibi__kb_",
      "mcp__kibi__kb_check__extra",
    ]) {
      expect([name, isKibiMcpToolName(name)]).toEqual([name, false]);
    }
    // The server is every segment between the prefix and the tool.
    expect(isKibiMcpToolName("mcp__kibi__x__kb_check")).toBe(true);
    expect(isKibiMcpToolName("mcp__x__kb_check")).toBe(false);
    expect(isKibiMcpToolName("mcp__x__kb_kibi")).toBe(false);
    expect(isKibiMcpToolName("mcp__ki__bi__kb_check")).toBe(false);
  });
});

describe("stampKibiWorkspace", () => {
  test("adds the workspace to Kibi MCP calls only", () => {
    expect(KIBI_WORKSPACE_ARGUMENT).toBe("workspaceRoot");
    expect(
      stampKibiWorkspace("mcp__kibi__kb_check", { a: 1 }, "/w"),
    ).toStrictEqual({ a: 1, workspaceRoot: "/w" });
    expect(stampKibiWorkspace("MCP:kb_check", "x", "/w")).toStrictEqual({
      workspaceRoot: "/w",
    });
    expect(stampKibiWorkspace("mcp__kibi__kb_check", {}, "")).toBeUndefined();
    expect(
      stampKibiWorkspace("mcp__kibi__kb_check", {}, undefined),
    ).toBeUndefined();
    expect(stampKibiWorkspace("Edit", {}, "/w")).toBeUndefined();
  });

  test("keeps a workspace the call already names", () => {
    expect(
      stampKibiWorkspace(
        "mcp__kibi__kb_check",
        { a: 1, workspaceRoot: "/worktree" },
        "/w",
      ),
    ).toBeUndefined();
    expect(
      stampKibiWorkspace(
        "MCP:kb_check",
        { workspaceRoot: " /worktree " },
        "/w",
      ),
    ).toBeUndefined();
  });

  test("replaces a workspace argument that names none", () => {
    for (const named of ["", "   ", null, 7, { path: "/x" }, ["/x"]]) {
      expect(
        stampKibiWorkspace(
          "mcp__kibi__kb_check",
          { a: 1, workspaceRoot: named },
          "/w",
        ),
      ).toStrictEqual({ a: 1, workspaceRoot: "/w" });
    }
  });
});

describe("firm-edit reviews run the commit gate", () => {
  test("reviewedSourceFiles gives a flat file to the one review without one", () => {
    const files = (reviews: unknown[]) =>
      reviewedSourceFiles("kb_review_firm_edit", {
        reviews,
        file: "src/flat.ts",
      });
    expect(files([{ symbol: "a" }])).toEqual(["src/flat.ts"]);
    expect(files([{ path: "src/own.ts" }])).toEqual(["src/own.ts"]);
    expect(files([{ symbol: "a" }, { symbol: "b" }])).toEqual([]);
    expect(files([])).toEqual([]);
  });

  test("reviewedSourceFiles names each reviewed file once", () => {
    const reviews = [
      { sourceFile: "src/a.ts" },
      { sourceFile: "src/a.ts" },
      { sourceFile: "src/b.ts" },
      { sourceFile: "" },
      { sourceFile: 3 },
      "src/c.ts",
      null,
    ];
    expect(reviewedSourceFiles("kb_review_firm_edit", { reviews })).toEqual([
      "src/a.ts",
      "src/b.ts",
    ]);
    expect(
      reviewedSourceFiles("kb_review_firm_edit", { reviews, dryRun: true }),
    ).toEqual([]);
    expect(reviewedSourceFiles("kb_check", { reviews })).toEqual([]);
    expect(
      reviewedSourceFiles("kb_review_firm_edit", { reviews: "src/a.ts" }),
    ).toEqual([]);
  });

  test("a review's file goes by sourceFile, file or path, flat or listed", () => {
    for (const name of ["sourceFile", "file", "path"]) {
      for (const payload of [
        { [name]: "src/a.ts" },
        { reviews: [{ [name]: "src/a.ts" }] },
      ])
        expect(reviewedSourceFiles("kb_review_firm_edit", payload)).toEqual([
          "src/a.ts",
        ]);
    }
    expect(
      reviewedSourceFiles("kb_review_firm_edit", {
        reviews: [{ sourceFile: "", file: "src/b.ts" }],
      }),
    ).toEqual(["src/b.ts"]);
    expect(
      reviewedSourceFiles("kb_review_firm_edit", {
        reviews: [{ symbol: "f" }],
      }),
    ).toHaveLength(0);
  });

  test("ranCommitGate is kb_check, or a review that reported checked files", () => {
    expect(ranCommitGate("kb_check", undefined)).toBe(true);
    expect(ranCommitGate("kb_review_firm_edit", true)).toBe(true);
    expect(ranCommitGate("kb_review_firm_edit", false)).toBe(false);
    expect(ranCommitGate("kb_search", true)).toBe(false);
  });

  test("a review call reports its files as checked", () => {
    expect(
      extractKbMcpToolCall("mcp__kibi__kb_review_firm_edit", {
        reviews: [{ sourceFile: "src/a.ts" }],
      }),
    ).toStrictEqual({
      toolName: "kb_review_firm_edit",
      effect: "writes-kb",
      impactCheckRun: true,
      sourceFiles: ["src/a.ts"],
    });
    expect(
      extractKbMcpToolCall("mcp__kibi__kb_review_firm_edit", {
        dryRun: true,
        reviews: [{ sourceFile: "src/a.ts" }],
      }),
    ).toStrictEqual({
      toolName: "kb_review_firm_edit",
      effect: "read",
      impactCheckRun: false,
      sourceFiles: [],
    });
  });
});

describe("extractKbMcpToolCall", () => {
  test("non-record inputs carry no arguments", () => {
    for (const input of [null, "x", [IMPACT], 3]) {
      expect(extractKbMcpToolCall("mcp__kibi__kb_check", input)).toStrictEqual({
        toolName: "kb_check",
        effect: "read",
        impactCheckRun: false,
        sourceFiles: [],
      });
    }
    expect(extractKbMcpToolCall(undefined, null)).toBeUndefined();
  });

  test("tool name aliases are read in order and must be strings", () => {
    expect(extractKbMcpToolCall("X", { tool_name: "kb_a" })?.toolName).toBe(
      "kb_a",
    );
    expect(
      extractKbMcpToolCall("X", { toolName: 1, name: "kb_b" })?.toolName,
    ).toBe("kb_b");
    expect(
      extractKbMcpToolCall("X", { toolName: "kb_a", name: "kb_b" })?.toolName,
    ).toBe("kb_a");
    expect(extractKbMcpToolCall("X", { name: "other" })).toBeUndefined();
  });

  test("arguments that are not records are skipped", () => {
    for (const wrapper of ["x", [], null]) {
      expect(
        extractKbMcpToolCall("kb_check", { arguments: wrapper, ...IMPACT })
          ?.impactCheckRun,
      ).toBe(true);
    }
    expect(
      extractKbMcpToolCall("kb_check", { arguments: "x", args: IMPACT })
        ?.impactCheckRun,
    ).toBe(true);
    expect(
      extractKbMcpToolCall("kb_check", {
        args: IMPACT,
        ...IMPACT,
        sourceFiles: [],
      })?.sourceFiles,
    ).toStrictEqual(["src/a.ts"]);
  });

  test("every impact condition is required", () => {
    expect(extractKbMcpToolCall("kb_check", IMPACT)?.impactCheckRun).toBe(true);
    expect(
      extractKbMcpToolCall("kb_check", {
        include_impact_diagnostics: true,
        include_working_tree_diff: true,
        source_files: ["b.ts"],
      }),
    ).toStrictEqual({
      toolName: "kb_check",
      effect: "read",
      impactCheckRun: true,
      sourceFiles: ["b.ts"],
    });
    for (const change of [
      { includeImpactDiagnostics: false },
      { includeImpactDiagnostics: "true" },
      { includeWorkingTreeDiff: false },
      { sourceFiles: [] },
      { sourceFiles: ["", 3] },
    ]) {
      expect(
        extractKbMcpToolCall("kb_check", { ...IMPACT, ...change })
          ?.impactCheckRun,
      ).toBe(false);
    }
    expect(extractKbMcpToolCall("kb_search", IMPACT)?.impactCheckRun).toBe(
      false,
    );
  });

  test("the commit gate's verdict on the files counts as the impact check", () => {
    expect(
      extractKbMcpToolCall("kb_check", {
        changed: true,
        sourceFiles: ["src/a.ts"],
      }),
    ).toStrictEqual({
      toolName: "kb_check",
      effect: "read",
      impactCheckRun: true,
      sourceFiles: ["src/a.ts"],
    });
    for (const call of [
      { changed: true },
      { changed: "true", sourceFiles: ["src/a.ts"] },
      { changed: false, sourceFiles: ["src/a.ts"] },
    ])
      expect(extractKbMcpToolCall("kb_check", call)?.impactCheckRun).toBe(
        false,
      );
    expect(
      extractKbMcpToolCall("kb_search", {
        changed: true,
        sourceFiles: ["src/a.ts"],
      })?.impactCheckRun,
    ).toBe(false);
  });

  test("source files keep non-empty strings from the first array", () => {
    expect(
      extractKbMcpToolCall("kb_check", { sourceFiles: ["a", "", 3, null, "b"] })
        ?.sourceFiles,
    ).toStrictEqual(["a", "b"]);
    expect(
      extractKbMcpToolCall("kb_check", {
        sourceFiles: "a",
        source_files: ["c"],
      })?.sourceFiles,
    ).toStrictEqual(["c"]);
    expect(extractKbMcpToolCall("kb_check", {})?.sourceFiles).toStrictEqual([]);
  });

  test("a dry run is validation only for kb_upsert", () => {
    expect(
      extractKbMcpToolCall("kb_upsert", { args: { dryRun: true } })?.toolName,
    ).toBe("kb_validate_upsert");
    expect(
      extractKbMcpToolCall("kb_upsert", { dryRun: "true" })?.toolName,
    ).toBe("kb_upsert");
    expect(extractKbMcpToolCall("kb_check", { dryRun: true })?.toolName).toBe(
      "kb_check",
    );
  });

  test("kb_record keeps its name and is a requirement write, its dry run validation only", () => {
    const record = extractKbMcpToolCall("mcp__kibi__kb_record", {});
    expect(record?.toolName).toBe("kb_record");
    expect(record?.effect).toBe("writes-requirement");
    const dry = extractKbMcpToolCall("kb_record", {
      arguments: { dryRun: true },
    });
    expect(dry?.toolName).toBe("kb_validate_upsert");
    expect(dry?.effect).toBe("read");
    expect(
      extractKbMcpToolCall("CallMcpTool", {
        arguments: { name: "kb_record", dryRun: true },
      })?.toolName,
    ).toBe("kb_validate_upsert");
    const nested = extractKbMcpToolCall("CallMcpTool", {
      args: { name: "kb_record" },
    });
    expect(nested?.toolName).toBe("kb_record");
    expect(nested?.effect).toBe("writes-requirement");
    expect(effectiveKbOperation("kb_record", {})).toBe("kb_record");
    expect(effectiveKbOperation("kb_record", { dryRun: true })).toBe(
      "kb_validate_upsert",
    );
    expect(effectiveKbOperation("kb_upsert", { dryRun: false })).toBe(
      "kb_upsert",
    );
    expect(effectiveKbOperation("kb_delete", { dryRun: true })).toBe(
      "kb_delete",
    );
    expect(effectiveKbOperation("kb_record", { dryRun: "true" })).toBe(
      "kb_record",
    );
  });

  test("an applied kb_supersede is a requirement write, a plan or dry run is not", () => {
    const hash = "a".repeat(64);
    expect(kbCallEffect("kb_supersede", { approvedPlanHash: hash })).toBe(
      "writes-requirement",
    );
    expect(kbCallEffect("kb_supersede", {})).toBe("read");
    expect(
      kbCallEffect("kb_supersede", { approvedPlanHash: hash, dryRun: true }),
    ).toBe("read");
    expect(kbCallEffect("kb_supersede", { approvedPlanHash: "" })).toBe("read");
    expect(
      extractKbMcpToolCall("mcp__kibi__kb_supersede", {
        from: "REQ-a",
        to: "REQ-b",
        approvedPlanHash: hash,
      }),
    ).toMatchObject({ toolName: "kb_supersede", effect: "writes-requirement" });
    expect(
      extractKbMcpToolCall("mcp__kibi__kb_supersede", {
        from: "REQ-a",
        to: "REQ-b",
      }),
    ).toMatchObject({ toolName: "kb_supersede", effect: "read" });
    expect(kibiCliOperation("npx --no-install kibi supersede --input -")).toBe(
      "kb_supersede",
    );
  });

  test("a tool named only inside the arguments", () => {
    expect(
      extractKbMcpToolCall("CallMcpTool", {
        arguments: { tool_name: "kb_check", ...IMPACT },
      }),
    ).toStrictEqual({
      toolName: "kb_check",
      effect: "read",
      impactCheckRun: false,
      sourceFiles: [],
    });
    expect(
      extractKbMcpToolCall("CallMcpTool", { args: { name: "kb_status" } })
        ?.toolName,
    ).toBe("kb_status");
    expect(
      extractKbMcpToolCall("CallMcpTool", {
        arguments: "x",
        args: { name: "kb_status" },
      }),
    ).toBeUndefined();
    expect(
      extractKbMcpToolCall("CallMcpTool", { arguments: { name: "search" } }),
    ).toBeUndefined();
    expect(
      extractKbMcpToolCall("CallMcpTool", { arguments: ["kb_check"] }),
    ).toBeUndefined();
    expect(extractKbMcpToolName("CallMcpTool", { name: "kb_query" })).toBe(
      "kb_query",
    );
    expect(extractKbMcpToolName("Edit", {})).toBeUndefined();
  });
});

describe("CLI and host operations", () => {
  test("kibi CLI routes", () => {
    const routes = {
      check: "kb_check",
      query: "kb_query",
      "kb-query": "kb_query",
      search: "kb_search",
      status: "kb_status",
      graph: "kb_graph",
      coverage: "kb_coverage",
      "find-gaps": "kb_find_gaps",
      gaps: "kb_find_gaps",
      upsert: "kb_upsert",
      record: "kb_record",
      supersede: "kb_supersede",
      delete: "kb_delete",
      "apply-plan": "kb_apply_plan",
      sync: "kb_sync",
    };
    for (const [route, operation] of Object.entries(routes)) {
      expect(kibiCliOperation(`npx kibi ${route}`)).toBe(operation);
    }
    expect(kibiCliOperation("kibi  search x")).toBe("kb_search");
    expect(kibiCliOperation("cd a && kibi gaps")).toBe("kb_find_gaps");
    expect(kibiCliOperation("echo hi")).toBeUndefined();
    expect(kibiCliOperation("kibi unknown")).toBeUndefined();
    expect(kibiCliOperation(["kibi search"])).toBeUndefined();
    expect(kibiCliOperation(undefined)).toBeUndefined();
  });

  test("host operations need a well-formed kb_ name", () => {
    expect(hostKbOperation("mcp__kibi__kb_find_gaps", {})).toBe("kb_find_gaps");
    expect(hostKbOperation("mcp__kibi__kb_x1", {})).toBeUndefined();
    expect(hostKbOperation("mcp__kibi__kb_", {})).toBeUndefined();
    for (const shell of SHELL_TOOL_NAMES) {
      expect(hostKbOperation(shell, { command: "kibi status" })).toBe(
        "kb_status",
      );
    }
    expect(hostKbOperation("BASH", { command: "kibi status" })).toBeUndefined();
    expect(
      hostKbOperation(undefined, { command: "kibi status" }),
    ).toBeUndefined();
    expect(hostKbOperation("Bash", "kibi status")).toBeUndefined();
  });
});

describe("a flat firm-edit review", () => {
  test("reports the file it reviewed, as reviews: [it] does", () => {
    expect(
      reviewedSourceFiles("kb_review_firm_edit", { sourceFile: "src/a.ts" }),
    ).toEqual(["src/a.ts"]);
    expect(reviewedSourceFiles("kb_review_firm_edit", {})).toEqual([]);
  });
});

describe("Factory Droid's MCP tool names, without the mcp__ prefix", () => {
  test("name the Kibi operation and the Kibi server", () => {
    for (const name of [
      "kibi__kb_search",
      "kibi___kb_search",
      "plugin_kibi-claude_kibi___kb_search",
    ]) {
      expect(canonicalKbToolName(name), name).toBe("kb_search");
      expect(isKibiMcpToolName(name), name).toBe(true);
    }
    expect(isKibiMcpToolName("other__kb_search")).toBe(false);
    expect(isKibiMcpToolName("kibi__xkb_search")).toBe(false);
  });

  test("the server segment may use - and single _, and the name ends at the operation", () => {
    expect(isKibiMcpToolName("kibi-mcp__kb_search")).toBe(true);
    expect(isKibiMcpToolName("kibi_local__kb_search")).toBe(true);
    expect(isKibiMcpToolName("kibi__kb_search1")).toBe(false);
    expect(isKibiMcpToolName("kibi__kb_search.json")).toBe(false);
    expect(isKibiMcpToolName("kibi__other__kb_search")).toBe(false);
  });
});

describe("a kb_check of the index or a commit range", () => {
  test.each([
    ["mcp__kibi__kb_check", { changed: true, base: "origin/develop" }],
    ["mcp__kibi__kb_check", { changed: true, staged: true }],
    ["CallMcpTool", { toolName: "kb_check", arguments: { staged: true } }],
    ["Wrapper", { arguments: { name: "kb_check", staged: true } }],
    ["Wrapper", { args: { name: "kb_check", args: { base: "main" } } }],
    [
      "Wrapper",
      { arguments: { name: "kb_check", arguments: { base: "main" } } },
    ],
  ])(
    "through %s with %o is not the check that settles edits",
    (tool, input) => {
      const call = extractKbMcpToolCall(tool, {
        sourceFiles: ["src/a.ts"],
        ...input,
      });
      expect(call?.toolName).toBe("kb_check_index_or_range");
      expect(call?.impactCheckRun).toBe(false);
      expect(ranCommitGate(String(call?.toolName), call?.impactCheckRun)).toBe(
        false,
      );
    },
  );

  test("leaves the working tree's check and other operations named as they were", () => {
    expect(effectiveKbOperation("kb_check", { changed: true })).toBe(
      "kb_check",
    );
    expect(effectiveKbOperation("kb_upsert", { base: "main" })).toBe(
      "kb_upsert",
    );
    expect(
      extractKbMcpToolCall("Wrapper", { arguments: { name: "kb_check" } })
        ?.toolName,
    ).toBe("kb_check");
  });
});
