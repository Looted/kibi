import { afterEach, describe, expect, test } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { refreshManifestCoordinates } from "../../src/commands/sync/manifest.js";
import {
  type ImplementedByDeps,
  executeUpsertRequest,
} from "../../src/operations/mutation/implemented-by.js";
import {
  assertRecordFields,
  recordUpsertPayload,
} from "../../src/operations/mutation/record.js";
import type { UpsertInput } from "../../src/operations/mutation/types.js";
import type { OperationContext } from "../../src/public/operations/runtime-types.js";
import { createPendingSymbolDiagnostics } from "../../src/traceability/staged-diagnostics.js";

const tempRoots: string[] = [];
afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

function makeContext(files: Record<string, string>): OperationContext {
  const root = "/workspace";
  return {
    workspaceRoot: root,
    fs: {
      readFile: async (filePath: string) => {
        const rel = path.relative(root, filePath).replace(/\\/g, "/");
        if (!(rel in files))
          throw Object.assign(new Error(`ENOENT: ${rel}`), { code: "ENOENT" });
        return files[rel] as string;
      },
      stat: async (filePath: string) => {
        const rel = path.relative(root, filePath).replace(/\\/g, "/");
        if (!(rel in files)) throw new Error(`ENOENT: ${rel}`);
        return { isFile: () => true } as ReturnType<
          NonNullable<OperationContext["fs"]>["stat"]
        > extends Promise<infer T>
          ? T
          : never;
      },
    } as OperationContext["fs"],
  } as OperationContext;
}

describe("durable pending symbol links (D2)", () => {
  test("kb_record forwards code[].planned: true into implementedBy[].planned: true while keeping symbol required", () => {
    expect(() =>
      assertRecordFields({
        statement: "Deleted documents must return 410.",
        why: "User asked for tombstones.",
        saidBy: "user",
        quote: "deleted documents must return 410",
        code: [
          {
            file: "src/routes/documents.ts",
            symbol: "setupDeletedRoute",
            planned: true,
          },
        ],
      }),
    ).not.toThrow();

    const payload = recordUpsertPayload(
      {
        statement: "Deleted documents must return 410.",
        why: "User asked for tombstones.",
        saidBy: "user",
        quote: "deleted documents must return 410",
        code: [
          {
            file: "src/routes/documents.ts",
            symbol: "setupDeletedRoute",
            planned: true,
          },
        ],
      },
      "REQ-deleted-documents-return-410",
    );
    expect(payload.implementedBy).toEqual([
      {
        sourceFile: "src/routes/documents.ts",
        symbol: "setupDeletedRoute",
        planned: true,
      },
    ]);
  });

  test("implementedBy with planned: true writes a durable pending symbol when file or declaration does not exist yet, while omitting planned still refuses", async () => {
    const written: UpsertInput[] = [];
    const deps = {
      validate: async (input: UpsertInput) => ({
        validated: {
          entity: { id: input.id, type: input.type },
          relationships: [],
        },
        derivedFields: [],
        inventoryApplied: [],
      }),
      execute: async (input: UpsertInput) => {
        written.push(input);
        return {
          content: [{ type: "text", text: "ok" }],
          structuredContent: {
            created: 1,
            updated: 0,
            relationships_created: input.relationships?.length ?? 0,
            warnings: [],
          },
        };
      },
      storedSymbols: async () => [],
      pluginDeclarations: async () => ({
        candidates: [],
        aliases: new Map<string, string>(),
      }),
      captureReads: () => ({
        currentRequirements: async () => [],
        relatedRequirements: async () => [],
        allSymbols: async () => [],
        entity: async () => undefined,
      }),
      codeOrigin: () => undefined,
      quantityWarnings: () => [],
      schemaObjects: async () => undefined,
    } as unknown as ImplementedByDeps;

    const req = (planned?: boolean): UpsertInput => ({
      type: "req",
      id: "REQ-deleted-documents-return-410",
      properties: { title: "Deleted documents return 410", status: "open" },
      implementedBy: [
        {
          sourceFile: "src/routes/documents.ts",
          symbol: "setupDeletedRoute",
          ...(planned !== undefined ? { planned } : {}),
        },
      ],
    });

    // Without planned: true, missing file is still refused.
    await expect(
      executeUpsertRequest(req(), makeContext({}), deps),
    ).rejects.toThrow("cannot be read");

    // With planned: true, missing file succeeds and writes a pending symbol.
    const result = await executeUpsertRequest(req(true), makeContext({}), deps);
    expect(result.structuredContent?.implementedBy).toEqual([
      {
        sourceFile: "src/routes/documents.ts",
        symbol: "setupDeletedRoute",
        symbolId: "SYM-documents-setup-deleted-route",
        created: true,
        pending: true,
      },
    ]);
    const symbolWrite = written.find((w) => w.type === "symbol");
    expect(symbolWrite?.properties.status).toBe("pending");
    expect(symbolWrite?.properties.symbol_role).toBe("behavioral");
    expect(symbolWrite?.relationships).toEqual([
      {
        type: "implements",
        from: "SYM-documents-setup-deleted-route",
        to: "REQ-deleted-documents-return-410",
      },
    ]);
  });

  test("refreshManifestCoordinates keeps pending symbols clean before code exists and promotes them to active once the declaration exists", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "kibi-pending-sync-"));
    tempRoots.push(root);
    mkdirSync(path.join(root, ".kb"), { recursive: true });
    mkdirSync(path.join(root, "src"), { recursive: true });
    const manifestPath = path.join(root, ".kb", "symbols.yaml");
    writeFileSync(
      manifestPath,
      [
        "symbols:",
        "  - id: SYM-routes-setup-deleted",
        "    title: setupDeletedRoute",
        "    sourceFile: src/routes.ts",
        "    status: pending",
        "    symbol_role: behavioral",
        "",
      ].join("\n"),
    );

    // Before code exists: stays pending and blocks commit.
    await refreshManifestCoordinates(manifestPath, root, {
      incremental: true,
      quiet: true,
    });
    expect(readFileSync(manifestPath, "utf8")).toContain("status: pending");
    const blocked = createPendingSymbolDiagnostics(
      [
        {
          entity: {
            id: "SYM-routes-setup-deleted",
            title: "setupDeletedRoute",
            status: "pending",
          },
          sourceFile: "src/routes.ts",
        },
      ],
      ".kb/symbols.yaml",
    );
    expect(blocked).toHaveLength(1);
    expect(blocked[0]?.id).toBe("pending_symbol_unresolved");
    expect(blocked[0]?.blocking).toBe(true);

    // Once code exists: explicit coordinate refresh promotes pending -> active and populates coordinates.
    writeFileSync(
      path.join(root, "src", "routes.ts"),
      "export function setupDeletedRoute() {\n  return 410;\n}\n",
    );
    await refreshManifestCoordinates(manifestPath, root, {
      refreshSymbolCoordinates: true,
      quiet: true,
    });
    const updatedManifest = readFileSync(manifestPath, "utf8");
    expect(updatedManifest).toContain("status: active");
    expect(updatedManifest).not.toContain("status: pending");
    expect(
      createPendingSymbolDiagnostics(
        [
          {
            entity: {
              id: "SYM-routes-setup-deleted",
              title: "setupDeletedRoute",
              status: "active",
            },
            sourceFile: "src/routes.ts",
          },
        ],
        ".kb/symbols.yaml",
      ),
    ).toEqual([]);
  });
});
