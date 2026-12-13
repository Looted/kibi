import { describe, expect, spyOn, test } from "bun:test";
import {
  InputError,
  KbRejection,
  OperationError,
} from "../../../src/cli-errors.js";
import type { CaptureReads } from "../../../src/operations/mutation/capture.js";
import {
  IMPLEMENTED_BY_DEPS,
  type ImplementedByDeps,
  type PluginDeclarations,
  executeUpsertRequest,
  fileDeclarations,
  isUnresolvedSymbol,
  listed,
  pluginDeclarations,
  symbolChoice,
  upsertRetry,
  writtenRequirementOf,
} from "../../../src/operations/mutation/implemented-by.js";
import { quantityWarnings } from "../../../src/operations/mutation/quantity-warnings.js";
import type {
  UpsertInput,
  UpsertPayload,
} from "../../../src/operations/mutation/types.js";
import { FIRM_REF_ISSUE } from "../../../src/operations/mutation/upsert.js";
import * as maintenance from "../../../src/plugins/maintenance-source-analysis.js";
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
      if (content === undefined) throw new Error(`ENOENT: ${absolute}`);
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

async function refusal(
  input: UpsertInput,
  using: ImplementedByDeps = deps(),
): Promise<KbRejection> {
  try {
    await executeUpsertRequest(input, CONTEXT, using);
  } catch (error) {
    if (error instanceof KbRejection) return error;
    throw error;
  }
  throw new Error("expected a refusal");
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
      "implementedBy symbol expire resolves to no declaration in src/keys.ts. Candidates: Audit.rotate, KeyStore.revoke, KeyStore.rotate, expireKey.",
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
      req([{ sourceFile: "src/c.ts", symbol: "internal" }]),
      context,
      deps(),
    ).catch((caught: Error) => caught);
    expect((missing as Error).message).toContain(
      "implementedBy symbol internal resolves to no declaration in src/c.ts. Candidates: area, Id, LIMIT, Shape.",
    );
    const using = deps();
    const result = await executeUpsertRequest(
      req([
        { sourceFile: "src/c.ts", symbol: "Shape" },
        { sourceFile: "src/c.ts", symbol: "LIMIT" },
      ]),
      context,
      using,
    );
    expect(
      result.structuredContent?.implementedBy?.map((link) => link.symbolId),
    ).toEqual(["SYM-c-shape", "SYM-c-limit"]);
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
      "Upsert of REQ-key-expiry rejected: implementedBy symbol Add resolves to no declaration in src/a.go. Candidates: none. No active symbol-extractor plugin reads this language.",
    );
    const plain = await refusal(
      req([{ sourceFile: "src/a.go", symbol: "Nope" }]),
      deps({ plugin: goPlugin }),
    );
    expect(plain.message).toEndWith("Candidates: Add, Server.Run.");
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
    const outside = await fileDeclarations(
      "../keys.ts",
      "REQ-x",
      CONTEXT,
      deps(),
    ).catch((error: unknown) => error as KbRejection);
    expect(outside.message).toBe(
      "Upsert of REQ-x rejected: implementedBy names ../keys.ts, which is not a file inside the workspace.",
    );
    const gone = await fileDeclarations("src/gone.ts", "REQ-x", CONTEXT).catch(
      (error: unknown) => error as KbRejection,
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
    const error = await executeUpsertRequest(input, context, deps()).catch(
      (failure: unknown) => failure as KbRejection,
    );
    expect(error.retry).toEqual({
      operation: "kb_upsert",
      reason: RETRY_REASON,
      input: {
        ...input,
        implementedBy: [
          { sourceFile: "src/one.ts", symbol: "<one of only>" },
          { sourceFile: "src/keys.ts", symbol: "expireKey" },
          {
            sourceFile: "src/keys.ts",
            symbol:
              "<one of Audit.rotate, KeyStore.revoke, KeyStore.rotate, expireKey>",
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
      expect(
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
