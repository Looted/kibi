import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  downstreamFirmRequirements,
  meaningfulTerms,
  resolvedRelativeImports,
} from "../src/downstream-consumers.js";
import type { EntitySummary, IndexedSymbol } from "../src/knowledge-index.js";
import { hookReadRows } from "../src/read-context.js";
import {
  type DownstreamNote,
  claimDownstreamNote,
  downstreamEditNote,
  downstreamEditText,
  editKnowledgeContext,
  snippetBudgetWith,
  withDownstreamNote,
} from "../src/snippets.js";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-downstream-"));
  tempDirs.push(dir);
  return dir;
}

function writeFile(root: string, rel: string, content: string): string {
  const abs = path.join(root, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, "utf8");
  return abs;
}

function sym(title: string, reqs: string[]): IndexedSymbol {
  return {
    id: `SYM-${title}`,
    title,
    line: 1,
    endLine: 10,
    implements: reqs,
    coveredBy: [],
    executableFor: [],
  };
}

function makeSummarizer(
  overrides: Record<string, Partial<EntitySummary>> = {},
) {
  return (id: string): EntitySummary => ({
    id,
    title: `Rule ${id}`,
    status: "active",
    firmness: "firm",
    ...overrides[id],
  });
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("resolvedRelativeImports", () => {
  test("resolves relative ESM, CJS, and index imports to normalized module stems", () => {
    const header = [
      `import { trashDocument } from "../documents/documents.usecases.js";`,
      `import { documentsTable } from "../documents/index.ts";`,
      `export { helper } from "./local.ts";`,
      `const repo = require("../documents/documents.repository");`,
      `import pkg from "external-pkg";`,
    ].join("\n");

    expect(
      resolvedRelativeImports(
        "src/modules/share-links/share-links.usecases.ts",
        header,
      ),
    ).toEqual([
      "src/modules/documents/documents.usecases",
      "src/modules/documents",
      "src/modules/share-links/local",
      "src/modules/documents/documents.repository",
    ]);
  });
});

describe("downstreamFirmRequirements", () => {
  test("surfaces firm requirements from a direct downstream importer", () => {
    const root = makeTempDir();
    writeFile(
      root,
      "src/modules/documents/documents.usecases.ts",
      "export function trashDocument() {}\n",
    );
    writeFile(
      root,
      "src/modules/share-links/share-links.usecases.ts",
      `import { trashDocument } from "../documents/documents.usecases.js";\nexport function getSharedDoc() { return trashDocument; }\n`,
    );

    const files: Record<string, IndexedSymbol[]> = {
      "src/modules/documents/documents.usecases.ts": [
        sym("trashDocument", ["REQ-doc-trash"]),
      ],
      "src/modules/share-links/share-links.usecases.ts": [
        sym("getSharedDoc", ["REQ-share-link-survives-trash"]),
      ],
    };

    const hits = downstreamFirmRequirements({
      workspaceRoot: root,
      relativePath: "src/modules/documents/documents.usecases.ts",
      files,
      summarize: makeSummarizer(),
    });

    expect(hits).toEqual([
      {
        id: "REQ-share-link-survives-trash",
        symbol: "getSharedDoc",
        relativePath: "src/modules/share-links/share-links.usecases.ts",
        tier: "direct",
      },
    ]);
  });

  test("surfaces firm requirements from a cross-directory domain module consumer", () => {
    const root = makeTempDir();
    writeFile(
      root,
      "src/modules/documents/documents.usecases.ts",
      "export function trashDocument() {}\n",
    );
    writeFile(
      root,
      "src/modules/share-links/share-links.usecases.ts",
      `import { documentsTable } from "../documents/documents.table.js";\nexport function getSharedDoc() { return documentsTable; }\n`,
    );

    const files: Record<string, IndexedSymbol[]> = {
      "src/modules/share-links/share-links.usecases.ts": [
        sym("getSharedDoc", ["REQ-share-link-survives-trash"]),
      ],
    };

    const hits = downstreamFirmRequirements({
      workspaceRoot: root,
      relativePath: "src/modules/documents/documents.usecases.ts",
      files,
      summarize: makeSummarizer(),
    });

    expect(hits).toEqual([
      {
        id: "REQ-share-link-survives-trash",
        symbol: "getSharedDoc",
        relativePath: "src/modules/share-links/share-links.usecases.ts",
        tier: "module",
      },
    ]);
  });

  test("skips high fan-in shared utilities and non-firm or retired requirements", () => {
    const root = makeTempDir();
    writeFile(root, "src/shared/logger.ts", "export const log = () => {};\n");
    const files: Record<string, IndexedSymbol[]> = {};
    for (let i = 0; i < 8; i++) {
      const rel = `src/mod${i}/handler.ts`;
      writeFile(
        root,
        rel,
        `import { log } from "../shared/logger.js";\nexport const h = log;\n`,
      );
      files[rel] = [sym("h", [`REQ-mod-${i}`])];
    }

    expect(
      downstreamFirmRequirements({
        workspaceRoot: root,
        relativePath: "src/shared/logger.ts",
        files,
        summarize: makeSummarizer(),
      }),
    ).toEqual([]);

    // Non-firm and retired requirements are excluded even with low fan-in.
    writeFile(root, "src/orders/orders.ts", "export const order = 1;\n");
    writeFile(
      root,
      "src/billing/invoice.ts",
      `import { order } from "../orders/orders.js";\nexport const inv = order;\n`,
    );
    expect(
      downstreamFirmRequirements({
        workspaceRoot: root,
        relativePath: "src/orders/orders.ts",
        files: {
          "src/billing/invoice.ts": [
            sym("inv", ["REQ-default-only", "REQ-retired"]),
          ],
        },
        summarize: makeSummarizer({
          "REQ-default-only": { firmness: "default" },
          "REQ-retired": { status: "superseded" },
        }),
      }),
    ).toEqual([]);
  });

  test("hookReadRows surfaces downstream firm requirements even when the read file has no direct requirements", () => {
    const root = makeTempDir();
    const stateDir = makeTempDir();
    const upstreamAbs = writeFile(
      root,
      "src/modules/documents/documents.usecases.ts",
      "export function trashDocument() {}\n",
    );
    writeFile(
      root,
      "src/modules/share-links/share-links.usecases.ts",
      `import { documentsTable } from "../documents/documents.table.js";\nexport function getSharedDoc() { return documentsTable; }\n`,
    );

    const ctx = hookReadRows([{ absolute: upstreamAbs, directory: false }], {
      workspaceRoot: root,
      files: {
        "src/modules/share-links/share-links.usecases.ts": [
          sym("getSharedDoc", ["REQ-share-link-survives-trash"]),
        ],
      },
      isSource: () => true,
      summarize: makeSummarizer(),
      stateDir,
      sessionKey: "sess-1",
    });

    expect(ctx).toBeDefined();
    expect(ctx?.ids).toContain("REQ-share-link-survives-trash");
    expect(ctx?.text).toContain(
      "— used by getSharedDoc (share-links.usecases.ts)",
    );
    expect(ctx?.text).toContain("REQ-share-link-survives-trash [firm");
    expect(ctx?.paths).toEqual(["src/modules/documents/documents.usecases.ts"]);
  });

  test("editKnowledgeContext surfaces downstream firm requirements and deduplicates with prior reads", () => {
    const root = makeTempDir();
    const stateDir = makeTempDir();
    writeFile(
      root,
      "src/modules/documents/documents.usecases.ts",
      "export function trashDocument() {}\n",
    );
    writeFile(
      root,
      "src/modules/share-links/share-links.usecases.ts",
      `import { documentsTable } from "../documents/documents.table.js";\nexport function getSharedDoc() { return documentsTable; }\n`,
    );

    const files: Record<string, IndexedSymbol[]> = {
      "src/modules/share-links/share-links.usecases.ts": [
        sym("getSharedDoc", ["REQ-share-link-survives-trash"]),
      ],
    };

    const first = editKnowledgeContext({
      relativePaths: ["src/modules/documents/documents.usecases.ts"],
      symbolsFor: () => [],
      summarize: makeSummarizer({
        "REQ-share-link-survives-trash": {
          title: "Share link survives a trashed document",
        },
      }),
      stateDir,
      sessionId: "edit-sess-1",
      workspaceRoot: root,
      files,
    });
    expect(first).toContain("Downstream consumers with firm requirements:");
    expect(first).toContain(
      "— used by getSharedDoc (src/modules/share-links/share-links.usecases.ts)",
    );
    expect(first).toContain("REQ-share-link-survives-trash");

    // Repeated edit in the same session does not re-emit the same downstream requirement.
    const second = editKnowledgeContext({
      relativePaths: ["src/modules/documents/documents.usecases.ts"],
      symbolsFor: () => [],
      summarize: makeSummarizer({
        "REQ-share-link-survives-trash": {
          title: "Share link survives a trashed document",
        },
      }),
      stateDir,
      sessionId: "edit-sess-1",
      workspaceRoot: root,
      files,
    });
    expect(second).toBeUndefined();
  });

  test("a requirement a read row named is not named again before an edit, and the reverse", () => {
    const root = makeTempDir();
    const stateDir = makeTempDir();
    const upstream = writeFile(
      root,
      "src/modules/documents/documents.usecases.ts",
      "export function trashDocument() {}\n",
    );
    writeFile(
      root,
      "src/modules/share-links/share-links.usecases.ts",
      `import { documentsTable } from "../documents/documents.table.js";\n`,
    );
    const files: Record<string, IndexedSymbol[]> = {
      "src/modules/share-links/share-links.usecases.ts": [
        sym("getSharedDoc", ["REQ-share-link-survives-trash"]),
      ],
    };
    const read = hookReadRows([{ absolute: upstream, directory: false }], {
      workspaceRoot: root,
      files,
      isSource: () => true,
      summarize: makeSummarizer(),
      stateDir,
      sessionKey: "sess-2",
    });
    expect(read?.ids).toEqual(["REQ-share-link-survives-trash"]);
    expect(
      editKnowledgeContext({
        relativePaths: ["src/modules/documents/documents.usecases.ts"],
        symbolsFor: () => [],
        summarize: makeSummarizer(),
        stateDir,
        sessionId: "sess-2",
        workspaceRoot: root,
        files,
      }),
    ).toBeUndefined();
    expect(
      hookReadRows([{ absolute: upstream, directory: false }], {
        workspaceRoot: root,
        files,
        isSource: () => true,
        summarize: makeSummarizer(),
        stateDir,
        sessionKey: "sess-2",
      }),
    ).toBeUndefined();
  });

  test("an edit note follows the file's own note, and a file already noted still gets a new downstream row", () => {
    const root = makeTempDir();
    const stateDir = makeTempDir();
    writeFile(root, "src/modules/documents/a.ts", "export const a = 1;\n");
    writeFile(
      root,
      "src/modules/share-links/b.ts",
      `import { a } from "../documents/a.js";\n`,
    );
    const files: Record<string, IndexedSymbol[]> = {
      "src/modules/share-links/b.ts": [sym("b", ["REQ-b"])],
    };
    const call = () =>
      editKnowledgeContext({
        relativePaths: ["src/modules/documents/a.ts"],
        symbolsFor: () => [],
        summarize: makeSummarizer(),
        stateDir,
        sessionId: "sess-3",
        noteFor: () => "own note",
        workspaceRoot: root,
        files,
      });
    expect(call()).toBe(
      [
        "own note",
        "Downstream consumers with firm requirements:",
        "- REQ-b [firm: ask before changing]: Rule REQ-b — used by b (src/modules/share-links/b.ts)",
      ].join("\n"),
    );
    expect(call()).toBeUndefined();
    writeFile(
      root,
      "src/modules/billing/c.ts",
      `import { a } from "../documents/a.js";\n`,
    );
    files["src/modules/billing/c.ts"] = [sym("c", ["REQ-c"])];
    const later = call();
    expect(later).toContain("REQ-c");
    expect(later).not.toContain("own note");
    expect(later).not.toContain("REQ-b");
  });

  test("downstreamEditNote claims nothing until the note is shown, and shares its slots with read rows", () => {
    const root = makeTempDir();
    const stateDir = makeTempDir();
    writeFile(root, "src/modules/documents/a.ts", "export const a = 1;\n");
    writeFile(
      root,
      "src/modules/share-links/b.ts",
      `import { a } from "../documents/a.js";\n`,
    );
    const input = {
      relativePath: "src/modules/documents/a.ts",
      summarize: makeSummarizer(),
      workspaceRoot: root,
      files: { "src/modules/share-links/b.ts": [sym("b", ["REQ-b"])] },
      stateDir,
      sessionKey: "s",
    };
    const note = downstreamEditNote(input);
    expect(note?.ids).toEqual(["REQ-b"]);
    // Building it again still finds it: nothing was claimed.
    expect(downstreamEditNote(input)?.ids).toEqual(["REQ-b"]);
    expect(claimDownstreamNote(note as DownstreamNote, input)).toBe(true);
    expect(downstreamEditNote(input)).toBeUndefined();
    expect(claimDownstreamNote(note as DownstreamNote, input)).toBe(false);
    expect(downstreamEditText(input)).toBeUndefined();
  });

  test("downstreamEditText shows the note once, and withDownstreamNote adds it only where it fits the budget", () => {
    const root = makeTempDir();
    const stateDir = makeTempDir();
    writeFile(root, "src/modules/documents/a.ts", "export const a = 1;\n");
    writeFile(
      root,
      "src/modules/share-links/b.ts",
      `import { a } from "../documents/a.js";\n`,
    );
    const input = {
      relativePath: "src/modules/documents/a.ts",
      summarize: makeSummarizer(),
      workspaceRoot: root,
      files: { "src/modules/share-links/b.ts": [sym("b", ["REQ-b"])] },
      stateDir,
      sessionKey: "s",
    };
    const note = downstreamEditNote(input) as DownstreamNote;
    expect(withDownstreamNote("x".repeat(1190), note, input)).toBe(
      "x".repeat(1190),
    );
    // Nothing was claimed for the note that did not fit.
    expect(downstreamEditNote(input)?.ids).toEqual(["REQ-b"]);
    expect(snippetBudgetWith(note)).toBe(1200 - note.text.length - 1);
    expect(snippetBudgetWith(undefined)).toBe(1200);
    const fitted = withDownstreamNote("x".repeat(600), note, input);
    expect(fitted).toBe(`${"x".repeat(600)}\n${note.text}`);
    expect(downstreamEditText(input)).toBeUndefined();
    expect(withDownstreamNote("same", undefined, input)).toBe("same");
  });

  test("downstream rows take only the rows the code's own requirements leave, and never more than the event's cap", () => {
    const root = makeTempDir();
    const target = writeFile(
      root,
      "src/modules/documents/a.ts",
      "export const a = 1;\n",
    );
    writeFile(
      root,
      "src/modules/share-links/b.ts",
      `import { a } from "../documents/a.js";\n`,
    );
    const consumer = {
      "src/modules/share-links/b.ts": [
        sym("b", ["REQ-b1", "REQ-b2", "REQ-b3"]),
      ],
    };
    const read = (own: string[], stateKey: string) =>
      hookReadRows([{ absolute: target, directory: false }], {
        workspaceRoot: root,
        files: {
          ...consumer,
          "src/modules/documents/a.ts": [sym("a", own)],
        },
        isSource: () => true,
        summarize: makeSummarizer(),
        stateDir: makeTempDir(),
        sessionKey: stateKey,
      });
    const roomy = read(["REQ-a1"], "k1");
    expect(roomy?.ids).toEqual(["REQ-a1", "REQ-b1", "REQ-b2"]);
    const own = ["REQ-a1", "REQ-a2", "REQ-a3", "REQ-a4", "REQ-a5"];
    const full = read(own, "k2");
    expect(full?.ids).toEqual(own);
    expect(full?.text).not.toContain("used by");
  });
});

describe("downstream ranking by relevance", () => {
  const importer = (root: string, rel: string, extra = "") =>
    writeFile(
      root,
      rel,
      `import { trashDocument } from "../documents/documents.usecases.js";\n${extra}`,
    );

  function trashFixture() {
    const root = makeTempDir();
    importer(root, "src/files/ingestion-folders.ts");
    importer(root, "src/share-links/share-links.usecases.ts");
    const files = {
      "src/files/ingestion-folders.ts": [
        sym("ignoreFile", ["REQ-files-ignore"]),
      ],
      "src/share-links/share-links.usecases.ts": [
        sym("getShareLink", ["REQ-papra-share-link-410"]),
      ],
      "src/documents/documents.usecases.ts": [sym("trashDocument", [])],
    };
    const summarize = makeSummarizer({
      "REQ-files-ignore": {
        title: "Ingestion folder ignore patterns",
        statement: "Files matching an ignore pattern are never ingested.",
      },
      "REQ-papra-share-link-410": {
        title: "Share link of a trashed document",
        statement:
          "A public share link answers 410 Gone when its document is in the trash. The link itself is never deleted on trash.",
      },
    });
    return { root, files, summarize };
  }

  test("a requirement sharing words with the edited symbol beats one that sorts first by id", () => {
    const { root, files, summarize } = trashFixture();
    const base = {
      workspaceRoot: root,
      relativePath: "src/documents/documents.usecases.ts",
      files,
      summarize,
      maxResults: 1,
    };
    expect(downstreamFirmRequirements(base).map((hit) => hit.id)).toEqual([
      "REQ-files-ignore",
    ]);
    expect(
      downstreamFirmRequirements({
        ...base,
        inView: ["trashDocument"],
        contextTerms: ["documents.usecases"],
      }).map((hit) => hit.id),
    ).toEqual(["REQ-papra-share-link-410"]);
  });

  test("the edit note and the read rows rank by the symbols in view", () => {
    const { root, files, summarize } = trashFixture();
    const note = downstreamEditNote({
      relativePath: "src/documents/documents.usecases.ts",
      summarize,
      workspaceRoot: root,
      files,
      stateDir: undefined,
      sessionKey: "s",
    });
    expect(note?.ids[0]).toBe("REQ-papra-share-link-410");
  });

  test("splits camelCase and snake_case, drops stopwords and short words, stems plurals", () => {
    expect(
      [...meaningfulTerms("trashDocuments of the user_links")].sort(),
    ).toEqual(["document", "link", "trash", "user"]);
    expect([...meaningfulTerms("HTTPServer entries classes")].sort()).toEqual([
      "class",
      "entry",
      "http",
      "server",
    ]);
    expect(meaningfulTerms("is of a to").size).toBe(0);
  });

  test("equal relevance falls back to direct tier, then a referenced symbol, then id", () => {
    const root = makeTempDir();
    writeFile(
      root,
      "src/documents/a.ts",
      `import { other } from "./target.js";\n`,
    );
    writeFile(
      root,
      "src/documents/b.ts",
      `import { wanted } from "./target.js";\nwanted();\n`,
    );
    writeFile(
      root,
      "src/billing/m.ts",
      `import { x } from "../documents/z.js";\n`,
    );
    const files = {
      "src/documents/a.ts": [sym("a", ["REQ-a"])],
      "src/documents/b.ts": [sym("b", ["REQ-b"])],
      "src/billing/m.ts": [sym("m", ["REQ-0-module"])],
      "src/documents/target.ts": [sym("wanted", [])],
    };
    const hits = downstreamFirmRequirements({
      workspaceRoot: root,
      relativePath: "src/documents/target.ts",
      files,
      summarize: makeSummarizer({
        "REQ-a": { title: "Wanted rule a" },
        "REQ-b": { title: "Wanted rule b" },
        "REQ-0-module": { title: "Wanted rule module" },
      }),
      maxResults: 5,
      inView: ["wanted"],
    });
    expect(hits.map((hit) => hit.id)).toEqual([
      "REQ-b",
      "REQ-a",
      "REQ-0-module",
    ]);
    expect(hits.map((hit) => hit.tier)).toEqual(["direct", "direct", "module"]);
  });

  test("a 1,300-entry index cannot hide the relevant importer", () => {
    const root = makeTempDir();
    const files: Record<string, IndexedSymbol[]> = {};
    for (let i = 0; i < 1299; i++) {
      const rel = `src/noise/n${String(i).padStart(4, "0")}.ts`;
      writeFile(root, rel, `import { x } from "../elsewhere/x.js";\n`);
      files[rel] = [sym(`n${i}`, [`REQ-000-noise-${i}`])];
    }
    writeFile(
      root,
      "src/share-links/late.ts",
      `import { trashDocument } from "../documents/documents.usecases.js";\n`,
    );
    files["src/share-links/late.ts"] = [sym("late", ["REQ-zzz-share-link"])];
    const hits = downstreamFirmRequirements({
      workspaceRoot: root,
      relativePath: "src/documents/documents.usecases.ts",
      files,
      summarize: makeSummarizer({
        "REQ-zzz-share-link": { title: "Share link of a trashed document" },
      }),
      inView: ["trashDocument"],
    });
    expect(hits.map((hit) => hit.id)).toEqual(["REQ-zzz-share-link"]);
  });
});

describe("downstream relevance floor", () => {
  const target = "src/modules/documents/documents.repository.ts";
  function setup() {
    const root = makeTempDir();
    writeFile(root, target, "export function listDocuments() {}\n");
    const files: Record<string, IndexedSymbol[]> = {};
    for (const name of ["tags", "search", "sort", "share"]) {
      const rel = `src/modules/${name}/${name}.usecases.ts`;
      writeFile(
        root,
        rel,
        `import { listDocuments } from "../documents/documents.repository.js";\n`,
      );
      files[rel] = [sym(`${name}Use`, [`REQ-${name}`])];
    }
    return { root, files };
  }
  const titles = {
    "REQ-tags": { title: "Tags are unique per owner" },
    "REQ-search": { title: "Search ignores case" },
    "REQ-sort": { title: "Sort is stable" },
    "REQ-share": { title: "Share links list their documents" },
  };

  test("drops zero-overlap candidates even with free slots and keeps a one-term match", () => {
    const { root, files } = setup();
    const hits = downstreamFirmRequirements({
      workspaceRoot: root,
      relativePath: target,
      files,
      summarize: makeSummarizer(titles),
      maxResults: 4,
      inView: ["listDocuments"],
      contextTerms: ["documents.repository.ts"],
    });
    expect(hits.map((hit) => hit.id)).toEqual(["REQ-share"]);
  });

  test("a candidate sharing no term is dropped when it is the only one", () => {
    const { root, files } = setup();
    expect(
      downstreamFirmRequirements({
        workspaceRoot: root,
        relativePath: target,
        files: {
          "src/modules/tags/tags.usecases.ts":
            files["src/modules/tags/tags.usecases.ts"] ?? [],
        },
        summarize: makeSummarizer(titles),
        inView: ["listDocuments"],
      }),
    ).toEqual([]);
  });

  test("with no terms in view nothing is filtered", () => {
    const { root, files } = setup();
    const hits = downstreamFirmRequirements({
      workspaceRoot: root,
      relativePath: target,
      files,
      summarize: makeSummarizer(titles),
      maxResults: 4,
    });
    expect(hits.map((hit) => hit.id)).toEqual([
      "REQ-search",
      "REQ-share",
      "REQ-sort",
      "REQ-tags",
    ]);
  });

  test("read rows and the edit note both respect the floor", () => {
    const { root, files } = setup();
    files[target] = [sym("listDocuments", [])];
    const read = hookReadRows(
      [{ absolute: path.join(root, target), directory: false }],
      {
        workspaceRoot: root,
        files,
        isSource: () => true,
        summarize: makeSummarizer(titles),
        stateDir: makeTempDir(),
        sessionKey: "floor-read",
      },
    );
    expect(read?.ids).toEqual(["REQ-share"]);
    const note = downstreamEditNote({
      workspaceRoot: root,
      relativePath: target,
      files,
      summarize: makeSummarizer(titles),
      stateDir: makeTempDir(),
      sessionKey: "floor-edit",
    });
    expect(note?.ids).toEqual(["REQ-share"]);
  });
});

describe("downstream relevance by rarity", () => {
  const target = "src/modules/documents/documents.repository.ts";
  const view = {
    inView: ["softDeleteDocument", "getTrashedDocuments", "deletedAt"],
    contextTerms: ["documents.repository.ts"],
  };
  const rules: Record<string, Partial<EntitySummary>> = {
    "REQ-search": {
      title: "A plain search term matches document names",
      statement: "Searching documents by a plain term matches their names.",
    },
    "REQ-tags": {
      title: "Has-tags filter requires every tag",
      statement: "A document passes the has-tags filter only with each tag.",
    },
    "REQ-sort": {
      title: "Document sort falls back to import date",
      statement: "Documents with equal sort keys are ordered by import date.",
    },
    "REQ-content": {
      title: "Extracted document content is searchable",
      statement: "The text extracted from a document is indexed for search.",
    },
    "REQ-share": {
      title: "Share link of a trashed document stops working",
      statement: "A deleted document's share link returns gone.",
    },
  };

  /** `count` unrelated rules that all mention "document". */
  function fillers(count: number) {
    const summaries: Record<string, Partial<EntitySummary>> = {};
    const fillerIds: string[] = [];
    for (let i = 0; i < count; i++) {
      fillerIds.push(`REQ-z${i}`);
      summaries[`REQ-z${i}`] = { title: `Document filler rule ${i}` };
    }
    return { summaries, fillerIds };
  }

  /** One importer per rule, plus `extra` unrelated files that never import. */
  function setup(ids: string[], extra: string[] = []) {
    const root = makeTempDir();
    writeFile(root, target, "export function listDocuments() {}\n");
    const files: Record<string, IndexedSymbol[]> = {};
    for (const id of ids) {
      const rel = `src/modules/${id}/${id}.usecases.ts`;
      writeFile(
        root,
        rel,
        `import { listDocuments } from "../documents/documents.repository.js";\n`,
      );
      files[rel] = [sym(`${id}Use`, [id])];
    }
    for (const id of extra) {
      files[`src/other/${id}.ts`] = [sym(`${id}Use`, [id])];
    }
    return { root, files };
  }
  const run = (
    ids: string[],
    overrides: Record<string, Partial<EntitySummary>>,
    input: Partial<Parameters<typeof downstreamFirmRequirements>[0]> = view,
    extra: string[] = [],
  ) => {
    const { root, files } = setup(ids, extra);
    return downstreamFirmRequirements({
      workspaceRoot: root,
      relativePath: target,
      files,
      summarize: makeSummarizer(overrides),
      maxResults: 5,
      ...input,
    }).map((hit) => hit.id);
  };

  test("a word most rules share neither passes the floor nor outranks the rule that matters", () => {
    const ids = [
      "REQ-search",
      "REQ-tags",
      "REQ-sort",
      "REQ-content",
      "REQ-share",
    ];
    const { summaries, fillerIds } = fillers(8);
    expect(run(ids, { ...rules, ...summaries }, view, fillerIds)).toEqual([
      "REQ-share",
    ]);
  });

  test("with fewer than three module rules no word is common", () => {
    expect(run(["REQ-search", "REQ-tags"], rules)).toEqual([
      "REQ-search",
      "REQ-tags",
    ]);
  });

  test("when every word of the view is common all shared words still count", () => {
    const ids = [
      "REQ-search",
      "REQ-tags",
      "REQ-sort",
      "REQ-content",
      "REQ-share",
    ];
    const { summaries, fillerIds } = fillers(8);
    for (const id of ids)
      summaries[id] = { title: `Document rule ${id.slice(4)}` };
    expect(run(ids, summaries, { inView: ["documents"] }, fillerIds)).toEqual([
      "REQ-content",
      "REQ-search",
      "REQ-share",
      "REQ-sort",
      "REQ-tags",
    ]);
  });

  test("with no terms in view nothing is filtered", () => {
    const ids = [
      "REQ-search",
      "REQ-tags",
      "REQ-sort",
      "REQ-content",
      "REQ-share",
    ];
    expect(run(ids, rules, {}, fillers(8).fillerIds)).toHaveLength(5);
  });

  test("a word is common only among the module's own rules, not the index's", () => {
    const ids = ["REQ-share", "REQ-content"];
    const { summaries, fillerIds } = fillers(12);
    expect(run(ids, { ...rules, ...summaries }, view, fillerIds)).toEqual([
      "REQ-share",
      "REQ-content",
    ]);
  });
});

describe("downstream relevance by module-local rarity", () => {
  /** Files of `{ rel, ids }`; `importing` ones import the target. */
  function build(
    target: { rel: string; source: string },
    files: Array<{ rel: string; ids: string[]; imports?: string }>,
    titles: Record<string, string>,
    inView: string[],
    contextTerms: string[] = [],
  ) {
    const root = makeTempDir();
    writeFile(root, target.rel, target.source);
    const index: Record<string, IndexedSymbol[]> = {};
    for (const file of files) {
      writeFile(root, file.rel, file.imports ?? "export const x = 1;\n");
      index[file.rel] = file.ids.map((id) => sym(`${id}Fn`, [id]));
    }
    const summaries: Record<string, Partial<EntitySummary>> = {};
    for (const [id, title] of Object.entries(titles)) summaries[id] = { title };
    return downstreamFirmRequirements({
      workspaceRoot: root,
      relativePath: target.rel,
      files: index,
      summarize: makeSummarizer(summaries),
      maxResults: 20,
      inView,
      contextTerms,
    }).map((hit) => hit.id);
  }

  const invoice = {
    rel: "src/billing/invoice.ts",
    source: "export function formatInvoice() {}\n",
  };
  const importInvoice = `import { formatInvoice } from "./invoice.js";\n`;
  const mail = (count: number) => {
    const files: Array<{ rel: string; ids: string[] }> = [];
    const titles: Record<string, string> = {};
    for (let i = 0; i < count; i++) {
      files.push({ rel: `src/mail/m${i}.ts`, ids: [`REQ-mail-${i}`] });
      titles[`REQ-mail-${i}`] = `Mail template ${i} attaches the invoice`;
    }
    return { files, titles };
  };

  test("rules of an unrelated subsystem do not hide the only consumer", () => {
    const { files, titles } = mail(10);
    expect(
      build(
        invoice,
        [
          ...files,
          {
            rel: "src/billing/refund.ts",
            ids: ["REQ-refund"],
            imports: importInvoice,
          },
        ],
        {
          ...titles,
          "REQ-refund": "A refund never exceeds the invoice it refunds",
        },
        ["formatInvoice"],
      ),
    ).toEqual(["REQ-refund"]);
  });

  test("a rare word of the view that matches nothing keeps the common ones", () => {
    const files = [1, 2, 3].map((n) => ({
      rel: `src/billing/c${n}.ts`,
      ids: [1, 2, 3, 4].map((k) => `REQ-c${n}-${k}`),
      imports: importInvoice,
    }));
    const titles: Record<string, string> = {};
    for (const file of files)
      for (const id of file.ids) titles[id] = `Invoice ${id} is kept`;
    expect(build(invoice, files, titles, ["formatInvoice"])).toHaveLength(12);
  });

  test("a word shared by all of the module's rules still shows them when nothing else matches", () => {
    const { files, titles } = mail(12);
    const consumers = [1, 2, 3].map((n) => ({
      rel: `src/billing/c${n}.ts`,
      ids: [`REQ-c${n}`],
      imports: importInvoice,
    }));
    for (const file of consumers)
      titles[file.ids[0] ?? ""] = "Invoice totals add up";
    expect(
      build(invoice, [...files, ...consumers], titles, ["formatInvoice"]),
    ).toEqual(["REQ-c1", "REQ-c2", "REQ-c3"]);
  });

  test("a word in more than half of the module's rules is dropped when another rule matches", () => {
    const consumers = [1, 2, 3, 4].map((n) => ({
      rel: `src/billing/c${n}.ts`,
      ids: [`REQ-c${n}`],
      imports: importInvoice,
    }));
    const titles = {
      "REQ-c1": "Invoice totals add up",
      "REQ-c2": "Invoice dates are UTC",
      "REQ-c3": "Invoice ids are opaque",
      "REQ-c4": "Format of amounts keeps their currency",
    };
    expect(build(invoice, consumers, titles, ["formatInvoice"])).toEqual([
      "REQ-c4",
    ]);
  });

  test("the fan-in cap counts importers sharing any word, not only rare ones", () => {
    const money = {
      rel: "src/lib/money.ts",
      source: "export function roundAmountCents() {}\n",
    };
    const files: Array<{ rel: string; ids: string[]; imports: string }> = [];
    const titles: Record<string, string> = {};
    for (let i = 1; i <= 8; i++) {
      files.push({
        rel: `src/orders/o${i}.ts`,
        ids: [`REQ-o${i}`],
        imports: `import { roundAmountCents } from "../lib/money.js";\n`,
      });
      titles[`REQ-o${i}`] =
        i === 1
          ? "Order emails round the shipping estimate to whole days"
          : `Order screen ${i} shows the amount due`;
    }
    for (let i = 1; i <= 4; i++) {
      files.push({
        rel: `src/misc/m${i}.ts`,
        ids: [`REQ-m${i}`],
        imports: "export const x = 1;\n",
      });
      titles[`REQ-m${i}`] = `Export ${i} lists the amount per line`;
    }
    expect(build(money, files, titles, ["roundAmountCents"])).toEqual([]);
  });
});
