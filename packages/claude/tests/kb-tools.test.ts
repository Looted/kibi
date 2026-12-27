import { describe, expect, test } from "bun:test";

import {
  canonicalKbOperation,
  extractCliKbUsage,
  extractMcpKbUsage,
  isVerifiedGitCommit,
} from "../src/kb-tools";

describe("Kibi MCP tool names", () => {
  test("an MCP check of a commit range or the index covers no edit", () => {
    for (const input of [
      { changed: true, base: "main" },
      { staged: true, sourceFiles: ["src/a.ts"] },
    ])
      expect(extractMcpKbUsage("mcp__kibi__kb_check", input)).toMatchObject({
        check: false,
        checkAll: false,
      });
  });

  test("only the check's own flags say what a command line checked", () => {
    expect(
      extractCliKbUsage("git diff --staged && npx --no-install kibi check"),
    ).toMatchObject({ check: true, checkAll: true });
    for (const command of [
      "npx --no-install kibi check \\\n  --staged",
      "npx --no-install kibi check --base=main; echo done",
      "git status\nnpx --no-install kibi check --base main",
    ])
      expect(extractCliKbUsage(command)).toMatchObject({ check: false });
    // A flag before the word, or on another line, is not the check's.
    expect(
      extractCliKbUsage("git log --base x\nnpx --no-install kibi check"),
    ).toMatchObject({ check: true });
    // A review's files stay checked beside a later check of the index.
    expect(
      extractCliKbUsage(
        `printf '%s' '{"reviews":[{"sourceFile":"src/a.ts"}]}' | npx --no-install kibi review-firm-edit --input - && npx --no-install kibi check --staged`,
      ),
    ).toMatchObject({ check: true, paths: ["src/a.ts"] });
  });

  test("host prefixes and the kibi_ alias reduce to the operation", () => {
    expect(canonicalKbOperation("mcp__plugin_kibi-claude_kibi__kb_check")).toBe(
      "kb_check",
    );
    expect(canonicalKbOperation("mcp__kibi__kb_find_gaps")).toBe(
      "kb_find_gaps",
    );
    expect(canonicalKbOperation("kibi_kb_query")).toBe("kb_query");
    expect(canonicalKbOperation("  kb_search  ")).toBe("kb_search");
    expect(canonicalKbOperation("mcp__x__kibi_kb_upsert")).toBe("kb_upsert");
    // Only a leading kibi_ is an alias prefix.
    expect(canonicalKbOperation("kb_kibi_x")).toBe("kb_kibi_x");
    // The shared kibi-agent-core rule also reads Cursor's MCP: prefix.
    expect(canonicalKbOperation("MCP:kb_status")).toBe("kb_status");
  });

  test("anything else is not a Kibi operation", () => {
    for (const name of [
      undefined,
      "",
      "Read",
      "kb_",
      "kb_Check",
      "kb_check2",
      // A kb_ name whose tail looks like an operation is still not one.
      "kb_X.kb_check",
      "xkb_check",
      "kb_check__Read",
      "mcp__kibi__",
      "x_kibi_kb_check",
    ]) {
      expect(canonicalKbOperation(name)).toBeUndefined();
    }
  });
});

describe("Kibi MCP usage", () => {
  test("a firm-edit review checks the files it reviewed", () => {
    expect(
      extractMcpKbUsage("mcp__kibi__kb_review_firm_edit", {
        reviews: [{ sourceFile: "src/a.ts" }],
      }),
    ).toStrictEqual({
      operation: "kb_review_firm_edit",
      paths: ["src/a.ts"],
      ids: [],
      effect: "writes-kb",
      check: true,
      checkAll: false,
    });
    expect(
      extractMcpKbUsage("mcp__kibi__kb_review_firm_edit", {
        dryRun: true,
        reviews: [{ sourceFile: "src/a.ts" }],
      })?.check,
    ).toBe(false);
  });

  test("a non-Kibi tool has no usage", () => {
    expect(extractMcpKbUsage("Read", { sourceFile: "a" })).toBeUndefined();
  });

  test("paths and ids are collected from every supported field", () => {
    expect(
      extractMcpKbUsage("mcp__kibi__kb_query", {
        sourceFile: "a.ts",
        sourceFiles: ["b.ts", "", 3, { length: 1 }, "c.ts"],
        sourceLocations: [
          { path: "d.ts" },
          { path: ["e.ts", ""] },
          "f.ts",
          null,
        ],
        id: "REQ-1",
        ids: ["REQ-2", 4, ""],
      }),
    ).toStrictEqual({
      operation: "kb_query",
      paths: ["a.ts", "b.ts", "c.ts", "d.ts", "e.ts"],
      ids: ["REQ-1", "REQ-2"],
      effect: "read",
      check: false,
      checkAll: false,
    });
  });

  test("a dry-run upsert is reported as the validation it routes to", () => {
    expect(
      extractMcpKbUsage("mcp__kibi__kb_upsert", { type: "req", dryRun: true })
        ?.operation,
    ).toBe("kb_validate_upsert");
    expect(
      extractMcpKbUsage("kb_upsert", { arguments: { dryRun: true } })
        ?.operation,
    ).toBe("kb_validate_upsert");
    expect(extractMcpKbUsage("kb_upsert", { dryRun: "true" })?.operation).toBe(
      "kb_upsert",
    );
    expect(extractMcpKbUsage("kb_check", { dryRun: true })?.operation).toBe(
      "kb_check",
    );
  });

  test("kb_record is reported as the requirement write it is, its dry run as validation", () => {
    const recorded = extractMcpKbUsage(
      "mcp__plugin_kibi-claude_kibi__kb_record",
      { statement: "Totals stay positive.", saidBy: "user" },
    );
    expect(recorded?.operation).toBe("kb_record");
    expect(recorded?.effect).toBe("writes-requirement");
    expect(
      extractMcpKbUsage("kb_record", { arguments: { dryRun: true } })
        ?.operation,
    ).toBe("kb_validate_upsert");
  });

  test("empty and non-string values are dropped", () => {
    expect(
      extractMcpKbUsage("kb_query", {
        sourceFile: "",
        sourceFiles: "",
        sourceLocations: { path: "a.ts" },
        id: 5,
        ids: {},
      }),
    ).toStrictEqual({
      operation: "kb_query",
      paths: [],
      ids: [],
      effect: "read",
      check: false,
      checkAll: false,
    });
  });

  test("nested arguments or args are read instead of the top level", () => {
    for (const key of ["arguments", "args"]) {
      expect(
        extractMcpKbUsage("kb_query", {
          id: "TOP",
          [key]: { id: "NESTED" },
        })?.ids,
      ).toStrictEqual(["NESTED"]);
    }
    expect(
      extractMcpKbUsage("kb_query", { id: "TOP", arguments: "x" })?.ids,
    ).toStrictEqual(["TOP"]);
    expect(
      extractMcpKbUsage("kb_query", { id: "TOP", arguments: ["x"] })?.ids,
    ).toStrictEqual(["TOP"]);
    for (const input of [undefined, null, "x", ["id"]]) {
      expect(extractMcpKbUsage("kb_status", input)).toStrictEqual({
        operation: "kb_status",
        paths: [],
        ids: [],
        effect: "read",
        check: false,
        checkAll: false,
      });
    }
  });

  test("a changed check without a source filter covers every edit", () => {
    expect(extractMcpKbUsage("kb_check", { changed: true })?.checkAll).toBe(
      true,
    );
    expect(
      extractMcpKbUsage("kb_check", { changed: true, sourceFiles: ["a.ts"] })
        ?.checkAll,
    ).toBe(false);
    expect(extractMcpKbUsage("kb_check", { changed: "true" })?.checkAll).toBe(
      false,
    );
    expect(extractMcpKbUsage("kb_search", { changed: true })?.checkAll).toBe(
      false,
    );
  });

  test("only a working-tree check without a source filter covers every edit", () => {
    expect(
      extractMcpKbUsage("kb_check", { includeWorkingTreeDiff: true }),
    ).toStrictEqual({
      operation: "kb_check",
      paths: [],
      ids: [],
      effect: "read",
      check: true,
      checkAll: true,
    });
    expect(
      extractMcpKbUsage("kb_check", {
        includeWorkingTreeDiff: true,
        sourceFile: "a.ts",
      })?.checkAll,
    ).toBe(false);
    expect(
      extractMcpKbUsage("kb_check", { includeWorkingTreeDiff: "true" })
        ?.checkAll,
    ).toBe(false);
    expect(extractMcpKbUsage("kb_check", {})?.checkAll).toBe(false);
    expect(
      extractMcpKbUsage("kb_query", { includeWorkingTreeDiff: true })?.checkAll,
    ).toBe(false);
  });
});

describe("Kibi CLI usage", () => {
  test("a command that is not a Kibi CLI call has no usage", () => {
    expect(extractCliKbUsage("ls -la")).toBeUndefined();
    for (const command of [
      "kibi check --staged",
      "kibi check --changed --base origin/main",
      "npx --no-install kibi check --changed --base=main",
      `echo '{"changed":true,"base":"main"}' | kibi check --input -`,
    ])
      expect(extractCliKbUsage(command)).toMatchObject({
        check: false,
        checkAll: false,
      });
  });

  test("a CLI check without inline sources covers every edit", () => {
    expect(extractCliKbUsage("npx --no-install kibi check")).toStrictEqual({
      operation: "kb_check",
      paths: [],
      ids: [],
      effect: "read",
      check: true,
      checkAll: true,
    });
  });

  test("inline single- or double-quoted JSON is read", () => {
    expect(
      extractCliKbUsage(
        `echo '{"sourceFiles":["a.ts"]}' | kibi check --input -`,
      ),
    ).toStrictEqual({
      operation: "kb_check",
      paths: ["a.ts"],
      ids: [],
      effect: "read",
      check: true,
      checkAll: false,
    });
    expect(
      extractCliKbUsage(`kibi query --input "{\n\"id\":\"REQ-1\"}"`),
    ).toStrictEqual({
      operation: "kb_query",
      paths: [],
      ids: ["REQ-1"],
      effect: "read",
      check: false,
      checkAll: false,
    });
  });

  test("JSON that cannot be decoded, or is not an object, falls back to flags", () => {
    const empty = {
      operation: "kb_query",
      paths: [],
      ids: [],
      effect: "read" as const,
      check: false,
      checkAll: false,
    };
    expect(extractCliKbUsage(`kibi query --input '{"id":}'`)).toStrictEqual(
      empty,
    );
    expect(extractCliKbUsage(`kibi query '{}'`)).toStrictEqual(empty);
    expect(extractCliKbUsage(`kibi query x{"id":"A"}x`)).toStrictEqual(empty);
  });
});

describe("verified git commits", () => {
  test("a commit that ran its hooks", () => {
    for (const command of [
      "git commit -m x",
      "git commit",
      "cd a && git commit -am x",
      "(git commit)",
      "git -C repo commit -m x",
      "git -c user.name=a commit -m x",
      "git --no-pager commit -m x",
      "git --git-dir=.git commit;",
      "x;git commit&",
      "x|git commit|y",
      "git  commit",
      "git  -C  repo  commit",
      "git  --no-pager  commit",
      "git -p commit",
    ]) {
      expect(isVerifiedGitCommit(command)).toBe(true);
    }
  });

  test("anything else, or a commit that skipped its hooks", () => {
    for (const command of [
      "",
      "git commits",
      "git commit-tree x",
      "agit commit",
      "git status && echo commit",
      "git commit --no-verify",
      "git commit -n -m x",
      "git commit -nm x --no-verify",
    ]) {
      expect(isVerifiedGitCommit(command)).toBe(false);
    }
    expect(isVerifiedGitCommit("git commit -m --no-verify-later")).toBe(true);
    expect(isVerifiedGitCommit("git commit -nx")).toBe(true);
  });
});
