import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { relativizeQuestionPaths } from "../../../src/intent-search.js";
import { executeSearch } from "../../../src/public/operations/discovery-executors.js";
import { nodeFilesystem } from "../../../src/public/operations/node-ports.js";
import type { OperationContext } from "../../../src/public/operations/runtime-types.js";
import { inferSourceAnchors } from "../../../src/search-anchors.js";
import { PATH_FORMS, pathForms } from "../../helpers/awkward-workspace.js";

let root: string;

function requirement(id: string, statement: string): void {
  writeFileSync(
    path.join(root, ".kb", "requirements", `${id}.md`),
    `---\nid: ${id}\ntitle: ${statement}\nstatus: open\nfirmness: firm\nsemantic_text: ${statement}\n---\n\n${statement}\n`,
  );
}

beforeAll(() => {
  root = mkdtempSync(path.join(os.tmpdir(), "kibi-search-anchors-"));
  mkdirSync(path.join(root, ".kb", "requirements"), { recursive: true });
  mkdirSync(path.join(root, "src"), { recursive: true });
  for (const file of ["fixture.ts", "alpha.ts", "beta.ts", "plain.ts"])
    writeFileSync(path.join(root, "src", file), "export {};\n");
  requirement(
    "REQ-fixture-family",
    "A fixture family keeps its stable name across runs.",
  );
  requirement(
    "REQ-unrelated-export",
    "Report exports are written in the user's locale.",
  );
  const symbol = (id: string, title: string, file: string, target?: string) =>
    [
      `  - id: ${id}`,
      `    title: ${title}`,
      `    sourceFile: ${file}`,
      "    status: active",
      ...(target
        ? [
            "    relationships:",
            "      - type: implements",
            `        target: ${target}`,
          ]
        : []),
    ].join("\n");
  writeFileSync(
    path.join(root, ".kb", "symbols.yaml"),
    `symbols:\n${[
      symbol(
        "SYM-fixture-family",
        "fixtureFamily",
        "src/fixture.ts",
        "REQ-fixture-family",
      ),
      symbol(
        "SYM-alpha-shared",
        "sharedName",
        "src/alpha.ts",
        "REQ-unrelated-export",
      ),
      symbol("SYM-beta-shared", "sharedName", "src/beta.ts"),
      symbol("SYM-plain-search", "search", "src/plain.ts"),
    ].join("\n")}\n`,
  );
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("inferSourceAnchors", () => {
  test("a symbol the KB records, written as a call or as camelCase, anchors its file", () => {
    for (const query of [
      "log the family name in fixtureFamily()",
      "log the family name in fixtureFamily",
      "log the family name in `fixtureFamily`.",
    ])
      expect(inferSourceAnchors(root, query).inferred).toEqual([
        { path: "src/fixture.ts", via: "symbol", symbol: "fixtureFamily" },
      ]);
  });

  test("a repo-relative file path some symbol lives in anchors that file", () => {
    expect(
      inferSourceAnchors(root, "change ./src/fixture.ts logging").inferred,
    ).toEqual([{ path: "src/fixture.ts", via: "path" }]);
  });

  test("a file path anchors that file however it is spelled: relative, absolute or with backslashes", () => {
    for (const form of PATH_FORMS) {
      const spelled = pathForms(root, "src/fixture.ts")[form];
      expect(
        inferSourceAnchors(
          root,
          relativizeQuestionPaths(`change ${spelled} logging`, root),
        ).inferred,
      ).toEqual([{ path: "src/fixture.ts", via: "path" }]);
    }
  });

  test("a path and the symbol in it are one anchor, reported by the path", () => {
    expect(
      inferSourceAnchors(root, "fixtureFamily() in src/fixture.ts").inferred,
    ).toEqual([{ path: "src/fixture.ts", via: "path" }]);
  });

  test("unknown names, unknown files and plain words anchor nothing", () => {
    for (const query of [
      "log in fixtureFamilyX()",
      "edit src/missing.ts",
      "search the family",
      "fixture family",
    ])
      expect(inferSourceAnchors(root, query)).toEqual({
        inferred: [],
        ambiguous: [],
      });
  });

  test("a plain word anchors when it is written as a call", () => {
    expect(inferSourceAnchors(root, "rename search()").inferred).toEqual([
      { path: "src/plain.ts", via: "symbol", symbol: "search" },
    ]);
  });

  test("a name in several files is ambiguous unless a file is named too", () => {
    expect(inferSourceAnchors(root, "change sharedName()")).toEqual({
      inferred: [],
      ambiguous: [
        { name: "sharedName", paths: ["src/alpha.ts", "src/beta.ts"] },
      ],
    });
    expect(
      inferSourceAnchors(root, "change sharedName() in src/beta.ts"),
    ).toEqual({
      inferred: [{ path: "src/beta.ts", via: "path" }],
      ambiguous: [],
    });
  });
});

function context(): OperationContext {
  return {
    workspaceRoot: root,
    signal: new AbortController().signal,
    clock: () => new Date("2026-12-02T00:00:00Z"),
    fs: nodeFilesystem,
    prolog: {
      query: async () => ({ success: true, bindings: {} }),
      nextSolution: async () => null,
      save: async () => ({ success: true, bindings: {} }),
    },
  } as unknown as OperationContext;
}

async function search(input: Record<string, unknown>) {
  const result = await executeSearch(
    { answer: false, hints: false, ...input } as never,
    context(),
  );
  return {
    text: result.content.map((part) => part.text).join("\n"),
    structured: result.structuredContent as unknown as {
      results: Array<{ entity: { id: string }; reasons: string[] }>;
      queryAnalysis: Record<string, unknown>;
      notes?: string[];
      nextActions?: Array<{
        operation: string;
        input: Record<string, unknown>;
      }>;
    },
  };
}

describe("kb_search with a question that names code", () => {
  test("it searches as if the file were passed as sourceLocations, and says so", async () => {
    const query = "fixtureFamily family name logging";
    const named = await search({ query });
    const passed = await search({
      query,
      sourceLocations: [{ path: "src/fixture.ts" }],
    });

    expect(named.structured.results).toEqual(passed.structured.results);
    expect(named.structured.results[0]?.reasons).toContain(
      "linked to src/fixture.ts",
    );
    expect(named.structured.queryAnalysis.inferredSourceLocations).toEqual([
      { path: "src/fixture.ts", via: "symbol", symbol: "fixtureFamily" },
    ]);
    expect(passed.structured.queryAnalysis.inferredSourceLocations).toBe(
      undefined,
    );
    expect(named.text).toContain(
      "searched as if sourceLocations had been passed for it",
    );
  });

  test("a file named by absolute path or with backslashes is the same anchor as the relative path", async () => {
    const relative = await search({
      query: "src/fixture.ts family name logging",
    });
    const absolute = await search({
      query: `${root}/src/fixture.ts family name logging`,
    });
    const backslashed = await search({
      query: "src\\fixture.ts family name logging",
    });
    expect(relative.structured.queryAnalysis.inferredSourceLocations).toEqual([
      { path: "src/fixture.ts", via: "path" },
    ]);
    for (const named of [absolute, backslashed]) {
      expect(named.structured.queryAnalysis.inferredSourceLocations).toEqual([
        { path: "src/fixture.ts", via: "path" },
      ]);
      expect(named.structured.results).toEqual(relative.structured.results);
      // The root's own words are not left behind as uncovered terms.
      expect(named.structured.queryAnalysis.uncoveredTerms ?? []).toEqual(
        relative.structured.queryAnalysis.uncoveredTerms ?? [],
      );
    }
  });

  test("a caller's sourceLocations are never replaced", async () => {
    const { structured } = await search({
      query: "fixtureFamily family name logging",
      sourceLocations: [{ path: "src/alpha.ts" }],
    });
    expect(structured.queryAnalysis.inferredSourceLocations).toBeUndefined();
  });

  test("an ambiguous name is reported and no file is chosen", async () => {
    const { structured } = await search({ query: "sharedName() exports" });
    expect(structured.queryAnalysis.inferredSourceLocations).toBeUndefined();
    expect(structured.queryAnalysis.ambiguousSymbols).toEqual([
      { name: "sharedName", paths: ["src/alpha.ts", "src/beta.ts"] },
    ]);
  });

  test("a weak search that names a known file points at that file before it lists titles", async () => {
    const weak = await search({ query: "zebra quokka search()" });
    expect(weak.structured.queryAnalysis.inferredSourceLocations).toEqual([
      { path: "src/plain.ts", via: "symbol", symbol: "search" },
    ]);
    expect(weak.structured.nextActions).toEqual([
      expect.objectContaining({
        operation: "kb_query",
        input: { sourceFile: "src/plain.ts" },
      }),
      expect.objectContaining({
        operation: "kb_query",
        input: { type: "req" },
      }),
    ]);
    expect(weak.structured.notes?.join(" ")).toContain("kb_query sourceFile");
  });

  test("a weak search that names an ambiguous symbol points at searching with its files before it lists titles", async () => {
    const weak = await search({ query: "zebra quokka sharedName()" });
    expect(weak.structured.nextActions).toEqual([
      expect.objectContaining({
        operation: "kb_search",
        input: {
          query: "zebra quokka sharedName()",
          sourceLocations: [{ path: "src/alpha.ts" }, { path: "src/beta.ts" }],
        },
      }),
      expect.objectContaining({
        operation: "kb_query",
        input: { type: "req" },
      }),
    ]);
    // The note names the action that is there, not a kb_query of a file.
    const note = weak.structured.notes?.join(" ") ?? "";
    expect(note).toContain("several files");
    expect(note).toContain("Search again with sourceLocations");
    expect(note).not.toContain("kb_query sourceFile");
  });

  test("a weak search that names nothing still lists the titles", async () => {
    const weak = await search({ query: "zebra quokka" });
    expect(weak.structured.nextActions).toEqual([
      expect.objectContaining({
        operation: "kb_query",
        input: { type: "req" },
      }),
    ]);
  });

  test("a typed search anchors on the question's file too", async () => {
    const { structured } = await search({
      query: "fixtureFamily family name logging",
      type: "scenario",
    });
    expect(structured.queryAnalysis.inferredSourceLocations).toEqual([
      { path: "src/fixture.ts", via: "symbol", symbol: "fixtureFamily" },
    ]);
  });
});
