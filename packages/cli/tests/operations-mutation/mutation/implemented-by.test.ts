import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os, { tmpdir } from "node:os";
import path, { dirname, join } from "node:path";
import {
  InputError,
  KbRejection,
  OperationError,
} from "../../../src/cli-errors.js";
import type { CaptureReads } from "../../../src/operations/mutation/capture.js";
import * as capture from "../../../src/operations/mutation/capture.js";
import * as configLinks from "../../../src/operations/mutation/config-links.js";
import {
  IMPLEMENTED_BY_DEPS,
  type ImplementedByDeps,
  type PluginDeclarations,
  WRITTEN_REQUIREMENT,
  declaresExactly,
  executeUpsertRequest,
  fileDeclarations,
  isUnresolvedSymbol,
  listed,
  pluginDeclarations,
  predatingCodeWarnings,
  symbolChoice,
  upsertRetry,
  withDryRunRetry,
  writtenRequirementOf,
} from "../../../src/operations/mutation/implemented-by.js";
import { quantityWarnings } from "../../../src/operations/mutation/quantity-warnings.js";
import { REASON_PLACEMENT_ISSUE } from "../../../src/operations/mutation/reason-placement.js";
import { RELATIONSHIP_SOURCE_MISMATCH_ISSUE } from "../../../src/operations/mutation/relationships.js";
import { SUPERSEDE_REASON_ISSUE } from "../../../src/operations/mutation/supersede-reason.js";
import * as supersedeReason from "../../../src/operations/mutation/supersede-reason.js";
import type {
  UpsertInput,
  UpsertPayload,
} from "../../../src/operations/mutation/types.js";
import { RELATIONSHIP_SHAPE_ISSUE } from "../../../src/operations/mutation/upsert-input.js";
import { refusedDryRun } from "../../../src/operations/mutation/upsert.js";
import { FIRM_REF_ISSUE } from "../../../src/operations/mutation/upsert.js";
import * as maintenance from "../../../src/plugins/maintenance-source-analysis.js";
import * as discovery from "../../../src/public/operations/discovery-entities.js";
import { RETRY_REASON } from "../../../src/public/operations/input-recovery.js";
import type {
  FilesystemPort,
  OperationContext,
} from "../../../src/public/operations/runtime-types.js";
import type { OperationResult } from "../../../src/public/operations/types.js";

// A workspace root that does not exist, so path resolution stays lexical.
const ROOT = "/kibi-implemented-by-root-none";
const SOURCE = `export function expireKey(createdAt: number): boolean {
  return createdAt > 0;
}
export class KeyStore {
  rotate(): void {}
  revoke(): void {}
}
export class Audit {
  rotate(): void {}
}
`;

function contextWith(files: Record<string, string>): OperationContext {
  const fs = {
    readFile: async (absolute: string) => {
      const relative = absolute.slice(ROOT.length + 1);
      const content = files[relative];
      if (content === undefined)
        throw Object.assign(new Error(`ENOENT: ${absolute}`), {
          code: "ENOENT",
        });
      return content;
    },
  } as unknown as FilesystemPort;
  return {
    workspaceRoot: ROOT,
    signal: new AbortController().signal,
    clock: () => new Date(0),
    fs,
  };
}

const CONTEXT = contextWith({
  "src/keys.ts": SOURCE,
  "src/empty.ts": "",
  "src/a.go": "package a\nfunc Add(a, b int) int { return a + b }\n",
});

function payload(extra: Partial<UpsertPayload> = {}): UpsertPayload {
  return {
    created: 1,
    updated: 0,
    relationships_created: 1,
    warnings: [],
    ...extra,
  };
}

type Recorded = {
  executed: UpsertInput[];
  validated: { input: UpsertInput; staged: unknown }[];
};

function deps(
  options: {
    stored?: Record<string, unknown>[];
    preview?: Record<string, unknown>;
    failSymbol?: string;
    empty?: boolean;
    reads?: CaptureReads;
    quantity?: string[];
    plugin?: PluginDeclarations;
    schema?: Awaited<ReturnType<ImplementedByDeps["schemaObjects"]>>;
  } = {},
): ImplementedByDeps & { calls: Recorded } {
  const calls: Recorded = { executed: [], validated: [] };
  return {
    calls,
    execute: async (input) => {
      calls.executed.push(input);
      if (options.empty === true)
        return { content: [] } as OperationResult<UpsertPayload>;
      if (input.id === options.failSymbol) throw new Error("disk full");
      if (input.dryRun === true)
        return {
          content: [{ type: "text", text: "preview" }],
          structuredContent: (options.preview ?? {
            valid: true,
            errors: [],
            warnings: [],
          }) as unknown as UpsertPayload,
        };
      return {
        content: [{ type: "text", text: `wrote ${input.id}` }],
        structuredContent: payload({ warnings: [`warned ${input.id}`] }),
      };
    },
    validate: (async (
      input: UpsertInput,
      _context: unknown,
      opts?: unknown,
    ) => {
      calls.validated.push({
        input,
        staged: (opts as { staged?: unknown } | undefined)?.staged,
      });
      return {
        validated: {
          entity: { id: input.id, type: input.type },
          relationships: [{ type: "specified_by", from: input.id, to: "S" }],
        },
      };
    }) as unknown as ImplementedByDeps["validate"],
    storedSymbols: async () => options.stored ?? [],
    captureReads: () => options.reads,
    quantityWarnings: () => options.quantity ?? [],
    pluginDeclarations: async () =>
      options.plugin ?? { candidates: [], aliases: new Map() },
    schemaObjects: async (_root, file) =>
      file.startsWith("db/") ? options.schema : undefined,
  };
}

function req(implementedBy: unknown, extra: Partial<UpsertInput> = {}) {
  return {
    type: "req",
    id: "REQ-key-expiry",
    properties: { title: "Keys expire", status: "open" },
    implementedBy,
    ...extra,
  } as UpsertInput;
}

async function rejection(attempt: Promise<unknown>): Promise<KbRejection> {
  try {
    await attempt;
  } catch (error) {
    if (error instanceof KbRejection) return error;
    throw error;
  }
  throw new Error("expected a refusal");
}

function refusal(
  input: UpsertInput,
  using: ImplementedByDeps = deps(),
): Promise<KbRejection> {
  return rejection(executeUpsertRequest(input, CONTEXT, using));
}

describe("executeUpsertRequest", () => {
  test("a write without implementedBy is the plain upsert", async () => {
    const using = deps();
    const input = { type: "fact", id: "F", properties: {} } as UpsertInput;
    const result = await executeUpsertRequest(input, CONTEXT, using);
    expect(using.calls.executed).toEqual([input]);
    expect(result.structuredContent?.implementedBy).toBeUndefined();
  });

  test("refuses malformed entries and entries on other entity types", async () => {
    expect((await refusal(req([]))).message).toContain(
      "implementedBy must be a non-empty array",
    );
    expect((await refusal(req("src/keys.ts"))).message).toContain(
      "non-empty array",
    );
    const scenario = await refusal(
      req([{ sourceFile: "src/keys.ts", symbol: "expireKey" }], {
        type: "scenario",
      }),
    );
    expect(scenario.message).toContain("accepted only on a requirement");
    expect(scenario.code).toBe("VALIDATION_FAILED");
    expect(scenario.issues).toEqual([
      { rule: "implemented_by_unresolved", field: "implementedBy" },
    ]);
    for (const entry of [
      { sourceFile: "src/keys.ts" },
      { sourceFile: "src/keys.ts", symbol: "  " },
      { sourceFile: "", symbol: "expireKey" },
      { sourceFile: "  ", symbol: "expireKey" },
      null,
    ])
      expect((await refusal(req([entry]))).message).toContain(
        "a whole file is never an implements link",
      );
  });

  test("refuses a coveredBy that is not a list of test ids", async () => {
    for (const coveredBy of ["TEST-a", [""], ["  "], [3], null])
      expect(
        (
          await refusal(
            req([
              { sourceFile: "src/keys.ts", symbol: "expireKey", coveredBy },
            ]),
          )
        ).message,
      ).toBe(
        "Upsert of REQ-key-expiry rejected: implementedBy[0].coveredBy must be an array of test ids.",
      );
  });

  test("links each coveredBy test with covered_by, once", async () => {
    const using = deps({
      stored: [
        { id: "SYM-expiry", title: "expireKey", sourceFile: "src/keys.ts" },
      ],
    });
    await executeUpsertRequest(
      req([
        {
          sourceFile: "src/keys.ts",
          symbol: "expireKey",
          coveredBy: [" TEST-key-expiry ", "TEST-key-expiry", "TEST-keys"],
        },
        { sourceFile: "src/keys.ts", symbol: "KeyStore.rotate", coveredBy: [] },
      ]),
      CONTEXT,
      using,
    );
    expect(using.calls.executed[1]?.relationships).toEqual([
      { type: "implements", from: "SYM-expiry", to: "REQ-key-expiry" },
      { type: "covered_by", from: "SYM-expiry", to: "TEST-key-expiry" },
      { type: "covered_by", from: "SYM-expiry", to: "TEST-keys" },
    ]);
    expect(using.calls.executed[2]?.relationships).toEqual([
      {
        type: "implements",
        from: "SYM-keys-key-store-rotate",
        to: "REQ-key-expiry",
      },
    ]);
  });

  test("refuses a file outside the workspace or one it cannot read", async () => {
    expect(
      (await refusal(req([{ sourceFile: "../keys.ts", symbol: "expireKey" }])))
        .message,
    ).toContain("is not a file inside the workspace");
    expect(
      (await refusal(req([{ sourceFile: "src/gone.ts", symbol: "expireKey" }])))
        .message,
    ).toContain("src/gone.ts, which cannot be read");
  });

  test("refuses a name the file does not declare, naming the candidates", async () => {
    const missing = await refusal(
      req([{ sourceFile: "src/keys.ts", symbol: "expire" }]),
    );
    expect(missing.message).toContain(
      "implementedBy symbol expire resolves to no declaration in src/keys.ts. Candidates: expireKey, Audit.rotate, KeyStore.revoke, KeyStore.rotate.",
    );
    const shared = await refusal(
      req([{ sourceFile: "src/keys.ts", symbol: "rotate" }]),
    );
    expect(shared.message).toContain(
      "names 2 declarations in src/keys.ts; name one as Class.method. Candidates: Audit.rotate, KeyStore.rotate.",
    );
    const empty = await refusal(
      req([{ sourceFile: "src/empty.ts", symbol: "expireKey" }]),
    );
    expect(empty.message).toContain("Candidates: none.");
  });

  test("refuses a class whose behavior lives in its methods", async () => {
    const coarse = await refusal(
      req([{ sourceFile: "src/keys.ts", symbol: "KeyStore" }]),
    );
    expect(coarse.message).toContain(
      "implementedBy symbol KeyStore in src/keys.ts is a coarse link; link the declarations that implement the requirement instead. Candidates: KeyStore.revoke, KeyStore.rotate.",
    );
  });

  test("lists at most ten candidates", async () => {
    const many = Array.from(
      { length: 12 },
      (_, index) => `export function f${String(index).padStart(2, "0")}() {}`,
    ).join("\n");
    const error = await executeUpsertRequest(
      req([{ sourceFile: "src/many.ts", symbol: "g" }]),
      contextWith({ "src/many.ts": many }),
      deps(),
    ).catch((caught: Error) => caught);
    const message = (error as Error).message;
    expect(message).toContain("f09, and 2 more.");
  });

  test("validates everything first, then writes the requirement and a new symbol", async () => {
    const using = deps();
    const result = await executeUpsertRequest(
      req([
        { sourceFile: "./src/keys.ts", symbol: "expireKey" },
        { sourceFile: "src/keys.ts", symbol: "KeyStore.rotate" },
      ]),
      CONTEXT,
      using,
    );
    const symbolInput = {
      type: "symbol",
      id: "SYM-keys-expire-key",
      properties: {
        title: "expireKey",
        sourceFile: "src/keys.ts",
        status: "active",
        symbol_role: "behavioral",
      },
      relationships: [
        {
          type: "implements",
          from: "SYM-keys-expire-key",
          to: "REQ-key-expiry",
        },
      ],
    };
    const requirement = {
      type: "req",
      id: "REQ-key-expiry",
      properties: { title: "Keys expire", status: "open" },
    };
    expect(using.calls.validated.map((call) => call.input.id)).toEqual([
      "REQ-key-expiry",
      "SYM-keys-expire-key",
      "SYM-keys-key-store-rotate",
    ]);
    expect(using.calls.validated[0]?.staged).toBeUndefined();
    expect(using.calls.validated[1]?.input).toEqual(symbolInput);
    const staged = using.calls.validated[1]?.staged as {
      entities: Map<string, unknown>;
      relationships: unknown[];
    };
    expect([...staged.entities.entries()]).toEqual([
      ["REQ-key-expiry", { id: "REQ-key-expiry", type: "req" }],
    ]);
    expect(staged.relationships).toEqual([
      { type: "specified_by", from: "REQ-key-expiry", to: "S" },
    ]);
    expect(using.calls.executed).toEqual([
      requirement,
      symbolInput,
      expect.objectContaining({ id: "SYM-keys-key-store-rotate" }),
    ] as UpsertInput[]);
    expect(result.structuredContent).toEqual({
      ...payload(),
      created: 3,
      relationships_created: 3,
      warnings: [
        "warned REQ-key-expiry",
        "warned SYM-keys-expire-key",
        "warned SYM-keys-key-store-rotate",
      ],
      implementedBy: [
        {
          sourceFile: "src/keys.ts",
          symbol: "expireKey",
          symbolId: "SYM-keys-expire-key",
          created: true,
        },
        {
          sourceFile: "src/keys.ts",
          symbol: "KeyStore.rotate",
          symbolId: "SYM-keys-key-store-rotate",
          created: true,
        },
      ],
    });
    expect(result.content.at(-1)).toEqual({
      type: "text",
      text: "Linked 2 implementing symbol(s): SYM-keys-expire-key (new), SYM-keys-key-store-rotate (new).",
    });
  });

  test("reuses the stored symbol of the declaration and keeps its status", async () => {
    const using = deps({
      stored: [
        { id: "SYM-other", title: "expireKey", sourceFile: "src/other.ts" },
        {
          id: "SYM-store",
          title: "KeyStore.rotate",
          sourceFile: "src/keys.ts",
        },
        {
          id: "SYM-expiry",
          title: "expireKey",
          sourceFile: "./src/keys.ts",
          status: "draft",
        },
        { id: "SYM-no-file", title: "expireKey" },
      ],
    });
    const result = await executeUpsertRequest(
      req([{ sourceFile: "src/keys.ts", symbol: "expireKey" }]),
      CONTEXT,
      using,
    );
    expect(using.calls.executed[1]).toEqual({
      type: "symbol",
      id: "SYM-expiry",
      properties: { title: "expireKey", status: "draft" },
      relationships: [
        { type: "implements", from: "SYM-expiry", to: "REQ-key-expiry" },
      ],
    });
    expect(result.structuredContent?.implementedBy).toEqual([
      {
        sourceFile: "src/keys.ts",
        symbol: "expireKey",
        symbolId: "SYM-expiry",
        created: false,
      },
    ]);
    expect(result.content.at(-1)).toEqual({
      type: "text",
      text: "Linked 1 implementing symbol(s): SYM-expiry.",
    });
    const statusless = deps({
      stored: [
        { id: "SYM-expiry", title: "expireKey", sourceFile: "src/keys.ts" },
      ],
    });
    await executeUpsertRequest(
      req([{ sourceFile: "src/keys.ts", symbol: "expireKey" }]),
      CONTEXT,
      statusless,
    );
    expect(statusless.calls.executed[1]?.properties).toStrictEqual({
      title: "expireKey",
    });
  });

  test("refuses a declaration with several symbol entities", async () => {
    const twice = deps({
      stored: [
        { id: "SYM-a", title: "expireKey", sourceFile: "src/keys.ts" },
        { id: "SYM-b", title: "expireKey", sourceFile: "src/keys.ts" },
      ],
    });
    const error = await refusal(
      req([{ sourceFile: "src/keys.ts", symbol: "expireKey" }]),
      twice,
    );
    expect(error.message).toContain(
      "has several symbol entities (SYM-a, SYM-b)",
    );
    expect(twice.calls.executed).toEqual([]);
  });

  test("takes the first free symbol id, then numbers the file-qualified one", async () => {
    const taken = (ids: string[]) =>
      deps({ stored: ids.map((id) => ({ id, title: "x", sourceFile: "y" })) });
    const second = taken(["SYM-keys-expire-key"]);
    await executeUpsertRequest(
      req([{ sourceFile: "src/keys.ts", symbol: "expireKey" }]),
      CONTEXT,
      second,
    );
    expect(second.calls.executed[1]?.id).toBe("SYM-src-keys-expire-key");
    // Two entries of one write never share a minted id.
    const both = deps();
    await executeUpsertRequest(
      req([
        { sourceFile: "src/keys.ts", symbol: "expireKey" },
        { sourceFile: "lib/keys.ts", symbol: "expireKey" },
      ]),
      contextWith({ "src/keys.ts": SOURCE, "lib/keys.ts": SOURCE }),
      both,
    );
    expect(both.calls.executed.map((input) => input.id)).toEqual([
      "REQ-key-expiry",
      "SYM-keys-expire-key",
      "SYM-lib-keys-expire-key",
    ]);
    // For src/keys.ts the path-qualified id is the directory-qualified one.
    const numbered = taken([
      "SYM-keys-expire-key",
      "SYM-src-keys-expire-key",
      "SYM-keys-expire-key-2",
    ]);
    await executeUpsertRequest(
      req([{ sourceFile: "src/keys.ts", symbol: "expireKey" }]),
      CONTEXT,
      numbered,
    );
    expect(numbered.calls.executed[1]?.id).toBe("SYM-keys-expire-key-3");
    const nested = taken(["SYM-keys-expire-key", "SYM-b-keys-expire-key"]);
    await executeUpsertRequest(
      req([{ sourceFile: "a/b/keys.ts", symbol: "expireKey" }]),
      contextWith({ "a/b/keys.ts": SOURCE }),
      nested,
    );
    expect(nested.calls.executed[1]?.id).toBe("SYM-a-b-keys-expire-key");
  });

  test("a dry run previews the links and writes no symbol", async () => {
    const using = deps();
    const result = await executeUpsertRequest(
      req([{ sourceFile: "src/keys.ts", symbol: "expireKey" }], {
        dryRun: true,
      }),
      CONTEXT,
      using,
    );
    expect(using.calls.executed).toEqual([
      expect.objectContaining({ id: "REQ-key-expiry", dryRun: true }),
    ] as UpsertInput[]);
    expect(using.calls.validated.map((call) => call.input.id)).toEqual([
      "REQ-key-expiry",
      "SYM-keys-expire-key",
    ]);
    expect(using.calls.validated[0]?.input.dryRun).toBeUndefined();
    expect(result.structuredContent).toEqual({
      valid: true,
      errors: [],
      warnings: [],
      implementedBy: [
        {
          sourceFile: "src/keys.ts",
          symbol: "expireKey",
          symbolId: "SYM-keys-expire-key",
          created: true,
        },
      ],
    } as unknown as UpsertPayload);

    const invalid = deps({ preview: { valid: false, errors: ["bad"] } });
    const refused = await executeUpsertRequest(
      req([{ sourceFile: "src/keys.ts", symbol: "expireKey" }], {
        dryRun: true,
      }),
      CONTEXT,
      invalid,
    );
    expect(refused.structuredContent).toEqual({
      valid: false,
      errors: ["bad"],
    } as unknown as UpsertPayload);
    expect(invalid.calls.validated).toEqual([]);
  });

  test("a failed symbol write names what was written and what is left", async () => {
    const using = deps({ failSymbol: "SYM-keys-key-store-rotate" });
    const error = await executeUpsertRequest(
      req([
        { sourceFile: "src/keys.ts", symbol: "expireKey" },
        { sourceFile: "src/keys.ts", symbol: "KeyStore.rotate" },
      ]),
      CONTEXT,
      using,
    ).catch((caught: Error) => caught);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain(
      "REQ-key-expiry was written, and 1 of 2 implementedBy link(s) with it; linking KeyStore.rotate in src/keys.ts failed: disk full. Upsert the remaining symbol payloads to finish: [",
    );
    expect((error as Error).message).toContain(
      '"id":"SYM-keys-key-store-rotate"',
    );
    expect((error as Error).message).not.toContain(
      '"id":"SYM-keys-expire-key"',
    );
    expect((error as Error).cause).toBeInstanceOf(Error);
    const thrown: ImplementedByDeps = {
      ...deps({ failSymbol: "SYM-keys-expire-key" }),
      execute: (async (input: UpsertInput) => {
        if (input.type === "symbol") throw "offline";
        return { content: [], structuredContent: payload() };
      }) as ImplementedByDeps["execute"],
    };
    const nonError = await executeUpsertRequest(
      req([{ sourceFile: "src/keys.ts", symbol: "expireKey" }]),
      CONTEXT,
      thrown,
    ).catch((caught: Error) => caught);
    expect((nonError as Error).message).toContain("failed: offline.");
  });

  test("a result without a payload is a fault", async () => {
    const error = await executeUpsertRequest(
      req([{ sourceFile: "src/keys.ts", symbol: "expireKey" }]),
      CONTEXT,
      deps({ empty: true }),
    ).catch((caught: Error) => caught);
    expect((error as Error).message).toBe("kb_upsert returned no payload");
  });

  test("a written requirement gets its why applied, the steps left, the person's decisions and the requirements on the same terms", async () => {
    const reads: CaptureReads = {
      // A firm requirement whose claim is not modeled yet, next to a
      // current one on the same subject: the pair's verdict is the person's.
      entity: async (id) =>
        id === "REQ-key-expiry"
          ? {
              title: "Keys expire",
              status: "open",
              firmness: "firm",
              required_evidence: "asserted",
              semantic_inventory: [{ claim_key: "C1", status: "missing" }],
            }
          : undefined,
      exists: async () => false,
      implementingSymbols: async () => [],
      scenarios: async () => [],
      covered: async () => true,
      tested: async () => true,
      neighbours: async () => [{ id: "REQ-key-age", title: "Keys age out" }],
      proofIntegration: async () => true,
      subjectGaps: async () => [
        {
          claimKey: "C1",
          claimText: "c",
          candidates: ["keys"],
          labels: ["keys"],
        },
      ],
      currentRequirements: async () => [
        {
          id: "REQ-key-age",
          title: "Keys expire",
          semanticText: "Keys expire after 90 days.",
        },
      ],
    };
    const using = deps({ reads });
    const result = await executeUpsertRequest(
      req(undefined, {
        implementedBy: undefined,
        why: "Leaked keys stay valid.",
      }),
      CONTEXT,
      using,
    );
    expect(using.calls.executed[0]?.properties).toMatchObject({
      rationale: "Leaked keys stay valid.",
    });
    expect(using.calls.executed[0]).not.toHaveProperty("why");
    expect(result.structuredContent?.warnings).toEqual([
      "warned REQ-key-expiry",
    ]);
    expect(
      result.structuredContent?.nextActions?.map((step) => step.code),
    ).toEqual([
      "claim-subject-missing",
      "related-requirement-unmodeled",
      "missing_logic_grounding",
    ]);
    expect(result.structuredContent?.relatedRequirements).toEqual([
      { id: "REQ-key-age", statement: "Keys expire after 90 days." },
    ]);
    // The person's own words approve the statement; only the firm pair's
    // verdict is theirs to settle.
    expect(
      result.structuredContent?.approvalsNeeded?.map((ask) => ask.kind),
    ).toEqual(["pair_review"]);
    const steps = result.structuredContent?.nextActions ?? [];
    expect(result.content.map((part) => part.text)).toEqual([
      "wrote REQ-key-expiry",
      [
        "Left before kb_check passes: 3 step(s), also in nextActions:",
        ...steps.map(
          (step, index) =>
            `${index + 1}. ${step.operation} (${step.code}): ${step.reason} Input: ${JSON.stringify(step.input)}`,
        ),
      ].join("\n"),
      "Only the person can settle these; put them to the person in one question, not one per check result (also in approvalsNeeded):\n1. Do REQ-key-expiry and REQ-key-age both hold as written, and is the agent's verdict on the pair right? The person's name goes in that review's approved_by.",
      "Current requirements on the same terms: REQ-key-age. If REQ-key-expiry replaces one, add a supersedes link to it and close it.",
    ]);

    // Nothing left and nothing related adds nothing.
    const quiet = await executeUpsertRequest(
      req(undefined, { implementedBy: undefined }),
      CONTEXT,
      deps({
        reads: {
          ...reads,
          entity: async (id) =>
            id === "REQ-key-expiry"
              ? { title: "Keys expire", status: "open" }
              : undefined,
          subjectGaps: async () => [],
          currentRequirements: async () => [],
        },
      }),
    );
    expect(quiet.content.map((part) => part.text)).toEqual([
      "wrote REQ-key-expiry",
    ]);
    expect(quiet.structuredContent).not.toHaveProperty("nextActions");
    expect(quiet.structuredContent).not.toHaveProperty("approvalsNeeded");
    expect(quiet.structuredContent).not.toHaveProperty("relatedRequirements");

    // A store that fails a follow-up read leaves the write's own result.
    const failing = await executeUpsertRequest(
      req(undefined, { implementedBy: undefined }),
      CONTEXT,
      deps({
        reads: {
          ...reads,
          entity: async () => {
            throw new Error("Query failed");
          },
          currentRequirements: async () => [],
        },
      }),
    );
    expect(failing.structuredContent?.warnings).toEqual([
      "warned REQ-key-expiry",
    ]);
    expect(failing.structuredContent).not.toHaveProperty("nextActions");

    // A dry run, a write needing repair and another type get no follow-up.
    const dry = await executeUpsertRequest(
      req(undefined, { implementedBy: undefined, dryRun: true }),
      CONTEXT,
      deps({ reads }),
    );
    expect(dry.content.map((part) => part.text)).toEqual(["preview"]);
    const repairing = deps({ reads });
    const repaired = await executeUpsertRequest(
      req(undefined, { implementedBy: undefined }),
      CONTEXT,
      {
        ...repairing,
        execute: async () => ({
          content: [{ type: "text", text: "repair" }],
          structuredContent: payload({ status: "committed_with_repairs" }),
        }),
      },
    );
    expect(repaired.structuredContent).not.toHaveProperty("nextActions");
    const fact = await executeUpsertRequest(
      { type: "fact", id: "F", properties: {} } as UpsertInput,
      CONTEXT,
      deps({ reads }),
    );
    expect(fact.structuredContent).not.toHaveProperty("nextActions");
  });

  test("adds the quantity warnings the linked code reveals, once", async () => {
    const asked: unknown[] = [];
    const using = deps({
      quantity: ["warned REQ-key-expiry", "quantity-duplicate: twin"],
    });
    const seen = using.quantityWarnings;
    const result = await executeUpsertRequest(
      req([{ sourceFile: "src/keys.ts", symbol: "expireKey" }]),
      CONTEXT,
      {
        ...using,
        quantityWarnings: (input) => {
          asked.push(input);
          return seen(input);
        },
      },
    );
    expect(asked).toEqual([
      {
        type: "req",
        id: "REQ-key-expiry",
        entity: { id: "REQ-key-expiry", type: "req" },
        relationships: [
          { type: "specified_by", from: "REQ-key-expiry", to: "S" },
        ],
        workspaceRoot: CONTEXT.workspaceRoot,
      },
    ]);
    expect(result.structuredContent?.warnings).toEqual([
      "warned REQ-key-expiry",
      "warned SYM-keys-expire-key",
      "quantity-duplicate: twin",
    ]);
    expect(IMPLEMENTED_BY_DEPS.quantityWarnings).toBe(quantityWarnings);
  });

  test("the default capture reads need a store", () => {
    expect(IMPLEMENTED_BY_DEPS.captureReads(CONTEXT)).toBeUndefined();
    expect(
      IMPLEMENTED_BY_DEPS.captureReads({
        ...CONTEXT,
        prolog: { query: async () => ({ success: false, bindings: {} }) },
      } as unknown as OperationContext),
    ).toBeDefined();
  });

  test("the default deps read the stored symbols from the store", async () => {
    const goals: string[] = [];
    const prolog = {
      query: async (goal: string) => {
        goals.push(goal);
        return { success: true, bindings: { Results: "[]" } };
      },
    };
    expect(
      await IMPLEMENTED_BY_DEPS.storedSymbols({
        ...CONTEXT,
        prolog,
      } as unknown as OperationContext),
    ).toEqual([]);
    expect(goals.some((goal) => goal.includes("symbol"))).toBe(true);
  });

  test("the default deps read the schema a migration belongs to", async () => {
    const root = mkdtempSync(join(tmpdir(), "kibi-schema-deps-"));
    try {
      const schemas = [{ files: ["db/*.sql"], dialect: "postgresql" }];
      writeFileSync(
        join(root, "package.json"),
        JSON.stringify({ kibi: { schemas } }),
      );
      mkdirSync(join(root, "db"));
      writeFileSync(join(root, "db/001.sql"), "create table a (id int);\n");
      // Without the plugin the schema is named as unread, not taken for code.
      expect(
        await IMPLEMENTED_BY_DEPS.schemaObjects(root, "db/001.sql"),
      ).toMatchObject({ ok: false });
      expect(
        await IMPLEMENTED_BY_DEPS.schemaObjects(root, "src/a.ts"),
      ).toBeUndefined();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("mints ids from trimmed names and records no role it cannot infer", async () => {
    const using = deps();
    const result = await executeUpsertRequest(
      req([
        { sourceFile: " src/_my__keys.ts ", symbol: " LIMIT " },
        { sourceFile: "src/_my__keys.ts", symbol: "expireKey" },
      ]),
      contextWith({
        "src/_my__keys.ts": `export const LIMIT = 3;\n${SOURCE}`,
      }),
      using,
    );
    expect(result.structuredContent?.implementedBy).toEqual([
      {
        sourceFile: "src/_my__keys.ts",
        symbol: "LIMIT",
        symbolId: "SYM-my-keys-limit",
        created: true,
      },
      {
        sourceFile: "src/_my__keys.ts",
        symbol: "expireKey",
        symbolId: "SYM-my-keys-expire-key",
        created: true,
      },
    ]);
    expect(using.calls.executed[1]?.properties).toStrictEqual({
      title: "LIMIT",
      sourceFile: "src/_my__keys.ts",
      status: "active",
    });
    expect(using.calls.executed[2]?.properties).toMatchObject({
      symbol_role: "behavioral",
    });
  });
  test("records one link for entries that name one declaration", async () => {
    const using = deps();
    const result = await executeUpsertRequest(
      req([
        { sourceFile: "src/keys.ts", symbol: "expireKey" },
        { sourceFile: "./src/keys.ts", symbol: "expireKey" },
        { sourceFile: "src/keys.ts", symbol: "KeyStore.revoke" },
        { sourceFile: "src/keys.ts", symbol: "revoke" },
      ]),
      CONTEXT,
      using,
    );
    expect(using.calls.executed.map((input) => input.id)).toEqual([
      "REQ-key-expiry",
      "SYM-keys-expire-key",
      "SYM-keys-key-store-revoke",
    ]);
    expect(
      result.structuredContent?.implementedBy?.map((link) => link.symbol),
    ).toEqual(["expireKey", "KeyStore.revoke"]);
    expect(using.calls.executed[2]?.properties?.title).toBe("KeyStore.revoke");
  });

  test("matches a stored symbol by any name its declaration goes by", async () => {
    for (const [title, sent] of [
      ["revoke", "KeyStore.revoke"],
      ["KeyStore.revoke", "revoke"],
    ]) {
      const using = deps({
        stored: [
          { id: "SYM-revoke", title, sourceFile: "src/keys.ts" },
          { id: "SYM-rotate", title: "rotate", sourceFile: "src/keys.ts" },
        ],
      });
      const result = await executeUpsertRequest(
        req([{ sourceFile: "src/keys.ts", symbol: sent as string }]),
        CONTEXT,
        using,
      );
      expect(using.calls.executed[1]).toEqual({
        type: "symbol",
        id: "SYM-revoke",
        properties: { title },
        relationships: [
          { type: "implements", from: "SYM-revoke", to: "REQ-key-expiry" },
        ],
      });
      expect(result.structuredContent?.implementedBy).toEqual([
        {
          sourceFile: "src/keys.ts",
          symbol: "KeyStore.revoke",
          symbolId: "SYM-revoke",
          created: false,
        },
      ]);
    }
  });

  test("mints a non-empty id for a name the ASCII slug cannot spell", async () => {
    const using = deps();
    const result = await executeUpsertRequest(
      req([
        { sourceFile: "src/b.ts", symbol: "日本" },
        { sourceFile: "src/b.ts", symbol: "naïve" },
        { sourceFile: "src/b.ts", symbol: "$" },
      ]),
      contextWith({
        "src/b.ts":
          "export const 日本 = 1;\nexport const naïve = 2;\nexport const $ = 3;\n",
      }),
      using,
    );
    const ids = (result.structuredContent?.implementedBy ?? []).map(
      (link) => link.symbolId,
    );
    expect(ids).toHaveLength(3);
    expect(ids[0]).toMatch(/^SYM-b-[0-9a-f]{8}$/);
    expect(ids[1]).toMatch(/^SYM-b-na-ve-[0-9a-f]{8}$/);
    expect(ids[2]).toMatch(/^SYM-b-[0-9a-f]{8}$/);
    expect(new Set(ids).size).toBe(3);
  });

  test("accepts and lists the declarations kb_upsert links granularly", async () => {
    const source = `export interface Shape { size: number }
export type Id = string;
export const LIMIT = 3;
function internal(): void {}
export function area(): number { return 1; }
`;
    const context = contextWith({ "src/c.ts": source });
    const missing = await executeUpsertRequest(
      req([{ sourceFile: "src/c.ts", symbol: "nonexistent" }]),
      context,
      deps(),
    ).catch((caught: Error) => caught);
    expect((missing as Error).message).toContain(
      "implementedBy symbol nonexistent resolves to no declaration in src/c.ts. Candidates: area, internal, Id, LIMIT, Shape.",
    );
    const using = deps();
    const result = await executeUpsertRequest(
      req([
        { sourceFile: "src/c.ts", symbol: "Shape" },
        { sourceFile: "src/c.ts", symbol: "LIMIT" },
        { sourceFile: "src/c.ts", symbol: "internal" },
      ]),
      context,
      using,
    );
    expect(
      result.structuredContent?.implementedBy?.map((link) => link.symbolId),
    ).toEqual(["SYM-c-shape", "SYM-c-limit", "SYM-c-internal"]);
  });

  test("reports the symbol writes in the counts and the written files", async () => {
    const using: {
      -readonly [K in keyof ReturnType<typeof deps>]: ReturnType<
        typeof deps
      >[K];
    } = deps();
    const write = (path: string, before: string | null, after: string) => ({
      path,
      beforeHash: before,
      afterHash: after,
      created: before === null,
    });
    let symbols = 0;
    using.execute = (async (input: UpsertInput) => {
      if (input.type === "req")
        return {
          content: [],
          structuredContent: payload({
            sourceWrites: [write(".kb/requirements/R.md", null, "r1")],
          }),
        };
      symbols += 1;
      return {
        content: [],
        structuredContent: payload({
          created: symbols === 1 ? 1 : 0,
          updated: symbols === 1 ? 0 : 1,
          sourceWrites: [
            write(".kb/symbols.yaml", `s${symbols - 1}`, `s${symbols}`),
            ...(symbols === 1 ? [] : [write(".kb/rel.yaml", null, "l1")]),
          ],
        }),
      };
    }) as ImplementedByDeps["execute"];
    const result = await executeUpsertRequest(
      req([
        { sourceFile: "src/keys.ts", symbol: "expireKey" },
        { sourceFile: "src/keys.ts", symbol: "KeyStore.rotate" },
      ]),
      CONTEXT,
      using,
    );
    expect(result.structuredContent).toMatchObject({
      created: 2,
      updated: 1,
      relationships_created: 3,
      sourceWrites: [
        write(".kb/requirements/R.md", null, "r1"),
        write(".kb/symbols.yaml", "s0", "s2"),
        write(".kb/rel.yaml", null, "l1"),
      ],
    });
  });

  test("a failed symbol write keeps a coded failure's code and retryability", async () => {
    const failing = (error: unknown): ImplementedByDeps => ({
      ...deps(),
      execute: (async (input: UpsertInput) => {
        if (input.type === "symbol") throw error;
        return { content: [], structuredContent: payload() };
      }) as ImplementedByDeps["execute"],
    });
    const run = (error: unknown) =>
      executeUpsertRequest(
        req([{ sourceFile: "src/keys.ts", symbol: "expireKey" }]),
        CONTEXT,
        failing(error),
      ).catch((caught: unknown) => caught);
    for (const retryable of [true, false]) {
      const cause = new OperationError("SOURCE_X", "held", retryable);
      const error = (await run(cause)) as OperationError;
      expect(error).toBeInstanceOf(OperationError);
      expect(error.code).toBe("SOURCE_X");
      expect(error.retryable).toBe(retryable);
      expect(error.detail).toContain("REQ-key-expiry was written");
      expect(error.detail).toContain("failed: held.");
      expect(error.cause).toBe(cause);
      expect(writtenRequirementOf(error)).toBe("REQ-key-expiry");
    }
    expect(writtenRequirementOf(new Error("x"))).toBeUndefined();
    expect(writtenRequirementOf("x")).toBeUndefined();
    const plain = (await run(new Error("broken"))) as Error;
    expect(plain.message).toContain("failed: broken.");
    expect(writtenRequirementOf(plain)).toBe("REQ-key-expiry");
    const input = (await run(
      new InputError("BAD_SYMBOL", "bad"),
    )) as InputError;
    expect(input).toBeInstanceOf(InputError);
    expect(input.code).toBe("BAD_SYMBOL");
    expect(input.detail).toContain("failed: bad.");
    const rejection = (await run(
      new KbRejection("VALIDATION_FAILED", "no", [{ rule: "r", field: "f" }]),
    )) as KbRejection;
    expect(rejection).toBeInstanceOf(KbRejection);
    expect(rejection.code).toBe("VALIDATION_FAILED");
    expect(rejection.issues).toEqual([{ rule: "r", field: "f" }]);
    expect(rejection.message).toContain("failed: no.");
  });
});

describe("planned implementedBy entries", () => {
  const planned = (sourceFile: string, symbol: string, extra = {}) =>
    req([{ sourceFile, symbol, planned: true, ...extra }]);
  const symbolWrite = (using: ReturnType<typeof deps>) =>
    using.calls.executed.find((input) => input.type === "symbol");

  async function links(input: UpsertInput, using: ImplementedByDeps = deps()) {
    const result = await executeUpsertRequest(input, CONTEXT, using);
    return result.structuredContent?.implementedBy;
  }

  test("refuses a planned flag that is not a boolean", async () => {
    const refused = await refusal(
      req([{ sourceFile: "src/keys.ts", symbol: "expireKey", planned: "yes" }]),
    );
    expect(refused.message).toContain(
      "Upsert of REQ-key-expiry rejected: implementedBy[0].planned must be a boolean.",
    );
  });

  test("planned: false is an ordinary entry", async () => {
    const refused = await refusal(
      req([{ sourceFile: "src/new.ts", symbol: "later", planned: false }]),
    );
    expect(refused.message).toContain("cannot be read");
  });

  test("a file not created yet becomes a pending behavioral symbol with its test link", async () => {
    const using = deps();
    expect(
      await links(
        planned("src/new.ts", "later", { coveredBy: ["TEST-later"] }),
        using,
      ),
    ).toEqual([
      {
        sourceFile: "src/new.ts",
        symbol: "later",
        symbolId: "SYM-new-later",
        created: true,
        pending: true,
      },
    ]);
    expect(symbolWrite(using)?.properties).toEqual({
      title: "later",
      sourceFile: "src/new.ts",
      status: "pending",
      symbol_role: "behavioral",
    });
    expect(symbolWrite(using)?.relationships).toEqual([
      { type: "implements", from: "SYM-new-later", to: "REQ-key-expiry" },
      { type: "covered_by", from: "SYM-new-later", to: "TEST-later" },
    ]);
  });

  test("a declaration the file does not have yet is pending, with only its implements link", async () => {
    const using = deps();
    expect(await links(planned("src/keys.ts", "later"), using)).toMatchObject([
      { symbol: "later", pending: true },
    ]);
    expect(symbolWrite(using)?.relationships).toHaveLength(1);
  });

  test("a declaration that already exists is linked as active", async () => {
    for (const coveredBy of [undefined, ["TEST-a"]]) {
      const using = deps();
      const linked = await links(
        planned("src/keys.ts", "expireKey", { coveredBy }),
        using,
      );
      expect(linked?.[0]).not.toHaveProperty("pending");
      expect(symbolWrite(using)?.properties.status).toBe("active");
      expect(symbolWrite(using)?.relationships).toHaveLength(
        coveredBy === undefined ? 1 : 2,
      );
    }
  });

  test("refuses a planned link to a class whose behavior lives in its methods", async () => {
    const refused = await refusal(planned("src/keys.ts", "KeyStore"));
    expect(refused.message).toContain("is a coarse link");
    expect(refused.message).toContain("KeyStore.rotate");
  });

  test("refuses a planned file outside the workspace or inside .kb/", async () => {
    expect(
      (await refusal(planned("../elsewhere.ts", "later"))).message,
    ).toContain(
      "Upsert of REQ-key-expiry rejected: implementedBy names ../elsewhere.ts, which is not a file inside the workspace.",
    );
    for (const file of [".kb", ".kb/new.ts"]) {
      expect((await refusal(planned(file, "later"))).message).toContain(
        `Upsert of REQ-key-expiry rejected: implementedBy names ${file}, which is inside .kb/ rather than a source file.`,
      );
    }
  });

  test("a fault other than an unreadable file is not taken for code not written yet", async () => {
    for (const fault of [
      new Error("plugin crashed"),
      new KbRejection("VALIDATION_FAILED", "plugin refused"),
    ]) {
      const using: ImplementedByDeps = {
        ...deps(),
        pluginDeclarations: async () => {
          throw fault;
        },
      };
      await expect(
        executeUpsertRequest(planned("src/a.go", "Later"), CONTEXT, using),
      ).rejects.toBe(fault);
    }
  });

  test("refuses a planned name the file already shows as ambiguous", async () => {
    const twice: PluginDeclarations = {
      candidates: [
        { name: "A::run(int)", kind: "method" },
        { name: "A::run(str)", kind: "method" },
      ],
      aliases: new Map(),
      shared: new Map([["run", ["A::run(int)", "A::run(str)"]]]),
    };
    for (const entry of [
      planned("src/a.go", "run"),
      req([{ sourceFile: "src/a.go", symbol: "run" }]),
    ])
      expect((await refusal(entry, deps({ plugin: twice }))).message).toContain(
        "implementedBy symbol run names 2 declarations in src/a.go; name one as Class.method. Candidates: A::run(int), A::run(str).",
      );
  });

  test("refuses a planned entry for a file no extractor reads, written or not", async () => {
    const unread = deps({
      plugin: { candidates: [], aliases: new Map(), note: "Nobody reads it." },
    });
    expect(
      (await refusal(planned("src/new.txt", "later"), unread)).message,
    ).toContain(
      "Upsert of REQ-key-expiry rejected: implementedBy names src/new.txt, which no symbol extractor reads. Nobody reads it.",
    );
    expect(
      (await refusal(planned("src/a.go", "later"), unread)).message,
    ).toContain("resolves to no declaration in src/a.go");
  });

  test("the retry of a refused planned entry replaces a file no extractor reads", async () => {
    const unread = deps({
      plugin: { candidates: [], aliases: new Map(), note: "Nobody reads it." },
    });
    const refused = await refusal(planned("src/new.txt", "later"), unread);
    expect(refused.retry?.input.implementedBy).toEqual([
      {
        sourceFile: "<a source file a symbol extractor reads>",
        symbol: "<a declaration in that file that implements it>",
        planned: true,
      },
    ]);
  });

  test("asks the plugin about an unwritten file with no content", async () => {
    const asked: string[][] = [];
    const using: ImplementedByDeps = {
      ...deps(),
      pluginDeclarations: async (_root, file, content) => {
        asked.push([file, content]);
        return { candidates: [], aliases: new Map() };
      },
    };
    expect(await links(planned("src/new.go", "Later"), using)).toMatchObject([
      { sourceFile: "src/new.go", pending: true },
    ]);
    // The built-in extractor reads TypeScript without asking a plugin.
    await links(planned("src/new.ts", "later"), using);
    expect(asked).toEqual([["src/new.go", ""]]);
  });

  test("refuses a planned path that exists but cannot be read", async () => {
    const locked: OperationContext = {
      ...CONTEXT,
      fs: {
        readFile: async () => {
          throw Object.assign(new Error("EISDIR"), { code: "EISDIR" });
        },
      } as unknown as FilesystemPort,
    };
    await expect(
      executeUpsertRequest(planned("src/dir", "later"), locked, deps()),
    ).rejects.toThrow("implementedBy names src/dir, which cannot be read.");
  });

  test("the file's declarations say what a planned entry may wait for", async () => {
    const unread = deps({
      plugin: { candidates: [], aliases: new Map(), note: "Nobody reads it." },
    });
    const of = (file: string, using: ImplementedByDeps = deps()) =>
      fileDeclarations(file, "REQ-x", CONTEXT, using, true);

    const unwritten = await of("src/new.ts");
    expect(unwritten).toMatchObject({ file: "src/new.ts", names: [] });
    expect(unwritten.resolves("later")).toBe(true);
    expect(unwritten.unplannable).toBeUndefined();

    const written = await of("src/keys.ts");
    expect(written.resolves("later")).toBe(true);
    expect(written.resolves("expireKey")).toBe(true);
    expect(written.resolves("KeyStore")).toBe(false);
    expect(written.unplannable).toBeUndefined();

    for (const [file, using] of [
      ["src/new.txt", unread],
      ["src/a.go", unread],
      [".kb/new.ts", deps()],
      ["../elsewhere.ts", deps()],
    ] as const) {
      const declared = await of(file, using);
      expect(declared.unplannable, file).toBe(true);
      expect(declared.names, file).toEqual([]);
      expect(declared.resolves("later"), file).toBe(false);
    }
  });

  test("only a declaration the extractor resolves counts as declared", async () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "kibi-declares-"));
    try {
      writeFileSync(
        path.join(root, "a.ts"),
        "// later\nexport function now() {}\n",
      );
      expect(await declaresExactly(root, "a.ts", "now")).toBe(true);
      expect(await declaresExactly(root, "a.ts", "later")).toBe(false);
      expect(await declaresExactly(root, "gone.ts", "now")).toBe(false);
      expect(await declaresExactly(root, "../a.ts", "now")).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("a stored symbol is reused, and reported pending only while it is", async () => {
    for (const status of ["pending", "active"]) {
      const linked = await links(
        planned("src/keys.ts", "expireKey"),
        deps({
          stored: [
            {
              id: "SYM-stored",
              title: "expireKey",
              sourceFile: "src/keys.ts",
              status,
            },
          ],
        }),
      );
      expect(linked).toEqual([
        {
          sourceFile: "src/keys.ts",
          symbol: "expireKey",
          symbolId: "SYM-stored",
          created: false,
          ...(status === "pending" ? { pending: true } : {}),
        },
      ]);
    }
  });

  describe("a planned entry whose stored symbol's declaration is gone", () => {
    const stored = (extra: Record<string, unknown>) => ({
      id: "SYM-stored",
      title: "later",
      sourceFile: "src/keys.ts",
      ...extra,
    });

    test("waits for it again, whatever the record said before", async () => {
      for (const extra of [{ status: "active" }, {}, { status: "pending" }]) {
        const using = deps({ stored: [stored(extra)] });
        expect(
          await links(planned("src/keys.ts", "later"), using),
        ).toMatchObject([
          { symbolId: "SYM-stored", created: false, pending: true },
        ]);
        expect(symbolWrite(using)?.properties).toEqual({
          title: "later",
          status: "pending",
        });
      }
    });

    test("leaves a record that names the file on purpose as it is", async () => {
      const using = deps({
        stored: [
          stored({ status: "active", granularity_reason: "extractor-miss" }),
        ],
      });
      const linked = await links(planned("src/keys.ts", "later"), using);
      expect(linked?.[0]).not.toHaveProperty("pending");
      expect(symbolWrite(using)?.properties.status).toBe("active");
    });
  });
});

describe("code links in languages the built-in extractor does not read", () => {
  const goPlugin: PluginDeclarations = {
    candidates: [
      { name: "Add", kind: "function" },
      { name: "Server", kind: "class" },
      { name: "Server.Run", kind: "method" },
    ],
    aliases: new Map([["Run", "Server.Run"]]),
  };

  test("link a declaration the project's plugin reads, by qualified or unique bare name", async () => {
    for (const [symbol, title] of [
      ["Add", "Add"],
      ["Server.Run", "Server.Run"],
      ["Run", "Server.Run"],
    ] as const) {
      const using = deps({ plugin: goPlugin });
      const result = await executeUpsertRequest(
        req([{ sourceFile: "src/a.go", symbol }]),
        CONTEXT,
        using,
      );
      expect(result.structuredContent?.implementedBy?.[0]?.symbol).toBe(title);
      expect(using.calls.executed[1]?.properties).toMatchObject({ title });
    }
  });

  test("a bare name that would shadow a declaration is not an alias", async () => {
    const shadow: PluginDeclarations = {
      candidates: [
        { name: "Run", kind: "function" },
        { name: "Server.Run", kind: "method" },
      ],
      aliases: new Map([["Run", "Server.Run"]]),
    };
    const using = deps({ plugin: shadow });
    const result = await executeUpsertRequest(
      req([{ sourceFile: "src/a.go", symbol: "Run" }]),
      CONTEXT,
      using,
    );
    expect(result.structuredContent?.implementedBy?.[0]?.symbol).toBe("Run");
  });

  test("a refusal says why the plugin found nothing", async () => {
    const refused = await refusal(
      req([{ sourceFile: "src/a.go", symbol: "Add" }]),
      deps({
        plugin: {
          candidates: [],
          aliases: new Map(),
          note: "No active symbol-extractor plugin reads this language.",
        },
      }),
    );
    expect(refused.message).toBe(
      'Upsert of REQ-key-expiry rejected: implementedBy symbol Add resolves to no declaration in src/a.go. Candidates: none. No active symbol-extractor plugin reads this language. Kibi does not take these as sent (give each a field and value the call takes, or leave it out): implementedBy[0].symbol = "Add".',
    );
    const plain = await refusal(
      req([{ sourceFile: "src/a.go", symbol: "Nope" }]),
      deps({ plugin: goPlugin }),
    );
    expect(plain.message).toEndWith(
      'Candidates: Add, Server.Run. Kibi does not take these as sent (give each a field and value the call takes, or leave it out): implementedBy[0].symbol = "Nope".',
    );
  });

  test("the default deps read a file with no plugin as unsupported", async () => {
    expect(IMPLEMENTED_BY_DEPS.pluginDeclarations).toBe(pluginDeclarations);
    const found = await pluginDeclarations(ROOT, "src/a.go", "package a\n");
    expect(found.candidates).toEqual([]);
    expect(found.note).toBeString();
    const thrown = spyOn(
      maintenance,
      "createMaintenanceSourceAnalysisService",
    ).mockImplementation(() => {
      throw new Error("unreadable package.json");
    });
    try {
      expect(
        (await pluginDeclarations(ROOT, "src/a.go", "package a\n")).note,
      ).toBe(
        "No symbol-extractor plugin could read it: unreadable package.json.",
      );
      thrown.mockImplementation(() => {
        throw "plain";
      });
      expect(
        (await pluginDeclarations(ROOT, "src/a.go", "package a\n")).note,
      ).toBe("No symbol-extractor plugin could read it: plain.");
    } finally {
      thrown.mockRestore();
    }
  });
});

describe("fileDeclarations", () => {
  test("names the declarations an implementedBy symbol may use", async () => {
    const declared = await fileDeclarations("src/keys.ts", "REQ-x", CONTEXT);
    expect(declared.file).toBe("src/keys.ts");
    expect(declared.names).toEqual([
      "Audit.rotate",
      "KeyStore.revoke",
      "KeyStore.rotate",
      "expireKey",
    ]);
    expect(declared.resolves("expireKey")).toBe(true);
    expect(declared.resolves("KeyStore.rotate")).toBe(true);
    // A coarse class, a name two classes share, and a name that is not there.
    expect(declared.resolves("KeyStore")).toBe(false);
    expect(declared.resolves("rotate")).toBe(false);
    expect(declared.resolves("nothing")).toBe(false);
  });

  test("a file outside the workspace or one that cannot be read is refused as kb_upsert refuses it", async () => {
    const outside = await rejection(
      fileDeclarations("../keys.ts", "REQ-x", CONTEXT, deps()),
    );
    expect(outside.message).toBe(
      "Upsert of REQ-x rejected: implementedBy names ../keys.ts, which is not a file inside the workspace.",
    );
    const gone = await rejection(
      fileDeclarations("src/gone.ts", "REQ-x", CONTEXT),
    );
    expect(gone.message).toBe(
      "Upsert of REQ-x rejected: implementedBy names src/gone.ts, which cannot be read.",
    );
  });

  test("a file in another language is read by the project's plugin", async () => {
    const plugin: PluginDeclarations = {
      candidates: [{ name: "Add", kind: "function" } as never],
      aliases: new Map(),
    };
    const declared = await fileDeclarations(
      "src/a.go",
      "REQ-x",
      CONTEXT,
      deps({ plugin }),
    );
    expect(declared.names).toEqual(["Add"]);
    expect(declared.resolves("Add")).toBe(true);
  });
});

describe("symbolChoice and isUnresolvedSymbol", () => {
  test("a placeholder lists the declarations to choose from, even when there is one", () => {
    expect(symbolChoice(["only"])).toBe("<one of only>");
    expect(symbolChoice([])).toBe(
      "<a declaration in that file that implements it>",
    );
    expect(symbolChoice(["a", "b"])).toBe("<one of a, b>");
    const nine = Array.from({ length: 9 }, (_, index) => `f${index}`);
    expect(symbolChoice(nine)).toBe("<one of f0, f1, f2, f3, f4, f5, f6, f7>");
    expect(symbolChoice(nine.slice(0, 8))).toBe(
      "<one of f0, f1, f2, f3, f4, f5, f6, f7>",
    );
  });

  test("a refusal is an unresolved symbol when it carries kb_upsert's rule", () => {
    const unresolved = new KbRejection("VALIDATION_FAILED", "m", [
      { rule: "implemented_by_unresolved", field: "implementedBy" },
    ]);
    expect(isUnresolvedSymbol(unresolved)).toBe(true);
    expect(
      isUnresolvedSymbol(new KbRejection("VALIDATION_FAILED", "m", [])),
    ).toBe(false);
    // A refusal that names issues, none of them an unresolved symbol.
    expect(
      isUnresolvedSymbol(
        new KbRejection("VALIDATION_FAILED", "m", [
          { rule: "grounding_count", field: "relationships" },
          { rule: "fact_kind_shape", field: "fact_kind" },
        ]),
      ),
    ).toBe(false);
    expect(isUnresolvedSymbol(new Error("m"))).toBe(false);
    expect(listed(["a", "b"])).toBe("a, b");
  });
});

describe("a refused kb_upsert carries the call to send again", () => {
  const refused = async (
    input: UpsertInput,
    using: ImplementedByDeps = deps(),
  ) => (await refusal(input, using)).retry;

  test("an implementedBy symbol that does not resolve is a placeholder listing the file's declarations", async () => {
    const context = contextWith({
      "src/keys.ts": SOURCE,
      "src/one.ts": "export function only() {}\n",
    });
    const input = req([
      { sourceFile: "src/one.ts", symbol: "wrong" },
      { sourceFile: "src/keys.ts", symbol: "expireKey" },
      { sourceFile: "src/keys.ts", symbol: "expire", coveredBy: ["TEST-a"] },
      { sourceFile: "src/gone.ts", symbol: "x" },
    ]);
    const error = await rejection(executeUpsertRequest(input, context, deps()));
    expect(error.retry).toEqual({
      operation: "kb_upsert",
      reason:
        "Not ready to send: this input leaves out or replaces values you sent. Put each where it belongs and replace each <placeholder> first.",
      input: {
        ...input,
        implementedBy: [
          { sourceFile: "src/one.ts", symbol: "<one of only>" },
          { sourceFile: "src/keys.ts", symbol: "expireKey" },
          {
            sourceFile: "src/keys.ts",
            symbol:
              "<one of expireKey, Audit.rotate, KeyStore.revoke, KeyStore.rotate>",
            coveredBy: ["TEST-a"],
          },
          { sourceFile: "src/gone.ts", symbol: "x" },
        ],
      },
    });
    expect(error.message).toContain("implementedBy symbol wrong");
  });

  test("a refusal no symbol explains has no retry", async () => {
    expect(
      await refused(
        req([{ sourceFile: "src/keys.ts", symbol: "expireKey" }], {
          type: "scenario",
        }),
      ),
    ).toBeUndefined();
    expect(await refused(req([]))).toBeUndefined();
    // A malformed entry is refused before any file is read.
    for (const entry of ["text", { sourceFile: "src/keys.ts" }])
      expect(await refused(req([entry]))).toBeUndefined();
    expect(
      await refused(
        req([{ sourceFile: "src/keys.ts", symbol: "KeyStore.rotate" }]),
        {
          ...deps(),
          execute: async () => {
            throw new KbRejection("VALIDATION_FAILED", "other", []);
          },
        },
      ),
    ).toBeUndefined();
  });

  test("a retry too large to repeat is left out", async () => {
    const input = req([{ sourceFile: "src/keys.ts", symbol: "expire" }], {
      document: { body: "b".repeat(3000) },
    } as never);
    expect(await refused(input)).toBeUndefined();
  });

  test("a firm decision without human words gets a placeholder for them", async () => {
    const firm = new KbRejection("ENTITY_VALIDATION_FAILED", "firm needs ref", [
      FIRM_REF_ISSUE,
    ]);
    const using = {
      ...deps(),
      execute: async () => {
        throw firm;
      },
    };
    const plain = {
      type: "req",
      id: "REQ-x",
      properties: { title: "T", status: "open", firmness: "firm" },
    } as UpsertInput;
    expect(await refused(plain, using)).toEqual({
      operation: "kb_upsert",
      reason: RETRY_REASON,
      input: {
        ...plain,
        properties: {
          ...plain.properties,
          origin: { ref: "<the person's words>" },
        },
      },
    });
    const withOrigin = {
      ...plain,
      properties: { ...plain.properties, origin: { kind: "human" } },
    } as UpsertInput;
    expect((await refused(withOrigin, using))?.input.properties).toMatchObject({
      origin: { kind: "human", ref: "<the person's words>" },
    });
    const bare = { type: "req", id: "REQ-x" } as UpsertInput;
    expect((await refused(bare, using))?.input.properties).toEqual({
      origin: { ref: "<the person's words>" },
    });
  });

  test("a refusal whose own retry is kb_supersede names the implementedBy it leaves out", async () => {
    const supersede = {
      operation: "kb_supersede",
      input: { from: "REQ-key-expiry", statement: "Keys expire daily." },
      reason: "Not ready to send.",
    };
    const throwing = (retry: Record<string, unknown>) => ({
      ...deps(),
      execute: async () => {
        throw new KbRejection(
          "FIRM_DECISION_LOCKED",
          "locked.",
          [],
          retry as never,
        );
      },
    });
    const linked = await refusal(
      req([{ sourceFile: "src/keys.ts", symbol: "expireKey" }]),
      throwing(supersede),
    );
    expect(linked.code).toBe("FIRM_DECISION_LOCKED");
    expect(linked.message).toBe(
      "locked. It leaves out implementedBy, which you sent: link the code to the new requirement after superseding.",
    );
    expect(linked.retry).toEqual({
      ...supersede,
      reason:
        "Not ready to send. It leaves out implementedBy, which you sent: link the code to the new requirement after superseding.",
    });
    // Any other retry is left as it is, and a write without implementedBy
    // has none to name.
    const upsertRetry = { ...supersede, operation: "kb_upsert" };
    const kept = await refusal(
      req([{ sourceFile: "src/keys.ts", symbol: "expireKey" }]),
      throwing(upsertRetry),
    );
    expect(kept.message).toBe("locked.");
    expect(kept.retry).toEqual(upsertRetry);
    const unlinked = await refusal(
      { type: "req", id: "REQ-key-expiry", properties: {} } as UpsertInput,
      throwing(supersede),
    );
    expect(unlinked.message).toBe("locked.");
    expect(unlinked.retry).toEqual(supersede);
  });

  describe("a dry run that finds the payload invalid", () => {
    const invalidPreview = (rejection: unknown) => ({
      ...deps(),
      execute: async () =>
        ({
          content: [{ type: "text", text: "invalid" }],
          structuredContent: {
            valid: false,
            errors: ["firm needs ref"],
            rejection,
            dryRun: true,
          },
        }) as unknown as OperationResult<UpsertPayload>,
    });
    const plain = {
      type: "req",
      id: "REQ-x",
      dryRun: true,
      properties: { title: "T", status: "open", firmness: "firm" },
    } as UpsertInput;

    test("lists the corrected call as its next action, still a dry run", async () => {
      const result = await executeUpsertRequest(
        plain,
        CONTEXT,
        invalidPreview({
          code: "ENTITY_VALIDATION_FAILED",
          issues: [FIRM_REF_ISSUE],
        }),
      );
      expect(result.structuredContent).toMatchObject({
        valid: false,
        nextActions: [
          {
            operation: "kb_upsert",
            reason: RETRY_REASON,
            required: true,
            input: {
              ...plain,
              properties: {
                ...plain.properties,
                origin: { ref: "<the person's words>" },
              },
            },
          },
        ],
      });
    });

    test("is left as it is when no fix is known, or it has no rejection", async () => {
      for (const rejection of [
        { code: "VALIDATION_FAILED", issues: [] },
        undefined,
      ]) {
        const result = await executeUpsertRequest(
          plain,
          CONTEXT,
          invalidPreview(rejection),
        );
        expect(
          (result.structuredContent as { nextActions?: unknown }).nextActions,
        ).toBeUndefined();
      }
      const valid = await executeUpsertRequest(plain, CONTEXT, deps());
      expect(
        (valid.structuredContent as { nextActions?: unknown }).nextActions,
      ).toBeUndefined();
    });
  });

  describe("a dry run result that is not an invalid payload is returned as it is", () => {
    const plain = {
      type: "req",
      id: "REQ-x",
      dryRun: true,
      properties: { title: "T", status: "open", firmness: "firm" },
    } as UpsertInput;
    const returning = (structuredContent: unknown) => ({
      ...deps(),
      execute: async () =>
        ({
          content: [{ type: "text", text: "preview" }],
          structuredContent,
        }) as unknown as OperationResult<UpsertPayload>,
    });

    test("a valid payload that names a rejection, and a result with no payload", async () => {
      const valid = {
        valid: true,
        errors: [],
        dryRun: true,
        rejection: {
          code: "ENTITY_VALIDATION_FAILED",
          issues: [FIRM_REF_ISSUE],
        },
      };
      expect<unknown>(
        (await executeUpsertRequest(plain, CONTEXT, returning(valid)))
          .structuredContent,
      ).toEqual(valid);
      expect(
        (await executeUpsertRequest(plain, CONTEXT, returning(undefined)))
          .structuredContent,
      ).toBeUndefined();
    });
  });

  test("a refusal no fix is known for is thrown as the same refusal", async () => {
    const plain = new KbRejection("VALIDATION_FAILED", "other", []);
    const thrown = await executeUpsertRequest(
      req([{ sourceFile: "src/keys.ts", symbol: "KeyStore.rotate" }]),
      CONTEXT,
      {
        ...deps(),
        execute: async () => {
          throw plain;
        },
      },
    ).catch((failure: unknown) => failure);
    expect(thrown).toBe(plain);
  });

  test("an unrelated refusal of an unresolved-looking implementedBy gets no symbol fix", async () => {
    const other = new KbRejection("VALIDATION_FAILED", "other", [
      { rule: "something_else", field: "x" },
    ]);
    expect(
      await upsertRetry(
        other,
        req([{ sourceFile: "src/keys.ts", symbol: "wrong" }]),
        CONTEXT,
        deps(),
      ),
    ).toBeUndefined();
  });

  test("a write that is not a requirement is returned without a follow-up read", async () => {
    let read = false;
    const reads = new Proxy({} as CaptureReads, {
      get: () => {
        read = true;
        throw new Error("no follow-up read for a fact");
      },
    });
    const fact = {
      type: "fact",
      id: "FACT-x",
      properties: { title: "F" },
    } as UpsertInput;
    const result = await executeUpsertRequest(fact, CONTEXT, deps({ reads }));
    expect(read).toBe(false);
    expect(result.content).toEqual([{ type: "text", text: "wrote FACT-x" }]);
    expect(result.structuredContent).toEqual(
      payload({ warnings: ["warned FACT-x"] }),
    );
    // Nothing of the write is read back for it, whatever it returned.
    expect(
      await executeUpsertRequest(fact, CONTEXT, deps({ empty: true })),
    ).toEqual({ content: [] });
  });

  test("a refusal that has a retry, or any other failure, is returned as it is", async () => {
    const own = new KbRejection(
      "ENTITY_VALIDATION_FAILED",
      "firm needs ref",
      [FIRM_REF_ISSUE],
      { operation: "kb_record", input: {}, reason: "mine" },
    );
    const input = req([
      { sourceFile: "src/keys.ts", symbol: "KeyStore.rotate" },
    ]);
    expect(
      await executeUpsertRequest(input, CONTEXT, {
        ...deps(),
        execute: async () => {
          throw own;
        },
      }).catch((failure: unknown) => failure),
    ).toBe(own);
    const broken = new Error("disk full");
    expect(
      await executeUpsertRequest(input, CONTEXT, {
        ...deps(),
        execute: async () => {
          throw broken;
        },
      }).catch((failure: unknown) => failure),
    ).toBe(broken);
  });
});

describe("declarations a file offers", () => {
  const plugin = (candidates: PluginDeclarations["candidates"], aliases = []) =>
    deps({
      plugin: { candidates, aliases: new Map(aliases as [string, string][]) },
    });
  const link = async (
    using: ImplementedByDeps,
    symbol: string,
    sourceFile = "src/a.go",
  ) =>
    (await executeUpsertRequest(req([{ sourceFile, symbol }]), CONTEXT, using))
      .structuredContent?.implementedBy?.[0]?.symbol;

  test("a bare method name names the one class method that ends with it", async () => {
    const using = plugin([
      { name: "Add", kind: "function" },
      { name: "Other.Stop", kind: "method" },
      { name: "Server.Run", kind: "method" },
      { name: "Run", kind: "method" },
    ]);
    expect(await link(using, "Run")).toBe("Server.Run");
  });

  test("a bare method name with no accepted class method is no declaration to link", async () => {
    const using = plugin([
      { name: "Add", kind: "function" },
      { name: "Run", kind: "method" },
    ]);
    const refused = await refusal(
      req([{ sourceFile: "src/a.go", symbol: "Run" }]),
      using,
    );
    expect(refused.message).toContain(
      "implementedBy symbol Run in src/a.go is a coarse link; link the declarations that implement the requirement instead. Candidates: none.",
    );
  });

  test("an alias to a declaration the file does not offer names nothing", async () => {
    const using = plugin([{ name: "Add", kind: "function" }], [
      ["Run", "Server.Run"],
    ] as never);
    const refused = await refusal(
      req([{ sourceFile: "src/a.go", symbol: "Run" }]),
      using,
    );
    expect(refused.message).toContain("resolves to no declaration");
  });

  test("reads TypeScript and JavaScript module files with the built-in extractor, and nothing else", async () => {
    const context = contextWith({
      "src/m.mjs": "export function alpha() { return 1; }\n",
      "src/c.cts": "export function beta(): number { return 1; }\n",
      "src/x.tsx": "export function gamma() { return 1; }\n",
      "src/a.ts.go": "package a\n",
    });
    for (const [file, symbol] of [
      ["src/m.mjs", "alpha"],
      ["src/c.cts", "beta"],
      ["src/x.tsx", "gamma"],
    ] as const) {
      const using = deps();
      const result = await executeUpsertRequest(
        req([{ sourceFile: file, symbol }]),
        context,
        using,
      );
      expect(result.structuredContent?.implementedBy?.[0]?.symbol).toBe(symbol);
    }
    const asked: string[] = [];
    const using = deps();
    await executeUpsertRequest(
      req([{ sourceFile: "src/a.ts.go", symbol: "x" }]),
      context,
      {
        ...using,
        pluginDeclarations: async (_root, file) => {
          asked.push(file);
          return { candidates: [], aliases: new Map() };
        },
      },
    ).catch(() => undefined);
    expect([...new Set(asked)]).toStrictEqual(["src/a.ts.go"]);
  });
});

describe("the project's symbol-extractor plugin", () => {
  const read = async (analysis: unknown) => {
    const spy = spyOn(
      maintenance,
      "createMaintenanceSourceAnalysisService",
    ).mockImplementation(
      () => ({ analyzeTextV2: async () => analysis }) as never,
    );
    try {
      return await pluginDeclarations(ROOT, "src/a.go", "package a\n");
    } finally {
      spy.mockRestore();
    }
  };
  const symbols = [
    { name: "Add", kind: "function" },
    { name: "Run", qualifiedName: "Server.Run", kind: "method" },
    { name: "Dup", qualifiedName: "A.Dup", kind: "method" },
    { name: "Dup", qualifiedName: "B.Dup", kind: "method" },
    { name: "Same", qualifiedName: "Same", kind: "function" },
  ];

  test("names a declaration as sync does, with an alias only for a bare name one declaration has", async () => {
    for (const status of ["ok", "partial"]) {
      const found = await read({ status, diagnostics: [], symbols });
      expect(found.candidates).toStrictEqual([
        { name: "Add", kind: "function" },
        { name: "Server.Run", kind: "method" },
        { name: "A.Dup", kind: "method" },
        { name: "B.Dup", kind: "method" },
        { name: "Same", kind: "function" },
      ]);
      expect([...found.aliases]).toStrictEqual([["Run", "Server.Run"]]);
      expect([...(found.shared ?? [])]).toStrictEqual([
        ["Dup", ["A.Dup", "B.Dup"]],
      ]);
      expect(found.note).toBeUndefined();
    }
  });

  test("decides what another language's file declares, unless told otherwise", async () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "kibi-declares-go-"));
    const spy = spyOn(
      maintenance,
      "createMaintenanceSourceAnalysisService",
    ).mockImplementation(
      () =>
        ({
          analyzeTextV2: async () => ({
            status: "ok",
            diagnostics: [],
            symbols,
          }),
        }) as never,
    );
    try {
      writeFileSync(path.join(root, "a.go"), "package a\n");
      expect(await declaresExactly(root, "a.go", "Add")).toBe(true);
    } finally {
      spy.mockRestore();
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("says which language has no plugin, or why the plugin cannot read the file", async () => {
    const unclaimed =
      "No active symbol-extractor plugin reads this language; activate one in package.json kibi.plugins, such as @getkibi/plugin-treesitter.";
    for (const diagnostics of [
      [],
      [{ code: "unsupported_language", message: "no grammar" }],
    ]) {
      const found = await read({ status: "unsupported", diagnostics });
      expect(found.note).toBe(unclaimed);
      expect(found.candidates).toStrictEqual([]);
      expect(found.aliases.size).toBe(0);
    }
    const failed = await read({
      status: "failed",
      diagnostics: [
        { code: "unsupported_language", message: "no grammar" },
        { code: "parse_error", message: "bad syntax" },
      ],
      symbols,
    });
    expect(failed.note).toBe(
      "Its symbol-extractor plugin cannot read it: no grammar; bad syntax",
    );
    expect(failed.candidates).toStrictEqual([]);
    const thrown = spyOn(
      maintenance,
      "createMaintenanceSourceAnalysisService",
    ).mockImplementation(() => {
      throw new Error("unreadable package.json");
    });
    try {
      const unread = await pluginDeclarations(ROOT, "src/a.go", "");
      expect(unread.candidates).toStrictEqual([]);
      expect(unread.aliases.size).toBe(0);
    } finally {
      thrown.mockRestore();
    }
  });
});

describe("the call to send again for a refusal", () => {
  const withStore = {
    ...CONTEXT,
    prolog: { query: async () => ({ success: true, bindings: {} }) },
  } as unknown as OperationContext;
  const refused = (rule: string) =>
    new KbRejection("VALIDATION_FAILED", "no", [{ rule, field: "x" }]);

  test("a relationship written as {type, target} that its entity cannot start is sent as {from, to, type}", async () => {
    const input = {
      type: "req",
      id: "REQ-a",
      properties: { title: "A", status: "open" },
      relationships: [{ type: "implements", target: "REQ-a" }],
    } as unknown as UpsertInput;
    const error = await rejection(executeUpsertRequest(input, CONTEXT, deps()));
    expect(error.message).toBe(
      "Upsert of REQ-a rejected: relationships[0] {type: implements, target: REQ-a} cannot start from a req: implements runs symbol -> req. Send each relationship as {from, to, type}.",
    );
    expect(error.issues).toStrictEqual([RELATIONSHIP_SHAPE_ISSUE]);
    expect(error.retry?.input).toStrictEqual({
      ...input,
      relationships: [{ from: "REQ-a", to: "REQ-a", type: "implements" }],
    });
    // A dry run reports the same refusal, with the same call to send.
    const dry = await executeUpsertRequest(
      { ...input, dryRun: true } as UpsertInput,
      CONTEXT,
      deps(),
    );
    expect(dry.structuredContent).toMatchObject({
      valid: false,
      errors: [error.message],
      dryRun: true,
      nextActions: [
        {
          operation: "kb_upsert",
          reason: RETRY_REASON,
          required: true,
          input: {
            ...input,
            dryRun: true,
            relationships: [{ from: "REQ-a", to: "REQ-a", type: "implements" }],
          },
        },
      ],
    });
  });

  test("a reason sent inside properties is moved, and a dry run says so", async () => {
    const input = {
      type: "fact",
      id: "FACT-a",
      properties: { title: "A", why: "Because." },
    } as unknown as UpsertInput;
    const error = await rejection(executeUpsertRequest(input, CONTEXT, deps()));
    expect(error.retry?.input).toStrictEqual({
      type: "fact",
      id: "FACT-a",
      properties: { title: "A" },
      why: "Because.",
    });
    const dry = await executeUpsertRequest(
      { ...input, dryRun: true } as UpsertInput,
      CONTEXT,
      deps(),
    );
    expect(dry.structuredContent).toMatchObject({
      valid: false,
      nextActions: [
        {
          input: {
            properties: { title: "A" },
            why: "Because.",
            dryRun: true,
          },
        },
      ],
    });
    const direct = await upsertRetry(
      refused(REASON_PLACEMENT_ISSUE.rule),
      input,
      CONTEXT,
      deps(),
    );
    expect(direct?.input).toStrictEqual(error.retry?.input as never);
  });

  test("the first rule a refusal names decides the fix", async () => {
    const input = {
      type: "req",
      id: "REQ-a",
      properties: { title: "A", why: "w" },
      relationships: [{ type: "implements", target: "REQ-a" }],
    } as unknown as UpsertInput;
    const both = new KbRejection("VALIDATION_FAILED", "no", [
      { rule: REASON_PLACEMENT_ISSUE.rule, field: "x" },
      RELATIONSHIP_SHAPE_ISSUE,
    ]);
    const retry = await upsertRetry(both, input, CONTEXT, deps());
    expect(
      (retry?.input as { relationships: unknown }).relationships,
    ).toStrictEqual([{ type: "implements", target: "REQ-a" }]);
    // The reason placement, named first, is what the retry fixes.
    expect(retry?.input).toHaveProperty("why", "w");
  });

  test("a superseded requirement's reason is carried after the one sent", async () => {
    const asked: unknown[][] = [];
    const reasons = spyOn(
      supersedeReason,
      "supersedeReasons",
    ).mockImplementation((async (...args: unknown[]) => {
      asked.push(args);
      return {
        reason: "New reason.",
        gaps: [{ id: "REQ-old", reason: "Old reason." }],
        dropped: [],
      };
    }) as never);
    try {
      const input = {
        type: "req",
        id: "REQ-a",
        properties: { title: "A" },
      } as unknown as UpsertInput;
      const issue = refused(SUPERSEDE_REASON_ISSUE.rule);
      const retry = await upsertRetry(issue, input, withStore, deps());
      const carried = supersedeReason.carriedReason("New reason.", [
        { id: "REQ-old", reason: "Old reason." },
      ] as never);
      expect(carried).toContain("Old reason.");
      expect(retry?.input).toStrictEqual({ ...input, why: carried });
      expect(asked).toStrictEqual([
        [input, { prolog: withStore.prolog, workspaceRoot: ROOT }],
      ]);
      // A sent rationale is carried as well.
      const withRationale = {
        ...input,
        properties: { title: "A", rationale: "Sent." },
      } as unknown as UpsertInput;
      const second = await upsertRetry(issue, withRationale, withStore, deps());
      expect(second?.input).toStrictEqual({
        ...withRationale,
        why: carried,
        properties: { title: "A", rationale: carried },
      });
      // Without a store the reasons cannot be read.
      expect(await upsertRetry(issue, input, CONTEXT, deps())).toBeUndefined();
      expect(asked).toHaveLength(2);
      // Nothing left to carry is no fix.
      reasons.mockImplementation((async () => ({
        reason: "New reason.",
        gaps: [],
        dropped: [],
      })) as never);
      expect(
        await upsertRetry(issue, input, withStore, deps()),
      ).toBeUndefined();
    } finally {
      reasons.mockRestore();
    }
  });
});

describe("the result of a written requirement", () => {
  const written = (extra: Partial<UpsertPayload> = {}) => ({
    ...deps(),
    execute: async () =>
      ({
        content: [{ type: "text", text: "wrote" }],
        structuredContent: payload(extra),
      }) as OperationResult<UpsertPayload>,
  });
  const plain = req(undefined, { implementedBy: undefined });
  const quietReads = (): CaptureReads => ({
    entity: async () => ({ title: "Keys expire", status: "open" }),
    exists: async () => false,
    implementingSymbols: async () => [],
    scenarios: async () => [],
    covered: async () => true,
    tested: async () => true,
    neighbours: async () => [],
    proofIntegration: async () => true,
    subjectGaps: async () => [],
    currentRequirements: async () => [],
  });

  test("lists the setting-only link note with its action, after the write's own steps", async () => {
    const note = spyOn(configLinks, "configurationOnlyNote").mockReturnValue(
      "linked only to configuration",
    );
    try {
      const existing = {
        operation: "kb_check",
        reason: "own step",
        required: true,
      };
      const result = await executeUpsertRequest(plain, CONTEXT, {
        ...written({ nextActions: [existing] as never }),
        captureReads: quietReads,
      });
      expect(note.mock.calls).toStrictEqual([[ROOT, "REQ-key-expiry"]]);
      expect(result.structuredContent?.warnings).toStrictEqual([
        "linked only to configuration",
      ]);
      expect(result.structuredContent?.nextActions).toStrictEqual([
        existing,
        {
          operation: "kb_upsert",
          reason: "linked only to configuration",
          required: false,
        },
      ] as never);
      // The note alone is enough to list an action.
      const alone = await executeUpsertRequest(plain, CONTEXT, {
        ...written(),
        captureReads: quietReads,
      });
      expect(alone.structuredContent?.nextActions).toStrictEqual([
        {
          operation: "kb_upsert",
          reason: "linked only to configuration",
          required: false,
        },
      ] as never);
    } finally {
      note.mockRestore();
    }
    const none = await executeUpsertRequest(plain, CONTEXT, {
      ...written(),
      captureReads: quietReads,
    });
    expect(none.structuredContent?.warnings).toStrictEqual([]);
    expect(none.structuredContent).not.toHaveProperty("nextActions");
  });

  test("lists a step that comes from the write alone", async () => {
    const own = { operation: "kb_check", reason: "own", required: true };
    const result = await executeUpsertRequest(plain, CONTEXT, {
      ...written({ nextActions: [own] as never }),
      captureReads: quietReads,
    });
    expect(result.structuredContent?.nextActions).toStrictEqual([own] as never);
  });

  test("leaves the result as it was written when the follow-up reads fail", async () => {
    const result = await executeUpsertRequest(plain, CONTEXT, {
      ...written({ warnings: ["kept"] }),
      captureReads: () => ({
        ...quietReads(),
        entity: async () => {
          throw new Error("Query failed");
        },
      }),
    });
    expect(result.content).toStrictEqual([{ type: "text", text: "wrote" }]);
    expect(result.structuredContent?.warnings).toStrictEqual(["kept"]);
    expect(result.structuredContent).not.toHaveProperty("approvalsNeeded");
    expect(result.structuredContent).not.toHaveProperty("nextActions");
  });

  test("says when a decision replaces the step it follows", async () => {
    const result = await executeUpsertRequest(plain, CONTEXT, {
      ...written(),
      captureReads: () => ({
        ...quietReads(),
        entity: async () => ({
          title: "Keys expire",
          status: "open",
          firmness: "firm",
          required_evidence: "asserted",
          semantic_inventory: [{ claim_key: "C1", status: "missing" }],
        }),
        neighbours: async () => [{ id: "REQ-key-age", title: "Keys age out" }],
        currentRequirements: async () => [
          {
            id: "REQ-key-age",
            title: "Keys expire",
            semanticText: "Keys expire after 90 days.",
          },
        ],
      }),
    });
    const asks = result.structuredContent?.approvalsNeeded ?? [];
    expect(asks.length).toBeGreaterThan(0);
    const text = result.content
      .map((part) => String(part.text))
      .find((part) => part.startsWith("Only the person can settle these"));
    expect(text).toBe(
      [
        "Only the person can settle these; put them to the person in one question, not one per check result (also in approvalsNeeded):",
        ...asks.map(
          (ask, index) =>
            `${index + 1}. ${ask.ask}${ask.alternative ? " (only instead of the step it replaces)" : ""}`,
        ),
      ].join("\n"),
    );
  });
});

describe("a failed symbol write", () => {
  test("names the requirement it wrote under the property a caller reads, and keeps a coded cause", async () => {
    const run = (error: unknown) =>
      executeUpsertRequest(
        req([{ sourceFile: "src/keys.ts", symbol: "expireKey" }]),
        CONTEXT,
        {
          ...deps(),
          execute: (async (input: UpsertInput) => {
            if (input.type === "symbol") throw error;
            return { content: [], structuredContent: payload() };
          }) as ImplementedByDeps["execute"],
        },
      ).then(
        () => new Error("expected a failure") as Error & { cause?: unknown },
        (caught: unknown) => caught as Error & { cause?: unknown },
      );
    const refusal = new KbRejection("VALIDATION_FAILED", "no", []);
    const rejected = await run(refusal);
    expect(rejected.cause).toBeUndefined();
    expect(
      Object.getOwnPropertyDescriptor(rejected, WRITTEN_REQUIREMENT),
    ).toStrictEqual({
      value: "REQ-key-expiry",
      writable: false,
      enumerable: false,
      configurable: false,
    });
    expect(WRITTEN_REQUIREMENT).toBe("writtenRequirement");
    const coded = new InputError("BAD_SYMBOL", "bad");
    expect((await run(coded)).cause).toBe(coded);
    const plain = new Error("broken");
    expect((await run(plain)).cause).toBe(plain);
  });
});

describe("fine points of the declarations and results", () => {
  const declared = (
    candidates: PluginDeclarations["candidates"],
    aliases: [string, string][] = [],
  ) =>
    fileDeclarations(
      "src/a.go",
      "REQ-key-expiry",
      CONTEXT,
      deps({ plugin: { candidates, aliases: new Map(aliases) } }),
    );

  test("only a class method answers to a bare method name", async () => {
    const found = await declared([
      { name: "Obj.Run", kind: "function" },
      { name: "Run", kind: "method" },
    ]);
    expect(found.resolves("Run")).toBe(false);
    expect(found.resolves("Obj.Run")).toBe(true);
  });

  test("a bare method name no class method ends with is no name of the file, unless an alias names a declaration", async () => {
    const bare = await declared([{ name: "Run", kind: "method" }]);
    expect(bare.resolves("Run")).toBe(false);
    const aliased = await declared(
      [
        { name: "Run", kind: "method" },
        { name: "Other", kind: "function" },
      ],
      [["Run", "Other"]],
    );
    expect(aliased.resolves("Run")).toBe(true);
  });

  test("an alias to a declaration the file does not offer is no name of the file", async () => {
    const found = await declared(
      [{ name: "Add", kind: "function" }],
      [["Run", "Server.Run"]],
    );
    expect(found.resolves("Run")).toBe(false);
    expect(found.resolves("Add")).toBe(true);
  });
});

describe("a failure that names the requirement it wrote", () => {
  test("is read only from an object whose property is a string", () => {
    for (const value of [null, undefined, "REQ-x", 7, {}])
      expect(writtenRequirementOf(value)).toBeUndefined();
    expect(writtenRequirementOf({ [WRITTEN_REQUIREMENT]: 7 })).toBeUndefined();
    expect(writtenRequirementOf({ [WRITTEN_REQUIREMENT]: "REQ-x" })).toBe(
      "REQ-x",
    );
  });
});

describe("refusals and results of the upsert request", () => {
  const withStore = {
    ...CONTEXT,
    prolog: { query: async () => ({ success: true, bindings: {} }) },
  } as unknown as OperationContext;

  test("a supersede refusal listing other rules too is still fixed, and another rule alone is not", async () => {
    const reasons = spyOn(
      supersedeReason,
      "supersedeReasons",
    ).mockImplementation((async () => ({
      reason: "New.",
      gaps: [{ id: "REQ-old", reason: "Old." }],
      dropped: [],
    })) as never);
    try {
      const input = {
        type: "req",
        id: "REQ-a",
        properties: { title: "A" },
      } as unknown as UpsertInput;
      const mixed = new KbRejection("VALIDATION_FAILED", "no", [
        { rule: "something_else", field: "x" },
        { rule: SUPERSEDE_REASON_ISSUE.rule, field: "why" },
      ]);
      expect(
        (await upsertRetry(mixed, input, withStore, deps()))?.input,
      ).toHaveProperty("why");
      const other = new KbRejection("VALIDATION_FAILED", "no", [
        { rule: "something_else", field: "x" },
      ]);
      expect(
        await upsertRetry(other, input, withStore, deps()),
      ).toBeUndefined();
      expect(reasons).toHaveBeenCalledTimes(1);
    } finally {
      reasons.mockRestore();
    }
  });

  test("a misplaced reason is refused before an unreachable relationship", async () => {
    const input = {
      type: "req",
      id: "REQ-a",
      properties: { title: "A", why: "Because." },
      relationships: [{ type: "implements", target: "REQ-a" }],
    } as unknown as UpsertInput;
    const error = await rejection(executeUpsertRequest(input, CONTEXT, deps()));
    expect(error.message).toContain("'why' sent inside properties");
    expect(error.issues[0]?.rule).toBe(REASON_PLACEMENT_ISSUE.rule);
  });

  test("an unreachable relationship is a validation refusal naming every row", async () => {
    const input = {
      type: "req",
      id: "REQ-a",
      properties: { title: "A" },
      relationships: [
        { type: "implements", target: "REQ-a" },
        { type: "validates", target: "REQ-b" },
      ],
    } as unknown as UpsertInput;
    const error = await rejection(executeUpsertRequest(input, CONTEXT, deps()));
    expect(error.code).toBe("VALIDATION_FAILED");
    expect(error.message).toBe(
      "Upsert of REQ-a rejected: relationships[0] {type: implements, target: REQ-a} cannot start from a req: implements runs symbol -> req; relationships[1] {type: validates, target: REQ-b} cannot start from a req: validates runs test -> req/adr/scenario. Send each relationship as {from, to, type}.",
    );
  });

  test("reports the {type, target} rows it read as {from, to, type}", async () => {
    const using = deps();
    const result = await executeUpsertRequest(
      {
        type: "fact",
        id: "FACT-a",
        properties: { title: "A" },
        relationships: [
          { type: "relates_to", target: "FACT-b" },
          { type: "relates_to", target: "FACT-c" },
        ],
      } as unknown as UpsertInput,
      CONTEXT,
      using,
    );
    const applied = [
      "relationships[0]: {type: relates_to, target: FACT-b} read as {from: FACT-a, to: FACT-b, type: relates_to}",
      "relationships[1]: {type: relates_to, target: FACT-c} read as {from: FACT-a, to: FACT-c, type: relates_to}",
    ];
    expect(result.content).toStrictEqual([
      { type: "text", text: "wrote FACT-a" },
      {
        type: "text",
        text: `Read as the canonical input: ${applied.join("; ")}.`,
      },
    ]);
    expect(
      (result.structuredContent as { aliasesApplied?: string[] })
        .aliasesApplied,
    ).toStrictEqual(applied);
    expect(using.calls.executed[0]?.relationships).toStrictEqual([
      { from: "FACT-a", to: "FACT-b", type: "relates_to" },
      { from: "FACT-a", to: "FACT-c", type: "relates_to" },
    ]);
  });

  test("names the decisions only the person can settle, and the requirements on the same terms", async () => {
    const followUp = spyOn(capture, "captureFollowUp").mockResolvedValue({
      warnings: [],
      nextActions: [],
      approvalsNeeded: [
        { kind: "pair_review", about: "A and B", ask: "Is the pair right?" },
        {
          kind: "failure_side_waiver",
          about: "REQ-key-expiry",
          ask: "May it be waived?",
          alternative: true,
        },
      ],
    } as never);
    const related = spyOn(
      capture,
      "relatedCurrentRequirements",
    ).mockResolvedValue([
      { id: "REQ-one", statement: "One." },
      { id: "REQ-two", statement: "Two." },
    ] as never);
    try {
      const result = await executeUpsertRequest(
        req(undefined, { implementedBy: undefined }),
        CONTEXT,
        deps(),
      );
      expect(result.content.map((part) => part.text)).toStrictEqual([
        "wrote REQ-key-expiry",
        "Only the person can settle these; put them to the person in one question, not one per check result (also in approvalsNeeded):\n1. Is the pair right?\n2. May it be waived? (only instead of the step it replaces)",
        "Current requirements on the same terms: REQ-one, REQ-two. If REQ-key-expiry replaces one, add a supersedes link to it and close it.",
      ]);
    } finally {
      followUp.mockRestore();
      related.mockRestore();
    }
  });
});

describe("a retry that replaces a value the caller sent", () => {
  const sent = (ref: string) =>
    ({
      type: "req",
      id: "REQ-a",
      properties: { origin: { kind: "human", ref } },
    }) as unknown as UpsertInput;
  const refusing = (message: string): ImplementedByDeps => ({
    ...deps(),
    execute: async () => {
      throw new KbRejection("VALIDATION_FAILED", message, [FIRM_REF_ISSUE]);
    },
  });
  const LINE =
    'Kibi does not take these as sent (give each a field and value the call takes, or leave it out): properties.origin.ref = "older-words"';

  test("names it after the refusal, unless the refusal already shows it", async () => {
    const lost = await rejection(
      executeUpsertRequest(sent("older-words"), CONTEXT, refusing("Refused.")),
    );
    expect(lost.message).toStartWith(`Refused. ${LINE}`);
    const shown = await rejection(
      executeUpsertRequest(
        sent("older-words"),
        CONTEXT,
        refusing('Refused: properties.origin.ref = "older-words".'),
      ),
    );
    expect(shown.message).toBe(
      'Refused: properties.origin.ref = "older-words".',
    );
  });

  test("names it in a dry run's next action, unless the result shows it", async () => {
    const dry = async (errors: string[]) => {
      const result = await withDryRunRetry(
        {
          content: [],
          structuredContent: {
            valid: false,
            errors,
            rejection: { issues: [FIRM_REF_ISSUE] },
          } as unknown as UpsertPayload,
        },
        sent("older-words"),
        CONTEXT,
        deps(),
      );
      return (
        result.structuredContent as unknown as {
          nextActions: { reason: string }[];
        }
      ).nextActions[0]?.reason as string;
    };
    expect(await dry([])).toContain(` ${LINE}`);
    const quiet = await dry([
      'Refused: properties.origin.ref = "older-words".',
    ]);
    expect(quiet).not.toContain("Kibi does not take these as sent");
    expect(quiet).not.toEndWith("undefined");
  });
});

describe("prose a symbol write puts nowhere", () => {
  const line = "document.body ignored: a symbol record holds no prose";
  const symbol = {
    type: "symbol",
    id: "SYM-x",
    properties: { title: "x", sourceFile: "src/keys.ts" },
    document: { body: "Why." },
  } as UpsertInput;

  /** The readings listed for `input`, written to `paths`. */
  async function listedFor(input: UpsertInput, paths?: string[]) {
    const using = deps();
    const written = paths?.map((path) => ({ path }));
    const result = await executeUpsertRequest(input, CONTEXT, {
      ...using,
      execute: async () => ({
        content: [],
        structuredContent: payload(
          written === undefined ? {} : { sourceWrites: written as never },
        ),
      }),
    });
    return result.structuredContent?.aliasesApplied;
  }

  test("is listed unless a Markdown file took it", async () => {
    expect(await listedFor(symbol, [".kb/symbols.yaml"])).toEqual([line]);
    expect(await listedFor(symbol)).toEqual([line]);
    expect(
      await listedFor(symbol, [".kb/symbols.yaml", "docs/x.md"]),
    ).toBeUndefined();
    expect(await listedFor(symbol, ["docs/x.MDX"])).toBeUndefined();
    expect(await listedFor(symbol, ["docs/x.md.yaml"])).toEqual([line]);
  });

  test("is not listed for another type, a dry run or no prose", async () => {
    for (const input of [
      { ...symbol, type: "fact" },
      { ...symbol, dryRun: true },
      { ...symbol, document: { path: "x.yaml" } },
      { type: "symbol", id: "SYM-x", properties: symbol.properties },
    ] as UpsertInput[])
      expect(await listedFor(input, [])).toBeUndefined();
  });
});

describe("values a write puts nowhere", () => {
  /** The readings of a write of `input` that wrote `paths` under `root`. */
  async function listedFor(input: unknown, paths: string[], root = ROOT) {
    const result = await executeUpsertRequest(
      input as UpsertInput,
      { ...CONTEXT, workspaceRoot: root },
      {
        ...deps(),
        execute: async () => ({
          content: [],
          structuredContent: payload({
            sourceWrites: paths.map((file) => ({ path: file })) as never,
          }),
        }),
      },
    );
    return result.structuredContent?.aliasesApplied;
  }

  test("a derived property is listed when the file holds another value", async () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "kibi-unwritten-"));
    try {
      writeFileSync(
        path.join(root, "REQ-x.md"),
        "---\r\nid: REQ-x\r\nsemantic_source_field: semantic_text\r\n---\r\nText.\r\n",
      );
      writeFileSync(path.join(root, "bare.md"), "Text.\n");
      writeFileSync(path.join(root, "empty.md"), "---\n\n---\nText.\n");
      const input = (value: string) => ({
        type: "req",
        id: "REQ-x",
        properties: { semantic_source_field: value },
      });
      const line = "properties.semantic_source_field ignored: Kibi derives it";
      expect(await listedFor(input("title"), ["REQ-x.md"], root)).toEqual([
        line,
      ]);
      expect(
        await listedFor(input("semantic_text"), ["REQ-x.md"], root),
      ).toBeUndefined();
      for (const file of ["bare.md", "empty.md"])
        expect(await listedFor(input("title"), [file], root)).toEqual([line]);
      writeFileSync(
        path.join(root, "lf.md"),
        "---\nsemantic_source_field: semantic_text\n---\nText.\n",
      );
      expect(
        await listedFor(input("semantic_text"), ["lf.md"], root),
      ).toBeUndefined();
      // Only a requirement has derived properties, and only a write lists.
      for (const quiet of [
        { ...input("title"), type: "fact" },
        { ...input("title"), dryRun: true },
        { type: "req", id: "REQ-x" },
      ])
        expect(await listedFor(quiet, ["lf.md"], root)).toBeUndefined();
      // Without a document there is nothing to compare with.
      expect(await listedFor(input("title"), [], root)).toBeUndefined();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("each derived property is listed under its own name", async () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "kibi-derived-"));
    try {
      writeFileSync(path.join(root, "REQ-x.md"), "---\nid: REQ-x\n---\n");
      const names = [
        "logic_claims",
        "semantic_inventory_version",
        "semantic_source_field",
        "semantic_source_hash",
      ];
      expect(
        await listedFor(
          {
            type: "req",
            id: "REQ-x",
            properties: Object.fromEntries(names.map((name) => [name, "sent"])),
          },
          ["REQ-x.md"],
          root,
        ),
      ).toEqual(
        names.map((name) => `properties.${name} ignored: Kibi derives it`),
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("a result that reports no written files lists nothing", async () => {
    const input = {
      type: "fact",
      id: "FACT-x",
      properties: { title: "x" },
    } as unknown as UpsertInput;
    for (const structuredContent of [undefined, payload()]) {
      const result = await executeUpsertRequest(input, CONTEXT, {
        ...deps(),
        execute: async () =>
          ({ content: [], structuredContent }) as unknown as Awaited<
            ReturnType<ImplementedByDeps["execute"]>
          >,
      });
      expect(result.structuredContent?.aliasesApplied).toBeUndefined();
    }
  });

  test("a why on a symbol is not sent to a body the record does not have", async () => {
    for (const [type, advice] of [
      ["symbol", "give it to the requirement the symbol implements"],
      ["fact", "give a fact its reason in the document body"],
    ])
      await expect(
        listedFor(
          {
            type,
            id: "X-1",
            properties: { title: "x", sourceFile: "src/keys.ts" },
            why: "it caps orders",
          },
          [],
        ),
      ).rejects.toThrow(
        new RegExp(`why is accepted only on a requirement; .*${advice}`),
      );
  });

  test("a planned fact's property no file keeps is listed by its place", async () => {
    expect(
      await listedFor(
        {
          type: "symbol",
          id: "SYM-x",
          properties: { title: "x", sourceFile: "src/keys.ts" },
          plannedFacts: [
            {
              type: "fact",
              id: "FACT-a",
              properties: { title: "A", links: ["https://a.example"] },
            },
          ],
        },
        [".kb/symbols.yaml"],
      ),
    ).toEqual([
      "plannedFacts[0].properties.links ignored: the authored file does not keep it",
    ]);
  });
});

describe("the warning about code older than a firm rule", () => {
  const RULE = "Export files are served inline to the browser.";
  const IDS = ["REQ-a", "REQ-b", "REQ-c", "REQ-d"];
  const fn = (name: string, value: string) =>
    `export function ${name}(): string {\n  return "${value}";\n}\n`;
  let root: string;
  let behaviour: string;

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), "kibi-implemented-predating-"));
    const git = (...args: string[]) =>
      execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();
    const put = (file: string, text: string) => {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      writeFileSync(join(root, file), text);
    };
    const save = (message: string) => {
      git("add", "-A");
      git("commit", "-q", "-m", message);
    };
    git("init", "-q", "-b", "main");
    git("config", "user.email", "t@example.com");
    git("config", "user.name", "t");
    for (const id of IDS) put(`src/${id}.ts`, fn("serve", "inline"));
    save("feat: serve inline");
    for (const id of IDS) put(`src/${id}.ts`, fn("serve", "attachment"));
    save("fix: serve as attachments");
    behaviour = git("rev-parse", "--short", "HEAD");
    put(".kb/manifest.json", "{}\n");
    for (const id of IDS)
      put(
        `.kb/requirements/${id}.md`,
        `---\nid: ${id}\ntitle: ${RULE}\ntype: req\nstatus: open\nfirmness: firm\nsemantic_text: ${RULE}\n---\n\n${RULE}\n`,
      );
    const symbol = (name: string, file: string, id: string) =>
      `  - id: SYM-${id}-${name}\n    title: ${name}\n    sourceFile: ${file}\n    relationships:\n      - type: implements\n        target: ${id}\n`;
    put(
      ".kb/symbols.yaml",
      `symbols:\n${IDS.map((id) => symbol("serve", `src/${id}.ts`, id)).join("")}${symbol("other", "src/REQ-c.ts", "REQ-d")}`,
    );
    save("docs: record the rules");
  });
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  const warning = (id: string, written = "REQ-new") =>
    `${id} is firm, and src/${id}.ts got its current behaviour in ${behaviour} "fix: serve as attachments" before ${id} was recorded. A no-conflict outcome compares records, not code: that ${written} agrees with ${id} does not show the code does what either says. Name ${behaviour} when you tell the person about ${id}.`;
  const written = (extra: object = {}) =>
    ({ type: "req", id: "REQ-new", properties: {}, ...extra }) as UpsertInput;
  const named = (...entries: [string, string][]) =>
    written({
      implementedBy: entries.map(([sourceFile, symbol]) => ({
        sourceFile,
        symbol,
      })),
    });

  test("names each related rule once, never the written one, at most three", () => {
    expect(
      predatingCodeWarnings(root, written({ id: "REQ-a" }), [
        "REQ-a",
        "REQ-b",
        "REQ-b",
        "REQ-none",
      ]),
    ).toStrictEqual([warning("REQ-b", "REQ-a")]);
    expect(predatingCodeWarnings(root, written(), IDS)).toStrictEqual(
      ["REQ-a", "REQ-b", "REQ-c"].map((id) => warning(id)),
    );
    expect(predatingCodeWarnings(root, written(), [])).toStrictEqual([]);
  });

  test("adds the rules of the very symbols the write names", () => {
    expect(
      predatingCodeWarnings(
        root,
        named(
          ["./src/REQ-c.ts", "serve"],
          ["../elsewhere.ts", "serve"],
          ["src/none.ts", "serve"],
        ),
        [],
      ),
    ).toStrictEqual([warning("REQ-c")]);
  });

  const reads = (related: string[]) => (): CaptureReads => ({
    entity: async () => ({ title: RULE, status: "open" }),
    exists: async () => false,
    implementingSymbols: async () => [],
    scenarios: async () => [],
    covered: async () => true,
    tested: async () => true,
    neighbours: async () => [],
    proofIntegration: async () => true,
    subjectGaps: async () => [],
    currentRequirements: async () =>
      related.map((id) => ({ id, title: RULE, semanticText: RULE })) as never,
  });
  const upsert = async (related: string[]) => {
    const result = await executeUpsertRequest(
      written({ properties: { title: RULE, status: "open" } }),
      { ...CONTEXT, workspaceRoot: root },
      { ...deps(), captureReads: reads(related) },
    );
    return result.content.map((part) => part.text);
  };

  test("ends the result of a write whose related rules predate", async () => {
    const texts = await upsert(["REQ-a", "REQ-b"]);
    expect(texts.at(-1)).toBe(`${warning("REQ-a")}\n${warning("REQ-b")}`);
    const quiet = await upsert(["REQ-none"]);
    expect(quiet.length).toBe(texts.length - 1);
    expect(quiet.join("\n")).not.toContain("is firm, and");
    expect(quiet).not.toContain("");
  });
});

describe("implementedBy names an object of a SQL schema", () => {
  const object = (name: string, file = "db/002.sql") => ({
    name,
    definition: name,
    file,
  });
  const schema = {
    ok: true as const,
    objects: [
      object("table docs", "db/001.sql"),
      object("column docs.tenant"),
      object("constraint docs.tenant"),
      object("policy docs.shared", "db/shared.sql"),
    ],
    files: new Set(["db/001.sql", "db/002.sql", "db/shared.sql"]),
    shared: new Set(["db/shared.sql"]),
    entry: "db",
    held: (file: string) => file === "db/000.sql",
  };
  const entry = (symbol: string, extra: Record<string, unknown> = {}) =>
    req([{ sourceFile: "db/001.sql", symbol, ...extra }]);
  const SQL_CONTEXT = contextWith({ "db/001.sql": "", "q.sql": "" });
  const link = async (input: UpsertInput, using: ReturnType<typeof deps>) =>
    (await executeUpsertRequest(input, SQL_CONTEXT, using)).structuredContent
      ?.implementedBy;

  test("records the full name on the migration that last changed it", async () => {
    const using = deps({ schema });
    expect(await link(entry("column docs.tenant"), using)).toEqual([
      {
        sourceFile: "db/002.sql",
        symbol: "column docs.tenant",
        symbolId: "SYM-002-column-docs-tenant",
        created: true,
      },
    ]);
    expect(using.calls.executed[1]?.properties).toEqual({
      title: "column docs.tenant",
      sourceFile: "db/002.sql",
      status: "active",
    });
    expect(using.calls.executed[1]?.relationships).toEqual([
      {
        type: "implements",
        from: "SYM-002-column-docs-tenant",
        to: "REQ-key-expiry",
      },
    ]);
  });

  test("links the tests that cover a schema object", async () => {
    const using = deps({ schema });
    await link(entry("table docs", { coveredBy: ["TEST-docs"] }), using);
    expect(using.calls.executed[1]?.relationships?.[1]).toEqual({
      type: "covered_by",
      from: "SYM-001-table-docs",
      to: "TEST-docs",
    });
  });

  test("reads a name without its kind, and keeps the named file when another schema runs the last change", async () => {
    const using = deps({ schema });
    expect(await link(entry("docs.shared"), using)).toMatchObject([
      { sourceFile: "db/001.sql", symbol: "policy docs.shared" },
    ]);
  });

  test("finds the stored record under any migration and moves it to the one that last changed the object", async () => {
    const stored = [
      { id: "SYM-old", title: "table docs", sourceFile: "db/002.sql" },
      { id: "SYM-other", title: "table docs", sourceFile: "other/001.sql" },
    ];
    const using = deps({ schema, stored });
    expect(await link(entry("table docs"), using)).toEqual([
      {
        sourceFile: "db/001.sql",
        symbol: "table docs",
        symbolId: "SYM-old",
        created: false,
      },
    ]);
    expect(using.calls.executed[1]?.properties).toEqual({
      title: "table docs",
      sourceFile: "db/001.sql",
    });
  });

  test("leaves the file of a record that is already on that migration, however it is written", async () => {
    const stored = [
      { id: "SYM-old", title: "table docs", sourceFile: "./db/001.sql" },
    ];
    const using = deps({ schema, stored });
    await link(entry("table docs"), using);
    expect(using.calls.executed[1]?.properties).toEqual({
      title: "table docs",
    });
  });

  test("moves the record of a gone migration only when this entry alone ran it", async () => {
    const record = (sourceFile: string) =>
      deps({
        schema,
        stored: [{ id: "SYM-old", title: "table docs", sourceFile }],
      });
    expect(await link(entry("table docs"), record("db/000.sql"))).toMatchObject(
      [{ symbolId: "SYM-old", created: false }],
    );
    expect(
      await link(entry("table docs"), record("lite/000.sql")),
    ).toMatchObject([{ symbolId: "SYM-001-table-docs", created: true }]);
  });

  test("makes one record of two names for one object, with the tests of both", async () => {
    const using = deps({ schema });
    const both = req([
      { sourceFile: "db/001.sql", symbol: "table docs", coveredBy: ["TEST-a"] },
      { sourceFile: "db/002.sql", symbol: "docs.shared" },
      {
        sourceFile: "db/001.sql",
        symbol: "docs",
        coveredBy: ["TEST-a", "TEST-b"],
      },
    ]);
    expect(await link(both, using)).toMatchObject([
      { symbol: "table docs" },
      { symbol: "policy docs.shared" },
    ]);
    expect(
      using.calls.executed[1]?.relationships?.map((row) => row.to),
    ).toEqual(["REQ-key-expiry", "TEST-a", "TEST-b"]);
  });

  test("keeps only the first entry's tests when a code declaration is named twice", async () => {
    const using = deps();
    await executeUpsertRequest(
      req([
        {
          sourceFile: "src/keys.ts",
          symbol: "expireKey",
          coveredBy: ["TEST-a"],
        },
        {
          sourceFile: "src/keys.ts",
          symbol: "expireKey",
          coveredBy: ["TEST-b"],
        },
      ]),
      CONTEXT,
      using,
    );
    expect(
      using.calls.executed[1]?.relationships?.map((row) => row.to),
    ).toEqual(["REQ-key-expiry", "TEST-a"]);
  });

  test("keeps the same name in two schemas as two records", async () => {
    const using: ImplementedByDeps & { calls: Recorded } = {
      ...deps(),
      schemaObjects: async (_root: string, file: string) => ({
        ...schema,
        entry: file,
      }),
    };
    expect(
      await link(
        req([
          { sourceFile: "db/001.sql", symbol: "table docs" },
          { sourceFile: "db/002.sql", symbol: "table docs" },
        ]),
        using,
      ),
    ).toHaveLength(2);
  });

  test("offers a planned object's retry without planned, for a known name and an unknown one", async () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "kibi-planned-sql-"));
    mkdirSync(path.join(root, "db"));
    writeFileSync(path.join(root, "db/001.sql"), "");
    writeFileSync(
      path.join(root, "package.json"),
      JSON.stringify({
        kibi: { schemas: [{ files: ["db/*.sql"], dialect: "postgresql" }] },
      }),
    );
    const context = { ...SQL_CONTEXT, workspaceRoot: root };
    const using = deps({ schema });
    const retried = async (symbol: string) => {
      const input = entry(symbol, { planned: true, coveredBy: ["TEST-a"] });
      const refused = await rejection(
        executeUpsertRequest(
          { ...input, dryRun: false } as UpsertInput,
          context,
          using,
        ),
      );
      return (await upsertRetry(refused, input, context, using))?.input
        .implementedBy;
    };
    expect(await retried("docs")).toStrictEqual([
      { sourceFile: "db/001.sql", symbol: "docs", coveredBy: ["TEST-a"] },
    ]);
    expect(await retried("table dosc")).toStrictEqual([
      {
        sourceFile: "db/001.sql",
        symbol: expect.stringContaining("one of table docs"),
        coveredBy: ["TEST-a"],
      },
    ]);
    rmSync(root, { recursive: true, force: true });
  });

  test("refuses an unknown name, a name of several objects and a planned object", async () => {
    const message = async (input: UpsertInput) =>
      (
        await rejection(
          executeUpsertRequest(input, SQL_CONTEXT, deps({ schema })),
        )
      ).message;
    expect(await message(entry("table dosc"))).toStartWith(
      "Upsert of REQ-key-expiry rejected: implementedBy symbol table dosc is not an object the migrations leave in the schema of db/001.sql. Nearest names: table docs, column docs.tenant, constraint docs.tenant, policy docs.shared.",
    );
    expect(await message(entry("docs.tenant"))).toStartWith(
      "Upsert of REQ-key-expiry rejected: implementedBy symbol docs.tenant names 2 objects of the schema of db/001.sql; name one by its kind too: column docs.tenant, constraint docs.tenant.",
    );
    expect(await message(entry("table docs", { planned: true }))).toStartWith(
      "Upsert of REQ-key-expiry rejected: implementedBy names db/001.sql, a migration of a configured SQL schema, and a schema object cannot be planned. Write the migration that creates table docs, then link it without planned.",
    );
  });

  test("refuses with the reason when the schema cannot be read, and offers no retry", async () => {
    const using = deps({ schema: { ok: false, reason: "no plugin" } });
    const refused = await rejection(
      executeUpsertRequest(entry("table docs"), SQL_CONTEXT, using),
    );
    expect(refused.message).toBe(
      "Upsert of REQ-key-expiry rejected: implementedBy names db/001.sql, a migration of a configured SQL schema, and that schema cannot be read: no plugin",
    );
    expect(refused.code).toBe("VALIDATION_FAILED");
    expect(refused.issues).toEqual([
      { rule: "implemented_by_schema_unreadable", field: "implementedBy" },
    ]);
    expect(refused.retry).toBeUndefined();
  });

  test("offers the objects to a retry and to kb_record", async () => {
    const using = deps({ schema });
    const declared = await fileDeclarations(
      "db/001.sql",
      "REQ-x",
      SQL_CONTEXT,
      using,
    );
    expect(declared.file).toBe("db/001.sql");
    expect(declared.names).toEqual([
      "table docs",
      "constraint docs.tenant",
      "policy docs.shared",
      "column docs.tenant",
    ]);
    expect(declared.resolves("docs.shared")).toBe(true);
    expect(declared.resolves("docs.tenant")).toBe(false);
    expect(declared.choices?.("docs.shared")).toEqual(["policy docs.shared"]);
    expect(declared.choices?.("docs.tenant")).toEqual([
      "column docs.tenant",
      "constraint docs.tenant",
    ]);
    const refused = await rejection(
      executeUpsertRequest(entry("docs.tenant"), SQL_CONTEXT, using),
    );
    const retry = await upsertRetry(
      refused,
      entry("docs.tenant"),
      SQL_CONTEXT,
      using,
    );
    expect(JSON.stringify(retry)).toContain(
      "one of column docs.tenant, constraint docs.tenant",
    );
  });

  test("a .sql file of no schema is read as before, saying how to link an object", async () => {
    const refused = await rejection(
      executeUpsertRequest(
        req([{ sourceFile: "q.sql", symbol: "table docs" }]),
        SQL_CONTEXT,
        deps(),
      ),
    );
    expect(refused.message).toContain("resolves to no declaration in q.sql");
    expect(refused.message).toContain(
      "list its migrations in an entry of package.json#kibi.schemas.",
    );
    const code = await rejection(
      executeUpsertRequest(
        req([{ sourceFile: "src/keys.ts", symbol: "nothing" }]),
        CONTEXT,
        deps(),
      ),
    );
    expect(code.message).not.toContain("kibi.schemas");
    const other = await rejection(
      executeUpsertRequest(
        req([{ sourceFile: "q.sqlite", symbol: "table docs" }]),
        contextWith({ "q.sqlite": "" }),
        deps(),
      ),
    );
    expect(other.message).not.toContain("kibi.schemas");
  });
});

describe("similar names are offered first", () => {
  test("an exact name, then a prefix, then a name inside the other, then a shared start", () => {
    expect(symbolChoice(["a", "ab"], "AB")).toBe("<one of ab, a>");
    expect(symbolChoice(["arotz", "rotate"], "rot")).toBe(
      "<one of rotate, arotz>",
    );
    expect(symbolChoice(["ateK", "rotate"], "rotateKey")).toBe(
      "<one of rotate, ateK>",
    );
    expect(symbolChoice(["abcq", "zzabcdefzz", "cde"], "abcdef")).toBe(
      "<one of cde, zzabcdefzz, abcq>",
    );
    expect(symbolChoice(["aaz", "abczz"], "abcq")).toBe("<one of abczz, aaz>");
  });

  test("names equally close are listed by name, and as given when no name was asked", () => {
    expect(symbolChoice(["zz", "yy"], "q")).toBe("<one of yy, zz>");
    expect(symbolChoice(["zz", "yy"])).toBe("<one of zz, yy>");
    expect(symbolChoice(["zz", "yy"], "")).toBe("<one of zz, yy>");
  });
});

describe("a fact upsert rewritten into its requirement's upsert", () => {
  const input = {
    type: "fact",
    id: "FACT-expiry",
    properties: { title: "Expiry", status: "active" },
    relationships: [
      {
        type: "requires_property",
        from: "REQ-key-expiry",
        to: "FACT-expiry",
      },
    ],
  } as UpsertInput;

  /** The write path refusing a relationship that starts elsewhere. */
  const refusing = (): ImplementedByDeps => ({
    ...deps(),
    execute: async (given) => {
      const refusal = new KbRejection(
        "RELATIONSHIP_SOURCE_MISMATCH",
        "Relationship source must match the upserted entity.",
        [RELATIONSHIP_SOURCE_MISMATCH_ISSUE],
      );
      if (given.dryRun === true) return refusedDryRun(refusal);
      throw refusal;
    },
  });

  test("is offered as ready: the fact is carried whole in plannedFacts", async () => {
    const error = await rejection(
      executeUpsertRequest(input, CONTEXT, refusing()),
    );
    expect(error.message).not.toContain("Kibi does not take these as sent");
    expect(error.retry?.reason).toStartWith("Rewritten into one atomic");
    expect(error.retry?.input).toMatchObject({
      type: "req",
      id: "REQ-key-expiry",
      plannedFacts: [{ id: "FACT-expiry" }],
    });
    const dry = await executeUpsertRequest(
      { ...input, dryRun: true } as UpsertInput,
      CONTEXT,
      refusing(),
    );
    const [action] = (
      dry.structuredContent as unknown as {
        nextActions: { reason: string }[];
      }
    ).nextActions;
    expect(action?.reason).toBe(error.retry?.reason as string);
  });

  test("another retry of a fact upsert still names the values it leaves out", async () => {
    // Not a grounding link, so the retry upserts its owner without the fact.
    const reversed = {
      ...input,
      relationships: [
        { type: "relates_to", from: "SCEN-expiry", to: "FACT-expiry" },
      ],
    } as UpsertInput;
    const error = await rejection(
      executeUpsertRequest(reversed, CONTEXT, refusing()),
    );
    expect(error.retry?.input).toMatchObject({ type: "scenario" });
    expect(error.message).toContain("Kibi does not take these as sent");
    const dry = await executeUpsertRequest(
      { ...reversed, dryRun: true } as UpsertInput,
      CONTEXT,
      refusing(),
    );
    expect(JSON.stringify(dry.structuredContent)).toContain(
      "Kibi does not take these as sent",
    );
  });

  test("a requirement retry holding plannedFacts keeps them and adds one", async () => {
    const requirement = {
      type: "req",
      id: "REQ-key-expiry",
      properties: { title: "Expiry", status: "open" },
      plannedFacts: [{ type: "fact", id: "FACT-sent" }],
    } as unknown as UpsertInput;
    const result = await withDryRunRetry(
      {
        content: [],
        structuredContent: {
          valid: false,
          rejection: {
            issues: [{ rule: "grounding_count", field: "relationships" }],
          },
        } as unknown as UpsertPayload,
      },
      requirement,
      CONTEXT,
      deps(),
    );
    const [action] = (
      result.structuredContent as unknown as {
        nextActions: {
          reason: string;
          input: { plannedFacts: { id: string }[] };
        }[];
      }
    ).nextActions;
    expect(action?.input.plannedFacts.map((fact) => fact.id)).toEqual([
      "FACT-sent",
      "<FACT-area-claim>",
    ]);
    expect(action?.reason).not.toContain("Kibi does not take these as sent");
  });

  /** A requirement sent with the links a stored symbol would hold. */
  const linking = (relationships: Record<string, unknown>[]) =>
    ({
      type: "req",
      id: "REQ-key-expiry",
      properties: { title: "Expiry", status: "open" },
      relationships,
    }) as unknown as UpsertInput;
  const implementsRow = {
    type: "implements",
    from: "SYM-expiry",
    to: "REQ-key-expiry",
  };
  /** What the write and the preview say of `sent`, with SYM-expiry stored. */
  const refusedLinks = async (sent: UpsertInput) => {
    const loaded = spyOn(discovery, "loadEntities").mockResolvedValue([
      {
        id: "SYM-expiry",
        type: "symbol",
        title: "expireKey",
        sourceFile: "src/keys.ts",
      },
    ]);
    const context = {
      ...CONTEXT,
      prolog: { query: async () => ({ success: true }) },
    } as unknown as OperationContext;
    try {
      const error = await rejection(
        executeUpsertRequest(sent, context, refusing()),
      );
      const dry = await executeUpsertRequest(
        { ...sent, dryRun: true } as UpsertInput,
        context,
        refusing(),
      );
      const [action] = (
        dry.structuredContent as unknown as {
          nextActions: { reason: string }[];
        }
      ).nextActions;
      return { error, reason: String(action?.reason) };
    } finally {
      loaded.mockRestore();
    }
  };

  test("an implements link carried as implementedBy is not named as left out", async () => {
    const { error, reason } = await refusedLinks(linking([implementsRow]));
    expect(error.retry?.input).toMatchObject({
      implementedBy: [{ sourceFile: "src/keys.ts", symbol: "expireKey" }],
    });
    expect(error.retry?.reason).toBe(RETRY_REASON);
    expect(reason).toBe(RETRY_REASON);
    expect(error.message).not.toContain("Kibi does not take these as sent");
  });

  test("what an implements link holds beside its ends is still named", async () => {
    const { error, reason } = await refusedLinks(
      linking([{ ...implementsRow, note: "kept-by-hand" }]),
    );
    expect(error.message).toContain("kept-by-hand");
    expect(reason).toContain("kept-by-hand");
  });

  test("a link a retry drops without adding implementedBy is named", async () => {
    const { error } = await refusedLinks({
      type: "scenario",
      id: "SCEN-expiry",
      relationships: [
        { type: "relates_to", from: "REQ-key-expiry", to: "SCEN-expiry" },
        { type: "relates_to", from: "SCEN-expiry", to: "FACT-dropped" },
      ],
    } as unknown as UpsertInput);
    expect(error.retry?.input).toMatchObject({ type: "req" });
    expect(error.message).toContain("FACT-dropped");
  });

  test("a mismatched planned-fact key of a requirement retry is named", async () => {
    const requirement = {
      type: "req",
      id: "REQ-key-expiry",
      properties: { title: "Expiry", status: "open" },
      plannedFacts: [
        {
          type: "fact",
          id: "FACT-sent",
          properties: {
            predicate_name: "expires",
            predicate_args: ["key"],
            canonical_key: "expires(token)",
          },
        },
      ],
    } as unknown as UpsertInput;
    const error = await rejection(
      executeUpsertRequest(requirement, CONTEXT, {
        ...deps(),
        execute: async () => {
          throw new KbRejection("VALIDATION_FAILED", "Refused.", [
            {
              rule: "canonical_key_mismatch",
              field: "plannedFacts[0].canonical_key",
            },
          ]);
        },
      }),
    );
    expect(error.retry?.input).toMatchObject({
      plannedFacts: [{ properties: { canonical_key: "expires(key)" } }],
    });
    expect(error.message).toContain("expires(token)");
  });

  test("a fact refusal with no fix is thrown as it is", async () => {
    const plain = new KbRejection("VALIDATION_FAILED", "other", []);
    const thrown = await executeUpsertRequest(input, CONTEXT, {
      ...deps(),
      execute: async () => {
        throw plain;
      },
    }).catch((failure: unknown) => failure);
    expect(thrown).toBe(plain);
  });

  test("a fact retried as its requirement's upsert without the fact names what it leaves out", async () => {
    const reversed = {
      ...input,
      relationships: [
        { type: "relates_to", from: "REQ-key-expiry", to: "FACT-expiry" },
      ],
    } as UpsertInput;
    const error = await rejection(
      executeUpsertRequest(reversed, CONTEXT, refusing()),
    );
    expect(error.retry?.input).toMatchObject({ type: "req" });
    expect(error.message).toContain("Kibi does not take these as sent");
  });
});
