import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  downstreamFirmRequirements,
  resolvedRelativeImports,
} from "../src/downstream-consumers.js";
import type { EntitySummary, IndexedSymbol } from "../src/knowledge-index.js";
import { hookReadRows } from "../src/read-context.js";
import { editKnowledgeContext } from "../src/snippets.js";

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
  return { title, line: 1, endLine: 10, implements: reqs, coveredBy: [] };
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
    expect(ctx?.text).toContain("[downstream]");
    expect(ctx?.text).toContain("REQ-share-link-survives-trash");
    expect(ctx?.text).toContain(
      "src/modules/share-links/share-links.usecases.ts",
    );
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
      summarize: makeSummarizer(),
      stateDir,
      sessionId: "edit-sess-1",
      workspaceRoot: root,
      files,
    });
    expect(first).toContain("Downstream consumers with firm requirements:");
    expect(first).toContain("[downstream]");
    expect(first).toContain("REQ-share-link-survives-trash");

    // Repeated edit in the same session does not re-emit the same downstream requirement.
    const second = editKnowledgeContext({
      relativePaths: ["src/modules/documents/documents.usecases.ts"],
      symbolsFor: () => [],
      summarize: makeSummarizer(),
      stateDir,
      sessionId: "edit-sess-1",
      workspaceRoot: root,
      files,
    });
    expect(second).toBeUndefined();
  });
});
