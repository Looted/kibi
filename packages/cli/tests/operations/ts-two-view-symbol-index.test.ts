import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  collectGranularityCandidates,
  createBuiltinTsMorphSymbolExtractor,
  createBuiltinTsMorphSymbolExtractorV2,
  enrichSymbolCoordinatesWithTsMorph,
} from "@getkibi/plugin-builtin";
import { coarseLinkBehavioralNames } from "../../src/public/symbol-granularity.js";
import {
  type ManifestLookup,
  extractSymbolsFromStagedFileAsync,
} from "../../src/traceability/symbol-extract.js";

const tempRoots: string[] = [];
afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

const ROUTES_SOURCE = [
  "export function registerRoutes(app: unknown) {",
  "  function getDeleted() {",
  "    return [];",
  "  }",
  "  const validate = () => true;",
  "  return { app, getDeleted, validate };",
  "}",
  "",
  "function setupGetDeletedDocumentsRoute() {",
  "  return '/deleted';",
  "}",
  "",
  "const parseLimit = (raw: string) => Number(raw);",
  "",
  "class InternalStore {",
  "  read() { return 1; }",
  "  private secret() { return 2; }",
  "  #token() { return 3; }",
  "}",
  "",
  "export function withDuplicateNested() {",
  "  const dup = () => 1;",
  "  function dup() { return 2; }",
  "  return dup;",
  "}",
  "",
].join("\n");

describe("two-view TypeScript declaration index", () => {
  test("v1 emits only discoverable exported symbols while v2 emits both views with exported: false on internal declarations", async () => {
    const v1 = createBuiltinTsMorphSymbolExtractor().analyze({
      path: "src/routes.ts",
      content: ROUTES_SOURCE,
    });
    expect(v1.symbols.map((s) => s.name)).toEqual([
      "registerRoutes",
      "withDuplicateNested",
    ]);

    const v2 = await createBuiltinTsMorphSymbolExtractorV2().analyze({
      path: "src/routes.ts",
      content: ROUTES_SOURCE,
    });
    expect(v2.status).toBe("ok");
    expect(
      v2.symbols.filter((s) => s.exported !== false).map((s) => s.name),
    ).toEqual(["registerRoutes", "withDuplicateNested"]);
    const internalNames = v2.symbols
      .filter((s) => s.exported === false)
      .map((s) => s.name);
    expect(internalNames).toContain("setupGetDeletedDocumentsRoute");
    expect(internalNames).toContain("parseLimit");
    expect(internalNames).toContain("registerRoutes.getDeleted");
    expect(internalNames).toContain("registerRoutes.validate");
    expect(internalNames).toContain("InternalStore");
    expect(internalNames).toContain("InternalStore.read");
    // Private class members are never emitted in either view.
    expect(internalNames).not.toContain("InternalStore.secret");
    expect(internalNames).not.toContain("InternalStore.#token");
    // Duplicate nested names inside one outer function are omitted.
    expect(internalNames).not.toContain("withDuplicateNested.dup");
  });

  test("collectGranularityCandidates and coordinate enrichment resolve unexported and nested helpers while refusing private class members", async () => {
    const candidates = collectGranularityCandidates(
      "src/routes.ts",
      ROUTES_SOURCE,
    );
    const names = candidates.map((c) => c.name);
    expect(names).toContain("setupGetDeletedDocumentsRoute");
    expect(names).toContain("parseLimit");
    expect(names).toContain("registerRoutes.getDeleted");
    expect(names).toContain("registerRoutes.validate");
    expect(names).not.toContain("InternalStore.secret");
    expect(names).not.toContain("InternalStore.#token");

    const root = mkdtempSync(path.join(tmpdir(), "kibi-two-view-"));
    tempRoots.push(root);
    writeFileSync(path.join(root, "routes.ts"), ROUTES_SOURCE);

    const enriched = await enrichSymbolCoordinatesWithTsMorph(
      [
        {
          id: "SYM-setup",
          title: "setupGetDeletedDocumentsRoute",
          sourceFile: "routes.ts",
        },
        {
          id: "SYM-parse",
          title: "parseLimit",
          sourceFile: "routes.ts",
        },
        {
          id: "SYM-nested",
          title: "registerRoutes.getDeleted",
          sourceFile: "routes.ts",
        },
        {
          id: "SYM-private",
          title: "InternalStore.secret",
          sourceFile: "routes.ts",
        },
      ],
      root,
    );
    expect(enriched[0]?.sourceLine).toBe(9);
    expect(enriched[1]?.sourceLine).toBe(13);
    expect(enriched[2]?.sourceLine).toBe(2);
    expect(enriched[3]?.sourceLine).toBeUndefined();
    expect(enriched[3]?.coordinateRefreshFailure).toContain(
      "private class member",
    );
  });

  test("unlinked internal symbols add nothing, and a linked nested one leaves its enclosing symbol edited", async () => {
    const v2 = await createBuiltinTsMorphSymbolExtractorV2().analyze({
      path: "src/routes.ts",
      content: ROUTES_SOURCE,
    });
    const stagedEditInsideNested = {
      path: "src/routes.ts",
      status: "M" as const,
      content: ROUTES_SOURCE,
      hunkRanges: [{ start: 3, end: 3 }],
    };

    // Unlinked nested helper: registerRoutes still owns line 3; unlinked internals are omitted.
    const withoutInternalLinks = await extractSymbolsFromStagedFileAsync(
      stagedEditInsideNested,
      new Map(),
      { analyzeText: async () => v2 },
    );
    expect(withoutInternalLinks.map((s) => s.name)).toEqual(["registerRoutes"]);

    // Explicitly linked internal helper + nested helper: tracked with exact AST span.
    const lookup: ManifestLookup = new Map([
      [
        "src/routes.ts:registerRoutes.getDeleted",
        {
          id: "SYM-nested-get-deleted",
          relationships: [{ type: "implements", to: "REQ-deleted-docs" }],
        },
      ],
      [
        "src/routes.ts:setupGetDeletedDocumentsRoute",
        {
          id: "SYM-setup-deleted",
          relationships: [{ type: "implements", to: "REQ-deleted-docs" }],
        },
      ],
    ]);
    const withNestedLink = await extractSymbolsFromStagedFileAsync(
      stagedEditInsideNested,
      lookup,
      { analyzeText: async () => v2 },
    );
    expect(withNestedLink.map((s) => s.name)).toEqual([
      "registerRoutes.getDeleted",
    ]);
    expect(withNestedLink[0]?.reqLinks).toEqual(["REQ-deleted-docs"]);

    // With the enclosing function linked too, the same edit is also an edit
    // of it: linking the helper takes nothing out of the outer rule.
    const withBothLinks = await extractSymbolsFromStagedFileAsync(
      stagedEditInsideNested,
      new Map([
        ...lookup,
        [
          "src/routes.ts:registerRoutes",
          {
            id: "SYM-register",
            relationships: [{ type: "implements", to: "REQ-routes" }],
          },
        ],
      ]),
      { analyzeText: async () => v2 },
    );
    expect(
      withBothLinks.map((s) => [s.name, s.reqLinks, s.hunkRanges]),
    ).toEqual([
      ["registerRoutes", ["REQ-routes"], [{ start: 3, end: 3 }]],
      [
        "registerRoutes.getDeleted",
        ["REQ-deleted-docs"],
        [{ start: 3, end: 3 }],
      ],
    ]);

    const stagedEditInsideUnexported = {
      path: "src/routes.ts",
      status: "M" as const,
      content: ROUTES_SOURCE,
      hunkRanges: [{ start: 10, end: 10 }],
    };
    const withUnexportedLink = await extractSymbolsFromStagedFileAsync(
      stagedEditInsideUnexported,
      lookup,
      { analyzeText: async () => v2 },
    );
    expect(withUnexportedLink.map((s) => s.name)).toEqual([
      "setupGetDeletedDocumentsRoute",
    ]);
    expect(withUnexportedLink[0]?.reqLinks).toEqual(["REQ-deleted-docs"]);
  });

  test("nested helpers inside an exported function do not make the enclosing function a coarse link", () => {
    const candidates = collectGranularityCandidates(
      "src/routes.ts",
      ROUTES_SOURCE,
    );
    // Enclosing exported function with nested function + callable const stays granular.
    expect(coarseLinkBehavioralNames("registerRoutes", candidates)).toEqual([]);
    // Both enclosing function and nested helpers remain individually addressable.
    expect(candidates.map((c) => c.name)).toContain("registerRoutes");
    expect(candidates.map((c) => c.name)).toContain(
      "registerRoutes.getDeleted",
    );
    expect(candidates.map((c) => c.name)).toContain("registerRoutes.validate");
    // A class with public methods is still treated as coarse.
    expect(coarseLinkBehavioralNames("InternalStore", candidates)).toEqual([
      "InternalStore.read",
    ]);
  });
});
