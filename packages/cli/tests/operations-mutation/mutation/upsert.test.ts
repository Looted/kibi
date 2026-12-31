import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import {
  InputError,
  KbRejection,
  OperationError,
} from "../../../src/cli-errors.js";
import * as manifestModule from "../../../src/extractors/manifest.js";
import * as assumptions from "../../../src/operations/mutation/assumptions.js";
import * as closingWords from "../../../src/operations/mutation/closing-words.js";
import * as contextWarning from "../../../src/operations/mutation/context-warning.js";
import * as contradictions from "../../../src/operations/mutation/contradictions.js";
import * as deleteModule from "../../../src/operations/mutation/delete.js";
import * as inventoryWarning from "../../../src/operations/mutation/inventory-commit-warning.js";
import * as journalModule from "../../../src/operations/mutation/plan-apply-journal.js";
import * as qualityModule from "../../../src/operations/mutation/quality-warnings.js";
import * as quantityModule from "../../../src/operations/mutation/quantity-warnings.js";
import * as reasonNote from "../../../src/operations/mutation/reason-note.js";
import { reasonFieldsMisplacedRefusal } from "../../../src/operations/mutation/reason-placement.js";
import { MutationRollbackFailureError } from "../../../src/operations/mutation/saga.js";
import * as siblingModule from "../../../src/operations/mutation/sibling-requirements.js";
import * as sourceAuthoring from "../../../src/operations/mutation/source-authoring.js";
import * as supersedeReason from "../../../src/operations/mutation/supersede-reason.js";
import * as compilerLock from "../../../src/operations/mutation/symbol-compiler-lock.js";
import * as symbolRefresh from "../../../src/operations/mutation/symbol-refresh.js";
import * as upsertModule from "../../../src/operations/mutation/upsert.js";
import {
  assertRelationshipShardContained,
  executeUpsert,
  refusedDryRun,
} from "../../../src/operations/mutation/upsert.js";
import * as validateModule from "../../../src/operations/mutation/validate-upsert.js";
import * as warningsModule from "../../../src/operations/mutation/warnings.js";
import * as lockModule from "../../../src/operations/mutation/workspace-mutation-lock.js";
import * as discovery from "../../../src/public/operations/discovery-executors.js";
import { nodeFilesystem } from "../../../src/public/operations/node-ports.js";
import type {
  OperationContext,
  PrologQueryResult,
} from "../../../src/public/operations/runtime-types.js";
import * as shards from "../../../src/relationships/shards.js";
import * as branchResolver from "../../../src/utils/branch-resolver.js";
import { branchStorePath } from "../../../src/utils/branch-store-locator.js";
import * as idStyle from "../../../src/utils/entity-id-style.js";
import { readStoreWrites } from "../../../src/utils/store-writes.js";
import { scratch } from "../../operations-coverage/helpers.js";

type Row = Record<string, unknown>;

const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const LOCK = { lock: "workspace" };
const COMPILER = { lock: "compiler" };

const spies: { mockRestore: () => void }[] = [];
const cleanups: (() => void)[] = [];
let root: string;
let goals: string[];
let invalidations: number;
let commitAnswer: () => PrologQueryResult;
let validation: Row;
let validationFor: ((payload: Row) => Row) | undefined;
let sourceWriteFor: ((input: Row) => Row | null) | undefined;
let validationCalls: unknown[][];
let validationFailure: unknown;
let scope: Row | null;
let sourceWrite: Row | null;
let sourceWriteCalls: unknown[][];
let sourceRollbacks: number;
let sourceRollbackFailure: unknown;
let appended: Row[];
let appendEffect: (shardPath: string) => void;
let receipts: unknown[][];
let restoredTimes: unknown[][];
let events: string[];
let releases: unknown[][];
let recoveries: unknown[];
let settleCalls: Row[];
let refresh: Row;
let refreshCalls: unknown[][];
let coordinateRollbacks: number;
let coordinateRollbackFailure: unknown;
let manifestRecords: () => Row[];
let extracted: Row[];
let commitGoalCalls: unknown[];
let styleCalls: unknown[];
let styleWarnings: string[];
let contextCalls: unknown[][];
let resolved: unknown;

beforeEach(() => {
  const ws = scratch({ ".kb/.keep": "" }, "kibi-upsert-");
  cleanups.push(ws.cleanup);
  root = ws.root;
  goals = [];
  invalidations = 0;
  commitAnswer = () => ({ success: true, bindings: { ChangeKind: "created" } });
  validation = {
    validated: {
      entity: { id: "FACT-a", type: "fact", title: "A" },
      relationships: [],
    },
    relationships: [],
    semantic: { receipt: null, warnings: ["semantic"] },
  };
  validationFor = undefined;
  sourceWriteFor = undefined;
  validationCalls = [];
  validationFailure = undefined;
  scope = null;
  sourceWrite = null;
  sourceWriteCalls = [];
  sourceRollbacks = 0;
  sourceRollbackFailure = undefined;
  appended = [];
  appendEffect = (shardPath) => {
    mkdirSync(path.dirname(shardPath), { recursive: true });
    writeFileSync(
      shardPath,
      `${existsSync(shardPath) ? readFileSync(shardPath, "utf8") : ""}+row`,
    );
  };
  receipts = [];
  restoredTimes = [];
  events = [];
  releases = [];
  recoveries = [];
  settleCalls = [];
  refresh = { refreshed: true, found: true, outcome: "updated" };
  refreshCalls = [];
  coordinateRollbacks = 0;
  coordinateRollbackFailure = undefined;
  manifestRecords = () => [{ id: "SYM-a" }];
  extracted = [{ entity: { id: "SYM-a", type: "symbol", title: "Canon" } }];
  commitGoalCalls = [];
  styleCalls = [];
  styleWarnings = ["style"];
  contextCalls = [];
  resolved = { error: "not a git repository" };
  spies.push(
    spyOn(upsertModule, "validateUpsertForCommit").mockImplementation(
      async (...args) => {
        validationCalls.push(args);
        if (validationFailure !== undefined) throw validationFailure;
        return (validationFor?.(args[0] as unknown as Row) ??
          validation) as never;
      },
    ),
    spyOn(upsertModule, "sourceWriteScope").mockImplementation(
      async () => scope as never,
    ),
    spyOn(sourceAuthoring, "writeSourceForUpsert").mockImplementation(
      async (...args) => {
        sourceWriteCalls.push(args);
        const write = sourceWriteFor
          ? sourceWriteFor(args[0] as unknown as Row)
          : sourceWrite;
        if (write === null) return null;
        return {
          ...write,
          rollback: async () => {
            sourceRollbacks += 1;
            if (sourceRollbackFailure !== undefined)
              throw sourceRollbackFailure;
          },
        } as never;
      },
    ),
    spyOn(sourceAuthoring, "writePendingSourceReceipt").mockImplementation(
      (...args) => {
        receipts.push(args);
      },
    ),
    spyOn(sourceAuthoring, "restoreFileTimes").mockImplementation((...args) => {
      restoredTimes.push(args);
    }),
    spyOn(shards, "appendRelationship").mockImplementation((kbRoot, record) => {
      appended.push({ kbRoot, ...record });
      const shardPath = shards.computeShardPath(kbRoot, record.from);
      appendEffect(shardPath);
      return { shardPath, recordId: "r" };
    }),
    spyOn(lockModule, "acquireWorkspaceMutationLock").mockImplementation(
      async (workspace) => {
        events.push(`workspace-lock ${workspace === root}`);
        return LOCK as never;
      },
    ),
    spyOn(lockModule, "releaseWorkspaceMutationLock").mockImplementation(
      (...args) => {
        releases.push(["workspace", ...args]);
      },
    ),
    spyOn(compilerLock, "acquireSymbolCompilerLock").mockImplementation(
      async (workspace) => {
        events.push(`compiler-lock ${workspace === root}`);
        return COMPILER as never;
      },
    ),
    spyOn(compilerLock, "releaseSymbolCompilerLock").mockImplementation(
      (...args) => {
        releases.push(["compiler", ...args]);
      },
    ),
    spyOn(journalModule, "settlePendingPlanApplyJournals").mockImplementation(
      async (ctx, options) => {
        settleCalls.push({
          branch: ctx.branchAttachment,
          prolog: await options.prolog(),
        });
        return recoveries as never;
      },
    ),
    spyOn(
      symbolRefresh,
      "refreshSymbolCoordinatesForManifest",
    ).mockImplementation(async (...args) => {
      refreshCalls.push(args);
      return {
        ...refresh,
        ...(refresh.publication === undefined
          ? {}
          : {
              publication: {
                rollback: () => {
                  coordinateRollbacks += 1;
                  if (coordinateRollbackFailure !== undefined)
                    throw coordinateRollbackFailure;
                },
              },
            }),
      } as never;
    }),
    spyOn(
      manifestModule,
      "readManifestWithCoordinateOverlay",
    ).mockImplementation(() => manifestRecords() as never),
    spyOn(manifestModule, "extractManifestSymbolRecords").mockImplementation(
      (records, file) => {
        events.push(`extract ${records.length} ${path.relative(root, file)}`);
        return extracted as never;
      },
    ),
    spyOn(contradictions, "buildUpsertCommitGoal").mockImplementation(
      (input) => {
        commitGoalCalls.push(input);
        return "commit-goal";
      },
    ),
    spyOn(warningsModule, "scenarioCoverageWarnings").mockImplementation(
      async () => ["scenario"],
    ),
    spyOn(warningsModule, "symbolCoverageWarnings").mockImplementation(
      async () => ["symbol-coverage"],
    ),
    spyOn(idStyle, "entityIdStyleWarnings").mockImplementation((input) => {
      styleCalls.push(input);
      return styleWarnings;
    }),
    spyOn(contextWarning, "entityContextWarnings").mockImplementation(
      (...args) => {
        contextCalls.push(args);
        return ["context"];
      },
    ),
    spyOn(branchResolver, "resolveBranchAttachment").mockImplementation(
      () => resolved as never,
    ),
  );
});

afterEach(() => {
  for (const spy of spies.splice(0)) spy.mockRestore();
  for (const cleanup of cleanups.splice(0)) cleanup();
});

const prolog = {
  query: async (goal: string): Promise<PrologQueryResult> => {
    goals.push(goal);
    return commitAnswer();
  },
  invalidateCache: () => {
    invalidations += 1;
  },
};

const attachment = (migrationRequired = false) => ({
  gitBranch: "develop",
  kbBranch: migrationRequired ? "legacy" : "develop",
  storePath: path.join(root, ".kb", "branches", "develop"),
  kind: "exact",
  migrationRequired,
});

function context(fields: Row = {}): OperationContext {
  return {
    workspaceRoot: root,
    clock: () => new Date("2026-09-05T00:00:00Z"),
    prolog,
    branchAttachment: attachment(),
    ...fields,
  } as unknown as OperationContext;
}

const fact = (extra: Row = {}) =>
  ({
    type: "fact",
    id: "FACT-a",
    properties: { title: "A" },
    ...extra,
  }) as never;

async function failure(run: Promise<unknown>): Promise<Error> {
  try {
    await run;
  } catch (error) {
    return error as Error;
  }
  throw new Error("expected a failure");
}

const shardOf = (from: string) =>
  shards.computeShardPath(path.join(root, ".kb"), from);
const relative = (absolute: string) => path.relative(root, absolute);

describe("upsert entry checks", () => {
  test("runs a dry run through the preflight", async () => {
    const preview = spyOn(
      validateModule,
      "executeValidateUpsert",
    ).mockResolvedValue({
      content: [{ type: "text", text: "preview" }],
      structuredContent: { valid: true } as never,
    });
    spies.push(preview);
    const result = await executeUpsert(fact({ dryRun: true }), context());
    expect(result).toStrictEqual({
      content: [{ type: "text", text: "preview" }],
      structuredContent: {
        valid: true,
        dryRun: true,
        skippedEffects: ["kb-write", "workspace-write"],
      } as never,
    });
    expect(preview.mock.calls[0]?.[0]).toStrictEqual({
      type: "fact",
      id: "FACT-a",
      properties: { title: "A" },
    });
  });

  describe("a batch with planned facts", () => {
    const planned = [
      { type: "fact", id: "FACT-b", properties: { title: "B" } },
    ];
    const analysis = JSON.stringify({
      after: [],
      introduced: [],
      removed: [],
      unchanged: [],
    });
    const answer = (commit: PrologQueryResult) => (): PrologQueryResult =>
      goals.at(-1)?.includes("what_if_analysis_json") === true
        ? { success: true, bindings: { JsonString: analysis } }
        : commit;

    test("publishes every fact and the payload, then commits them in one store transaction", async () => {
      resolved = attachment();
      scope = { existing: undefined };
      sourceWrite = {
        receipt: {
          path: ".kb/facts/FACT-a.md",
          mode: "write",
          beforeHash: null,
          afterHash: "h",
          created: true,
        },
      };
      const store = branchStorePath(root, "develop");
      mkdirSync(store, { recursive: true });
      commitAnswer = answer({
        success: true,
        bindings: { ChangeKinds: "[created,created]" },
      });
      const result = await executeUpsert(
        fact({ plannedFacts: planned }),
        context({ fs: nodeFilesystem }),
      );
      expect(sourceWriteCalls).toHaveLength(2);
      const commits = goals.filter((goal) => goal.startsWith("kb_commit"));
      expect(commits).toHaveLength(1);
      expect(commits[0]).toContain("kb_commit_upsert_batch([");
      expect(result.structuredContent).toMatchObject({
        created: 2,
        stagedFacts: ["FACT-b"],
      });
      // The planned fact's own write is noted beside the payload's.
      expect(readStoreWrites(store).writes).toHaveLength(2);
      expect(settled(store)).toBe(1);
      expect(sourceRollbacks).toBe(0);
    });

    test("restores the facts' files and the payload's file when the store refuses the batch", async () => {
      resolved = attachment();
      scope = { existing: undefined };
      sourceWrite = {
        receipt: {
          path: ".kb/facts/FACT-a.md",
          mode: "write",
          beforeHash: null,
          afterHash: "h",
          created: true,
        },
      };
      commitAnswer = answer({
        success: false,
        bindings: {},
        error: "store refused",
      });
      const error = await failure(
        executeUpsert(
          fact({ plannedFacts: planned }),
          context({ fs: nodeFilesystem }),
        ),
      );
      expect(error.message).toContain("store refused");
      expect(sourceWriteCalls).toHaveLength(2);
      expect(sourceRollbacks).toBe(2);
      expect(invalidations).toBe(0);
    });

    test("refuses a symbol payload: a symbol write is never part of a batch", async () => {
      const error = await failure(
        executeUpsert(
          { type: "symbol", id: "SYM-a", properties: {}, plannedFacts: [] },
          context(),
        ),
      );
      expect((error as KbRejection).code).toBe("VALIDATION_FAILED");
      expect(sourceWriteCalls).toHaveLength(0);
    });
  });

  test("needs a branch, a migrated one where storage is attached, and a store", async () => {
    expect(
      (
        await failure(
          executeUpsert(fact(), context({ branchAttachment: undefined })),
        )
      ).message,
    ).toBe("Unable to resolve KB branch: not a git repository");
    resolved = attachment(true);
    const quiet = await executeUpsert(
      fact(),
      context({ branchAttachment: undefined }),
    );
    expect(quiet.structuredContent?.created).toBe(1);
    const message =
      "Upsert blocked: KB is attached through legacy branch storage (develop -> legacy). Run 'kibi branch migrate --from legacy --to develop' to preview it, then add '--apply --approval-hash <hash>' first.";
    for (const fields of [
      { branchAttachment: attachment(true) },
      { branchAttachment: undefined, fs: nodeFilesystem },
    ]) {
      const error = await failure(executeUpsert(fact(), context(fields)));
      expect((error as KbRejection).code).toBe("LEGACY_BRANCH_STORAGE");
      expect(error.message).toBe(message);
    }
    expect(
      (await failure(executeUpsert(fact(), context({ prolog: undefined }))))
        .message,
    ).toBe("Upsert operation requires a Prolog runtime");
  });
});

describe("a committed upsert", () => {
  test("commits the validated entity and reports every warning", async () => {
    validation = {
      ...validation,
      validated: {
        entity: {
          id: "FACT-a",
          type: "fact",
          source: "mcp://x",
          claim_key: "k",
        },
        relationships: [{ type: "relates_to", from: "FACT-a", to: "FACT-b" }],
      },
      relationships: [1, 2, 3],
    };
    const input = fact();
    const ctx = context();
    const result = await executeUpsert(input, ctx);
    expect(validationCalls).toHaveLength(1);
    expect(validationCalls[0]?.[0]).toBe(input);
    expect(validationCalls[0]?.[1]).toBe(ctx);
    expect(validationCalls[0]?.[2]).toStrictEqual({
      allowReceiptsPrune: false,
    });
    expect(commitGoalCalls).toStrictEqual([
      {
        entity: {
          id: "FACT-a",
          type: "fact",
          source: "mcp://x",
          claim_key: "k",
        },
        relationships: [{ type: "relates_to", from: "FACT-a", to: "FACT-b" }],
        skipContradictionCheck: false,
      },
    ]);
    expect(goals).toStrictEqual(["commit-goal"]);
    expect(invalidations).toBe(1);
    expect(styleCalls).toStrictEqual([{ id: "FACT-a", sourcePath: "mcp://x" }]);
    expect(contextCalls).toStrictEqual([
      [
        input,
        { id: "FACT-a", type: "fact", source: "mcp://x", claim_key: "k" },
        root,
        { writtenPath: undefined },
      ],
    ]);
    expect(result).toStrictEqual({
      content: [
        {
          type: "text",
          text: "Upserted FACT-a (created) with 3 relationship(s).",
        },
      ],
      structuredContent: {
        created: 1,
        updated: 0,
        relationships_created: 1,
        warnings: [
          "semantic",
          "scenario",
          "symbol-coverage",
          "style",
          "context",
        ],
        claimKey: "k",
      },
    });
    expect(appended).toStrictEqual([]);
    expect(releases).toStrictEqual([
      ["compiler", undefined, undefined, true],
      ["workspace", undefined, undefined, true],
    ]);
  });

  test("judges the written knowledge for quality, searching for close requirements", async () => {
    const judged: qualityModule.QualityWarningInput[] = [];
    const searches: unknown[][] = [];
    spies.push(
      spyOn(qualityModule, "qualityWarnings").mockImplementation(
        async (input) => {
          judged.push(input);
          return ["quality"];
        },
      ),
      spyOn(discovery, "executeSearch").mockImplementation((async (
        ...args: unknown[]
      ) => {
        searches.push(args);
        return searches.length === 1
          ? {
              structuredContent: {
                results: [{ entity: { id: "REQ-b" } }, { entity: {} }, {}],
              },
            }
          : {};
      }) as never),
    );
    const ctx = context();
    const link = { type: "relates_to", from: "FACT-a", to: "FACT-b" };
    const created = await executeUpsert(
      fact({ document: { body: "Body." }, relationships: [link] }),
      ctx,
    );
    expect(created.structuredContent?.warnings).toContain("quality");
    commitAnswer = () => ({
      success: true,
      bindings: { ChangeKind: "updated" },
    });
    await executeUpsert(fact(), ctx);
    const after = { id: "FACT-a", type: "fact", title: "A" };
    expect(judged[0]).toMatchObject({
      type: "fact",
      id: "FACT-a",
      before: undefined,
      after,
      body: "Body.",
      relationships: [link],
    });
    // Nothing was read before the update, so no title is judged as changed.
    expect(judged[1]?.before).toStrictEqual(after);
    expect(judged[1]?.body).toBeUndefined();
    expect(judged[1]?.relationships).toStrictEqual([]);
    expect(await judged[0]?.similar("Keys rotate.")).toEqual(["REQ-b", "", ""]);
    expect(searches[0]).toStrictEqual([
      { query: "Keys rotate.", type: "req", limit: 8, answer: false },
      ctx,
    ]);
    expect(await judged[0]?.similar("Keys rotate.")).toEqual([]);
  });

  test("reads the change kind, quoted or padded, and warns about style only on create", async () => {
    for (const [binding, created] of [
      [" 'updated' ", false],
      ['"created"', true],
    ] as const) {
      commitAnswer = () => ({
        success: true,
        bindings: { ChangeKind: binding },
      });
      styleCalls = [];
      const result = await executeUpsert(fact(), context());
      expect(result.content).toStrictEqual([
        {
          type: "text",
          text: `Upserted FACT-a (${created ? "created" : "updated"}) with 0 relationship(s).`,
        },
      ]);
      expect([
        result.structuredContent?.created,
        result.structuredContent?.updated,
        styleCalls.length,
        result.structuredContent?.warnings.includes("style"),
      ]).toStrictEqual(created ? [1, 0, 1, true] : [0, 1, 0, false]);
      if (!created)
        expect(result.structuredContent?.warnings).toStrictEqual([
          "semantic",
          "scenario",
          "symbol-coverage",
          "context",
        ]);
    }
    styleCalls = [];
    validation = {
      ...validation,
      validated: { entity: { id: "FACT-a", source: 7 }, relationships: [] },
    };
    commitAnswer = () => ({
      success: true,
      bindings: { ChangeKind: "created" },
    });
    await executeUpsert(fact(), context());
    expect(styleCalls).toStrictEqual([{ id: "FACT-a", sourcePath: undefined }]);
  });

  test("refuses a commit without a readable change kind", async () => {
    for (const bindings of [
      { ChangeKind: "cre'ated" },
      { ChangeKind: "'created" + "x'" },
      {},
    ] as Record<string, string>[]) {
      commitAnswer = () => ({ success: true, bindings });
      const result = await executeUpsert(fact(), context());
      expect(result.structuredContent?.status).toBe("committed_with_repairs");
      expect(result.structuredContent?.warnings).toStrictEqual([
        "Upsert commit completed without a created/updated result for FACT-a",
      ]);
    }
  });

  test("refuses what the store refuses and passes the contradiction skip", async () => {
    commitAnswer = () =>
      ({
        success: false,
        bindings: {},
        error: "store refused",
      }) as PrologQueryResult;
    const error = await failure(
      executeUpsert(fact({ _skipContradictionCheck: true }), context()),
    );
    expect(error.message).toBe(
      `Upsert execution failed: ${contradictions.upsertFailure("FACT-a", "store refused").message}`,
    );
    expect(commitGoalCalls).toStrictEqual([
      {
        entity: { id: "FACT-a", type: "fact", title: "A" },
        relationships: [],
        skipContradictionCheck: true,
      },
    ]);
    expect(invalidations).toBe(0);
    expect(releases).toStrictEqual([
      ["compiler", undefined, { error }, false],
      ["workspace", undefined, { error }, false],
    ]);
    await failure(
      executeUpsert(fact({ _skipContradictionCheck: "yes" }), context()),
    );
    expect((commitGoalCalls[1] as Row).skipContradictionCheck).toBe(false);
  });

  test("reports a requirement's contradiction check and advisor receipt", async () => {
    validation = {
      ...validation,
      semantic: {
        receipt: { logic_readiness: "modeled", candidate_lane: "strict" },
        warnings: [],
      },
    };
    const modeled = await executeUpsert(
      { type: "req", id: "REQ-a", properties: {} } as never,
      context(),
    );
    expect(modeled.structuredContent).toMatchObject({
      semanticAdvisor: { logic_readiness: "modeled", candidate_lane: "strict" },
      contradictionCheck: {
        outcome: "no-conflict",
        checked_req_id: "REQ-a",
        strict_readiness: "modeled",
      },
    });
    validation = {
      ...validation,
      semantic: { receipt: { candidate_lane: "strict" }, warnings: [] },
    };
    const lane = await executeUpsert(
      {
        type: "req",
        id: "REQ-a",
        properties: {},
        _skipContradictionCheck: true,
      } as never,
      context(),
    );
    expect(lane.structuredContent?.contradictionCheck).toStrictEqual({
      outcome: "skipped",
      checked_req_id: "REQ-a",
      strict_readiness: "strict",
    });
    validation = { ...validation, semantic: { receipt: null, warnings: [] } };
    const none = await executeUpsert(
      { type: "req", id: "REQ-a", properties: {} } as never,
      context(),
    );
    expect(none.structuredContent?.contradictionCheck).toStrictEqual({
      outcome: "no-conflict",
      checked_req_id: "REQ-a",
      strict_readiness: "none",
    });
    expect("semanticAdvisor" in (none.structuredContent ?? {})).toBe(false);
    validation = {
      ...validation,
      semantic: { receipt: {}, warnings: [] },
    };
    const bare = await executeUpsert(
      { type: "req", id: "REQ-a", properties: {} } as never,
      context(),
    );
    expect(bare.structuredContent?.contradictionCheck).toMatchObject({
      strict_readiness: "none",
    });
    const plain = await executeUpsert(fact(), context());
    expect("contradictionCheck" in (plain.structuredContent ?? {})).toBe(false);
    expect("claimKey" in (plain.structuredContent ?? {})).toBe(false);
  });

  test("reports a fact's claim key only for a fact with a string key", async () => {
    for (const [entity, expected] of [
      [{ type: "fact", claim_key: "k" }, { claimKey: "k" }],
      [{ type: "fact", claim_key: 7 }, {}],
      [{ type: "req", claim_key: "k" }, {}],
    ] as const) {
      validation = {
        ...validation,
        validated: { entity: { id: "FACT-a", ...entity }, relationships: [] },
      };
      const result = await executeUpsert(fact(), context());
      expect(
        "claimKey" in (result.structuredContent ?? {})
          ? { claimKey: result.structuredContent?.claimKey }
          : {},
      ).toStrictEqual(expected);
    }
  });

  test("names an uncompiled authored file it updated", async () => {
    for (const [extractionError, suffix] of [
      [null, ""],
      [
        "bad front matter",
        ", which kibi sync could not compile before (bad front matter)",
      ],
    ] as const) {
      validation = {
        ...validation,
        uncompiledSource: { path: "docs/a.md", extractionError },
      };
      const result = await executeUpsert(fact(), context());
      expect(result.structuredContent?.warnings).toStrictEqual([
        `FACT-a was not in the compiled KB; this write updated its authored file docs/a.md${suffix}. Run kibi sync to recompile it.`,
        "semantic",
        "scenario",
        "symbol-coverage",
        "style",
        "context",
      ]);
    }
  });
});

const settled = (store: string) =>
  readStoreWrites(store).files.filter((file) => file.endsWith(".done")).length;

describe("source-first writes", () => {
  test.each([
    ["committed now", {}],
    ["left to a batched proof commit", { deferCompiledCommit: true }],
  ])(
    "note the store write with its document before it is %s",
    async (_label, options) => {
      const store = branchStorePath(root, "develop");
      mkdirSync(store, { recursive: true });
      scope = { existing: { id: "FACT-a", source: "docs/old.md" } };
      sourceWrite = { receipt: { path: "docs/a.md", afterHash: "h" } };
      validation = {
        ...validation,
        validated: {
          entity: { id: "FACT-a", type: "fact", title: "A" },
          relationships: [{ type: "relates_to", from: "FACT-a", to: "FACT-b" }],
        },
      };
      let notedAtCommit: unknown;
      commitAnswer = () => {
        notedAtCommit = readStoreWrites(store).writes;
        return { success: true, bindings: { ChangeKind: "created" } };
      };
      const result = await executeUpsert(
        fact(),
        context({ fs: nodeFilesystem }),
        options,
      );
      // A batched proof commit settles its note once that commit is made.
      if ("deferCompiledCommit" in options) {
        expect(settled(store)).toBe(0);
        result.structuredContent?.deferredCommit?.finalize();
      }
      expect(settled(store)).toBe(1);
      const noted = [{ id: "FACT-a", source: "docs/a.md" }, { id: "FACT-a" }];
      expect(readStoreWrites(store).writes).toStrictEqual(noted);
      if (!("deferCompiledCommit" in options))
        expect(notedAtCommit).toStrictEqual(noted);
    },
  );

  test("settle the note of a commit the store never answered", async () => {
    const store = branchStorePath(root, "develop");
    mkdirSync(store, { recursive: true });
    commitAnswer = () => {
      throw new Error("socket closed");
    };
    await expect(
      executeUpsert(fact(), context({ fs: nodeFilesystem })),
    ).rejects.toThrow("socket closed");
    expect(settled(store)).toBe(1);
  });

  test("publish the authored document and commit under its path", async () => {
    scope = { existing: { id: "FACT-a", source: "docs/old.md" } };
    sourceWrite = { receipt: { path: "docs/a.md", afterHash: "h" } };
    const input = fact();
    const ctx = context({ fs: nodeFilesystem });
    const result = await executeUpsert(input, ctx, {
      sourceDocumentOverride: "bytes",
    });
    expect(sourceWriteCalls).toStrictEqual([
      [
        input,
        { id: "FACT-a", type: "fact", title: "A" },
        { id: "FACT-a", source: "docs/old.md" },
        ctx,
        "bytes",
      ],
    ]);
    expect((commitGoalCalls[0] as Row).entity).toStrictEqual({
      id: "FACT-a",
      type: "fact",
      title: "A",
      source: "docs/a.md",
    });
    expect(styleCalls).toStrictEqual([
      { id: "FACT-a", sourcePath: "docs/a.md" },
    ]);
    expect(contextCalls[0]?.[3]).toStrictEqual({ writtenPath: "docs/a.md" });
    expect(result.structuredContent?.sourceWrites).toStrictEqual([
      { path: "docs/a.md", afterHash: "h" },
    ] as never);
    expect(events.slice(0, 1)).toStrictEqual(["workspace-lock true"]);
  });

  test("read the subject notes' body from the document the write published", async () => {
    scope = { existing: { id: "FACT-a", source: "docs/old.md" } };
    sourceWrite = { receipt: { path: "docs/a.md", afterHash: "h" } };
    const bodyCalls: unknown[][] = [];
    const body = spyOn(contextWarning, "upsertDocumentBody").mockImplementation(
      (...args) => {
        bodyCalls.push(args);
        return "";
      },
    );
    try {
      await executeUpsert(fact(), context({ fs: nodeFilesystem }));
      expect(bodyCalls.map((call) => call[3])).toStrictEqual([
        { writtenPath: "docs/a.md" },
      ]);
    } finally {
      body.mockRestore();
    }
  });

  test("warn after the context warning when the written document lacks its inventory", async () => {
    scope = { existing: undefined };
    sourceWrite = { receipt: { path: "docs/a.md", afterHash: "h" } };
    const calls: unknown[][] = [];
    const spy = spyOn(
      inventoryWarning,
      "inventoryCommitWarnings",
    ).mockImplementation((...args) => {
      calls.push(args);
      return ["inventory"];
    });
    try {
      const result = await executeUpsert(
        fact(),
        context({ fs: nodeFilesystem }),
      );
      expect(calls).toStrictEqual([["fact", root, "docs/a.md", []]]);
      expect(result.structuredContent?.warnings.slice(-2)).toStrictEqual([
        "context",
        "inventory",
      ]);
      sourceWrite = null;
      await executeUpsert(fact(), context({ fs: nodeFilesystem }));
      expect(calls.at(-1)).toStrictEqual(["fact", root, undefined, []]);
    } finally {
      spy.mockRestore();
    }
  });

  test("write nothing when the scope names no document or the writer declines", async () => {
    scope = { existing: undefined };
    const declined = await executeUpsert(
      fact(),
      context({ fs: nodeFilesystem }),
    );
    expect(sourceWriteCalls).toHaveLength(1);
    expect("sourceWrites" in (declined.structuredContent ?? {})).toBe(false);
    scope = null;
    sourceWrite = { receipt: { path: "docs/a.md" } };
    await executeUpsert(fact(), context({ fs: nodeFilesystem }));
    expect(sourceWriteCalls).toHaveLength(1);
  });

  test("roll the document back when the commit fails", async () => {
    scope = { existing: undefined };
    sourceWrite = { receipt: { path: "docs/a.md" } };
    commitAnswer = () =>
      ({ success: false, bindings: {}, error: "no" }) as never;
    await failure(executeUpsert(fact(), context({ fs: nodeFilesystem })));
    expect(sourceRollbacks).toBe(1);
  });

  test("report a document rollback that fails", async () => {
    scope = { existing: undefined };
    sourceWrite = { receipt: { path: "docs/a.md" } };
    commitAnswer = () =>
      ({ success: false, bindings: {}, error: "no" }) as never;
    for (const [rollbackError, text] of [
      [new Error("disk full"), "disk full"],
      ["raw", "raw"],
    ] as const) {
      sourceRollbackFailure = rollbackError;
      releases = [];
      const error = await failure(
        executeUpsert(fact(), context({ fs: nodeFilesystem })),
      );
      expect(error).toBeInstanceOf(MutationRollbackFailureError);
      expect(error.message).toBe(
        `Upsert failed and authored source rollback failed for FACT-a: ${text}`,
      );
      const aggregate = error as MutationRollbackFailureError;
      expect(aggregate.errors).toHaveLength(2);
      expect(aggregate.errors[1]).toBe(rollbackError);
      expect(aggregate.rollbackFailures).toStrictEqual([
        { step: "authored-source", error: rollbackError },
      ]);
      expect(releases).toStrictEqual([
        ["compiler", undefined, { error }, false],
        ["workspace", LOCK, { error }, false],
      ]);
    }
  });
});

describe("relationship shards", () => {
  const relationship = (to: string, from = "FACT-a") => ({
    type: "relates_to",
    from,
    to,
  });

  test("append each relationship and bind the changed shards", async () => {
    const existing = shardOf("FACT-a");
    mkdirSync(path.dirname(existing), { recursive: true });
    writeFileSync(existing, "old");
    validation = {
      ...validation,
      validated: {
        entity: { id: "FACT-a", type: "fact" },
        relationships: [
          relationship("FACT-b"),
          relationship("FACT-c"),
          relationship("FACT-d", "ZZZ-new"),
          { type: "relates_to", to: "FACT-e" },
          { type: 7, from: "FACT-a", to: "FACT-f" },
          { type: "relates_to", from: "FACT-a", to: 7 },
          { type: "relates_to", from: "", to: "FACT-g" },
        ],
      },
    };
    const result = await executeUpsert(fact(), context({ fs: nodeFilesystem }));
    expect(appended).toStrictEqual(
      ["FACT-b", "FACT-c", "FACT-d", "FACT-e"].map((to, index) => ({
        kbRoot: path.join(root, ".kb"),
        type: "relates_to",
        from: index === 2 ? "ZZZ-new" : "FACT-a",
        to,
        created_at: "2026-09-05T00:00:00.000Z",
        created_by: "kibi/upsert",
        source: "mcp://kibi/upsert",
      })),
    );
    const created = shardOf("ZZZ-new");
    const after = readFileSync(existing, "utf8");
    expect(receipts).toStrictEqual(
      [
        [root, relative(existing), sha(after)],
        [root, relative(created), sha("+row")],
      ].sort((a, b) => String(a[1]).localeCompare(String(b[1]))) as never,
    );
    expect(result.structuredContent?.sourceWrites).toStrictEqual(
      [
        {
          path: relative(existing),
          mode: "write",
          beforeHash: sha("old"),
          afterHash: sha(after),
          created: false,
        },
        {
          path: relative(created),
          mode: "write",
          beforeHash: null,
          afterHash: sha("+row"),
          created: true,
        },
      ].sort((a, b) => a.path.localeCompare(b.path)) as never,
    );
    expect(result.structuredContent?.relationships_created).toBe(7);
  });

  test("list the document before the shards it changed", async () => {
    scope = { existing: undefined };
    sourceWrite = { receipt: { path: "docs/a.md" } };
    validation = {
      ...validation,
      validated: {
        entity: { id: "FACT-a", type: "fact" },
        relationships: [relationship("FACT-b")],
      },
    };
    const result = await executeUpsert(fact(), context({ fs: nodeFilesystem }));
    expect(
      result.structuredContent?.sourceWrites?.map((write) => write.path),
    ).toStrictEqual(["docs/a.md", relative(shardOf("FACT-a"))]);
  });

  test("skip shards without a filesystem or relationships, and unchanged shards", async () => {
    validation = {
      ...validation,
      validated: {
        entity: { id: "FACT-a", type: "fact" },
        relationships: [relationship("FACT-b")],
      },
    };
    await executeUpsert(fact(), context());
    expect(appended).toStrictEqual([]);
    appendEffect = () => undefined;
    const shard = shardOf("FACT-a");
    mkdirSync(path.dirname(shard), { recursive: true });
    writeFileSync(shard, "same");
    const unchanged = await executeUpsert(
      fact(),
      context({ fs: nodeFilesystem }),
    );
    expect(appended).toHaveLength(1);
    expect(receipts).toStrictEqual([]);
    expect("sourceWrites" in (unchanged.structuredContent ?? {})).toBe(false);
  });

  test("report a shard that vanished after its write", async () => {
    validation = {
      ...validation,
      validated: {
        entity: { id: "FACT-a", type: "fact" },
        relationships: [relationship("FACT-b")],
      },
    };
    const shard = shardOf("FACT-a");
    commitAnswer = () => {
      rmSync(shard);
      return { success: true, bindings: { ChangeKind: "updated" } };
    };
    const result = await executeUpsert(fact(), context({ fs: nodeFilesystem }));
    const warning = `Relationship shard vanished after write: ${relative(shard)}`;
    expect(result.structuredContent).toMatchObject({
      status: "committed_with_repairs",
      effectFailures: [
        {
          kind: "workspace-write",
          errorCode: "RELATIONSHIP_SHARD_WRITE_FAILED",
          detail: warning,
        },
      ],
      nextActions: [
        {
          operation: "kb_check",
          reason:
            "Relationship shard publication failed after the KB commit; inspect the shard diagnostics and repair the canonical YAML before syncing.",
          required: true,
        },
      ],
    });
    expect(result.structuredContent?.warnings.at(-1)).toBe(warning);
    appendEffect = () => undefined;
    commitAnswer = () => ({
      success: true,
      bindings: { ChangeKind: "updated" },
    });
    const never = await executeUpsert(fact(), context({ fs: nodeFilesystem }));
    expect("status" in (never.structuredContent ?? {})).toBe(false);
  });

  test("restore the shards when the commit fails", async () => {
    const shard = shardOf("FACT-a");
    mkdirSync(path.dirname(shard), { recursive: true });
    writeFileSync(shard, "old");
    validation = {
      ...validation,
      validated: {
        entity: { id: "FACT-a", type: "fact" },
        relationships: [
          relationship("FACT-b"),
          relationship("FACT-c"),
          relationship("FACT-d", "ZZZ-new"),
        ],
      },
    };
    commitAnswer = () =>
      ({ success: false, bindings: {}, error: "no" }) as never;
    await failure(executeUpsert(fact(), context({ fs: nodeFilesystem })));
    expect(readFileSync(shard, "utf8")).toBe("old");
    expect(existsSync(shardOf("ZZZ-new"))).toBe(false);
    expect(restoredTimes).toHaveLength(1);
    expect(restoredTimes[0]?.[0]).toBe(shard);
    expect(restoredTimes[0]?.[1]).toMatchObject({ mtime: expect.any(Date) });
  });

  test("leave a shard another writer changed after the write", async () => {
    const shard = shardOf("FACT-a");
    validation = {
      ...validation,
      validated: {
        entity: { id: "FACT-a", type: "fact" },
        relationships: [relationship("FACT-b")],
      },
    };
    commitAnswer = () => {
      writeFileSync(shard, "someone else");
      return { success: false, bindings: {}, error: "no" } as never;
    };
    const warn = spyOn(console, "warn").mockImplementation(() => undefined);
    spies.push(warn);
    await failure(executeUpsert(fact(), context({ fs: nodeFilesystem })));
    expect(readFileSync(shard, "utf8")).toBe("someone else");
    expect(warn.mock.calls).toStrictEqual([
      [
        `Skipped relationship shard rollback for ${path.relative(process.cwd(), shard)}: shard changed after the Kibi write.`,
      ],
    ]);
    commitAnswer = () => {
      rmSync(shard);
      mkdirSync(shard);
      return { success: false, bindings: {}, error: "no" } as never;
    };
    await failure(executeUpsert(fact(), context({ fs: nodeFilesystem })));
    expect(warn.mock.calls).toHaveLength(2);
  });

  test("remove a shard the append never produced", async () => {
    const shard = shardOf("FACT-a");
    appendEffect = () => undefined;
    validation = {
      ...validation,
      validated: {
        entity: { id: "FACT-a", type: "fact" },
        relationships: [relationship("FACT-b")],
      },
    };
    commitAnswer = () => {
      mkdirSync(path.dirname(shard), { recursive: true });
      writeFileSync(shard, "late");
      return { success: false, bindings: {}, error: "no" } as never;
    };
    await failure(executeUpsert(fact(), context({ fs: nodeFilesystem })));
    expect(existsSync(shard)).toBe(false);
  });

  test("refuse a shard path outside the relationship lane", () => {
    const lane = path.join(root, ".kb", "relationships");
    expect(() =>
      assertRelationshipShardContained(root, path.join(lane, "a.yaml")),
    ).not.toThrow();
    for (const shard of [
      path.join(root, ".kb", "relationshipsX", "a.yaml"),
      lane,
      path.join(root, "a.yaml"),
    ]) {
      let error: unknown;
      try {
        assertRelationshipShardContained(root, shard);
      } catch (caught) {
        error = caught;
      }
      expect([
        (error as OperationError).code,
        (error as OperationError).detail,
      ]).toStrictEqual([
        "SOURCE_PATH_INVALID",
        `Relationship shard escapes the canonical workspace lane: ${shard}`,
      ]);
    }
    const outside = scratch({}, "kibi-upsert-outside-");
    cleanups.push(outside.cleanup);
    mkdirSync(path.join(root, ".kb"), { recursive: true });
    symlinkSync(outside.root, lane);
    const escaped = path.join(lane, "a.yaml");
    let error: unknown;
    try {
      assertRelationshipShardContained(root, escaped);
    } catch (caught) {
      error = caught;
    }
    expect([
      (error as OperationError).code,
      (error as OperationError).detail,
    ]).toStrictEqual([
      "SOURCE_PATH_INVALID",
      `Relationship shard follows a symlink outside the workspace: ${escaped}`,
    ]);
  });
});

describe("upsert locks and plan recovery", () => {
  test("hold the workspace lock and settle pending plans for a source-first write", async () => {
    recoveries = [
      { action: "none", detail: "quiet" },
      { action: "completed", detail: "Completed plan." },
    ];
    const result = await executeUpsert(fact(), context({ fs: nodeFilesystem }));
    expect(events).toStrictEqual(["workspace-lock true"]);
    expect(settleCalls).toStrictEqual([{ branch: attachment(), prolog }]);
    expect(result.structuredContent?.warnings[0]).toBe("Completed plan.");
    expect(releases).toStrictEqual([
      ["compiler", undefined, undefined, true],
      ["workspace", LOCK, undefined, true],
    ]);
  });

  test("settle against the resolved branch when the context has none", async () => {
    resolved = attachment();
    await executeUpsert(
      fact(),
      context({ fs: nodeFilesystem, branchAttachment: undefined }),
    );
    expect(settleCalls[0]?.branch).toStrictEqual(attachment());
  });

  test("take no workspace lock when compiled-only, held, or without a filesystem", async () => {
    await executeUpsert(fact(), context());
    await executeUpsert(
      fact(),
      context({ fs: nodeFilesystem, sourceFirst: false }),
    );
    await executeUpsert(
      fact(),
      context({ fs: nodeFilesystem, sourceMutationLockHeld: true }),
    );
    expect(events).toStrictEqual([]);
    expect(settleCalls).toStrictEqual([]);
  });

  test("hold the symbol compiler lock only for a source-first symbol", async () => {
    validation = {
      ...validation,
      validated: { entity: { id: "SYM-a", type: "symbol" }, relationships: [] },
    };
    const symbol = { type: "symbol", id: "SYM-a", properties: {} } as never;
    await executeUpsert(
      symbol,
      context({ fs: nodeFilesystem, sourceMutationLockHeld: true }),
    );
    expect(events).toStrictEqual(["compiler-lock true"]);
    expect(releases[0]).toStrictEqual(["compiler", COMPILER, undefined, true]);
    events = [];
    await executeUpsert(symbol, context());
    await executeUpsert(
      symbol,
      context({
        fs: nodeFilesystem,
        sourceFirst: false,
        sourceMutationLockHeld: true,
      }),
    );
    await executeUpsert(
      fact(),
      context({ fs: nodeFilesystem, sourceMutationLockHeld: true }),
    );
    expect(events).toStrictEqual([]);
  });

  test("release the workspace lock even when the compiler release throws", async () => {
    spies.push(
      spyOn(compilerLock, "releaseSymbolCompilerLock").mockImplementation(
        () => {
          throw new Error("compiler release failed");
        },
      ),
    );
    expect(
      (await failure(executeUpsert(fact(), context({ fs: nodeFilesystem }))))
        .message,
    ).toBe("compiler release failed");
    expect(releases).toStrictEqual([["workspace", LOCK, undefined, true]]);
  });

  test("passes the receipt prune option through", async () => {
    await executeUpsert(fact(), context(), { allowReceiptsPrune: true });
    await executeUpsert(fact(), context(), {
      allowReceiptsPrune: "yes" as never,
    });
    expect(validationCalls.map((call) => call[2])).toStrictEqual([
      { allowReceiptsPrune: true },
      { allowReceiptsPrune: false },
    ]);
  });
});

describe("upsert failures", () => {
  test("keep typed refusals typed and add settled notes", async () => {
    recoveries = [{ action: "completed", detail: "Completed plan." }];
    for (const refusal of [
      new InputError("BAD", "bad input"),
      new OperationError("ENGINE", "engine down", true),
    ]) {
      validationFailure = refusal;
      releases = [];
      const error = await failure(
        executeUpsert(fact(), context({ fs: nodeFilesystem })),
      );
      expect(error.constructor).toBe(refusal.constructor);
      expect((error as InputError).detail).toBe(
        `${refusal.detail} [settled before this failure: Completed plan.]`,
      );
      expect(releases[1]).toStrictEqual(["workspace", LOCK, { error }, false]);
    }
    validationFailure = new KbRejection("VALIDATION_FAILED", "nope");
    releases = [];
    const rejection = await failure(
      executeUpsert(fact(), context({ fs: nodeFilesystem })),
    );
    expect(rejection.message).toBe(
      "Upsert execution failed: nope [settled before this failure: Completed plan.]",
    );
    expect((rejection as KbRejection).code).toBe("VALIDATION_FAILED");
    expect(releases[1]).toStrictEqual([
      "workspace",
      LOCK,
      { error: rejection },
      false,
    ]);
  });

  test("report a derived effect that failed after the commit", async () => {
    validation = {
      ...validation,
      validated: {
        entity: { id: "FACT-a", type: "fact" },
        relationships: [{ type: "relates_to", from: "FACT-a", to: "FACT-b" }],
      },
      semantic: {
        receipt: { candidate_lane: "x", propositions: [] },
        warnings: [],
      },
    };
    recoveries = [{ action: "completed", detail: "Completed plan." }];
    for (const [thrown, detail, kind] of [
      [new Error("coverage failed"), "coverage failed", "updated"],
      ["raw", "raw", "created"],
    ] as const) {
      commitAnswer = () => ({ success: true, bindings: { ChangeKind: kind } });
      spies.push(
        spyOn(warningsModule, "scenarioCoverageWarnings").mockImplementation(
          async () => {
            throw thrown;
          },
        ),
      );
      releases = [];
      const result = await executeUpsert(
        fact(),
        context({ fs: nodeFilesystem }),
      );
      expect(result).toStrictEqual({
        content: [
          {
            type: "text",
            text: "Upserted FACT-a, but a derived effect requires repair.",
          },
        ],
        structuredContent: {
          created: kind === "created" ? 1 : 0,
          updated: kind === "updated" ? 1 : 0,
          relationships_created: 1,
          warnings: ["Completed plan.", detail],
          semanticAdvisor: { candidate_lane: "x" },
          status: "committed_with_repairs",
          effectFailures: [
            {
              kind: "derived-effect",
              errorCode: "POST_COMMIT_EFFECT_FAILED",
              detail,
            },
          ],
          nextActions: [
            {
              operation: "kb_status",
              reason:
                "The compiled mutation committed; inspect the authoritative source and derived status before repairing.",
              required: true,
            },
            {
              operation: "kb_sync",
              reason:
                "Recompile canonical source files after the committed derived effect failure; do not retry the original upsert.",
              required: true,
            },
          ],
        } as never,
      });
      expect(releases[1]).toStrictEqual(["workspace", LOCK, undefined, true]);
    }
  });

  test("report a repair before the change kind was known", async () => {
    commitAnswer = () => ({ success: true, bindings: {} });
    const result = await executeUpsert(fact(), context());
    expect([
      result.structuredContent?.created,
      result.structuredContent?.updated,
      result.structuredContent?.relationships_created,
    ]).toStrictEqual([0, 0, 0]);
  });
});

describe("symbol coordinates", () => {
  const symbol = { type: "symbol", id: "SYM-a", properties: {} } as never;
  const symbolContext = () =>
    context({ fs: nodeFilesystem, sourceMutationLockHeld: true });

  beforeEach(() => {
    scope = { existing: undefined };
    sourceWrite = { receipt: { path: "symbols.yaml" } };
    validation = {
      ...validation,
      validated: {
        entity: { id: "SYM-a", type: "symbol", title: "Payload" },
        relationships: [],
      },
    };
  });

  test("refresh the coordinates and commit the re-extracted entity", async () => {
    refresh = {
      refreshed: true,
      found: true,
      outcome: "updated",
      publication: {},
      unplaced: "no declaration named SYM-a",
    };
    extracted = [
      {
        entity: { id: "SYM-a", type: "symbol", title: "Canon" },
        sourceFile: "src/a.ts",
      },
    ];
    const ctx = symbolContext();
    const result = await executeUpsert(symbol, ctx);
    expect(refreshCalls).toStrictEqual([
      ["SYM-a", path.join(root, "symbols.yaml"), ctx],
    ]);
    expect(events).toContain("extract 1 symbols.yaml");
    expect((commitGoalCalls[0] as Row).entity).toStrictEqual({
      id: "SYM-a",
      type: "symbol",
      title: "Canon",
      sourceFile: "src/a.ts",
      source: "symbols.yaml",
    });
    expect(result.structuredContent?.warnings.at(-1)).toBe(
      "SYM-a has no symbol coordinates: no declaration named SYM-a. Until Kibi places it, its link is not checked against the code (impact review, coverage and proofs do not see it there). Use the name the extractor gives the declaration, install the plugins and grammar packs kibi doctor names, or add symbol_role and granularity_reason for a file-level link.",
    );
  });

  test("tell how a pending symbol with no span becomes active", async () => {
    refresh = {
      refreshed: false,
      found: true,
      unplaced: "src/a.ts does not exist",
    };
    extracted = [
      {
        entity: { id: "SYM-a", type: "symbol", status: "pending" },
        sourceFile: "src/a.ts",
      },
    ];
    const result = await executeUpsert(symbol, symbolContext());
    expect(result.structuredContent?.warnings.at(-1)).toBe(
      "SYM-a has no symbol coordinates: src/a.ts does not exist. It is pending, so kibi check --staged blocks a commit that holds it. Write the declaration it names, then run kibi sync --refresh-symbol-coordinates, which makes it active.",
    );
  });

  test("commit an extracted entity without a source file as extracted", async () => {
    await executeUpsert(symbol, symbolContext());
    expect((commitGoalCalls[0] as Row).entity).toStrictEqual({
      id: "SYM-a",
      type: "symbol",
      title: "Canon",
      source: "symbols.yaml",
    });
    const warnings =
      (await executeUpsert(symbol, symbolContext())).structuredContent
        ?.warnings ?? [];
    expect(
      warnings.some((warning) => warning.includes("has no symbol coordinates")),
    ).toBe(false);
  });

  test("skip the refresh without a document, a filesystem or source-first mode", async () => {
    sourceWrite = null;
    await executeUpsert(symbol, symbolContext());
    sourceWrite = { receipt: { path: "symbols.yaml" } };
    await executeUpsert(symbol, context());
    await executeUpsert(
      symbol,
      context({
        fs: nodeFilesystem,
        sourceFirst: false,
        sourceMutationLockHeld: true,
      }),
    );
    await executeUpsert(fact(), symbolContext());
    expect(refreshCalls).toStrictEqual([]);
  });

  test("fail when the refresh or the manifest loses the symbol", async () => {
    const reasons: string[] = [];
    for (const result of [
      { found: false },
      { found: true, outcome: "removed" },
    ]) {
      refresh = result;
      reasons.push(
        (await failure(executeUpsert(symbol, symbolContext()))).message,
      );
    }
    refresh = { found: true, outcome: "updated" };
    manifestRecords = () => [{ id: "SYM-other" }];
    reasons.push(
      (await failure(executeUpsert(symbol, symbolContext()))).message,
    );
    manifestRecords = () => [{ id: "SYM-a" }];
    extracted = [];
    reasons.push(
      (await failure(executeUpsert(symbol, symbolContext()))).message,
    );
    manifestRecords = () => {
      throw new Error("bad yaml");
    };
    reasons.push(
      (await failure(executeUpsert(symbol, symbolContext()))).message,
    );
    manifestRecords = () => {
      throw "raw";
    };
    reasons.push(
      (await failure(executeUpsert(symbol, symbolContext()))).message,
    );
    expect(reasons).toStrictEqual([
      "Upsert execution failed: Coordinate refresh could not find SYM-a in the authored symbol manifest",
      "Upsert execution failed: Coordinate refresh could not find SYM-a in the authored symbol manifest",
      "Upsert execution failed: Canonical symbol manifest symbols.yaml no longer contains SYM-a after coordinate refresh",
      "Upsert execution failed: Canonical symbol manifest symbols.yaml no longer contains SYM-a after coordinate refresh",
      "Upsert execution failed: Canonical symbol manifest symbols.yaml could not be compiled after coordinate refresh: bad yaml",
      "Upsert execution failed: Canonical symbol manifest symbols.yaml could not be compiled after coordinate refresh: raw",
    ]);
  });

  test("keep a pending symbol whose stale coordinates were dropped", async () => {
    refresh = { found: true, outcome: "removed", unplaced: "it is gone" };
    manifestRecords = () => [{ id: "SYM-a" }];
    extracted = [
      {
        entity: { id: "SYM-a", type: "symbol", status: "pending" },
        relationships: [],
      },
    ];
    const result = await executeUpsert(symbol, symbolContext());
    expect(result.structuredContent?.warnings.join(" ")).toContain(
      "SYM-a has no symbol coordinates: it is gone. It is pending",
    );
  });

  test("roll the coordinates back, reporting a failed rollback first", async () => {
    refresh = { found: false, publication: {} };
    await failure(executeUpsert(symbol, symbolContext()));
    expect([coordinateRollbacks, sourceRollbacks]).toStrictEqual([1, 1]);
    coordinateRollbackFailure = new Error("artifact locked");
    sourceRollbackFailure = new Error("source locked");
    const error = await failure(executeUpsert(symbol, symbolContext()));
    expect(error).toBeInstanceOf(MutationRollbackFailureError);
    expect(error.message).toBe(
      "Upsert failed and coordinate artifact rollback failed for SYM-a",
    );
    const aggregate = error as MutationRollbackFailureError;
    expect((aggregate.errors[0] as Error).message).toBe(
      "Coordinate refresh could not find SYM-a in the authored symbol manifest",
    );
    expect(aggregate.errors[1]).toBe(coordinateRollbackFailure);
    expect(aggregate.rollbackFailures.map((f) => f.step)).toStrictEqual([
      "symbol-coordinates",
      "authored-source",
    ]);
    expect(releases.at(-2)).toStrictEqual([
      "compiler",
      COMPILER,
      { error },
      false,
    ]);
  });
});

describe("deferred commits", () => {
  test("prepare the write and leave the commit to the caller", async () => {
    scope = { existing: undefined };
    sourceWrite = { receipt: { path: "docs/a.md" } };
    validation = {
      ...validation,
      validated: {
        entity: { id: "FACT-a", type: "fact", claim_key: "k" },
        relationships: [{ type: "relates_to", from: "FACT-a", to: "FACT-b" }],
      },
      semantic: {
        receipt: { candidate_lane: "x", propositions: [] },
        warnings: ["semantic"],
      },
    };
    recoveries = [{ action: "completed", detail: "Completed plan." }];
    const result = await executeUpsert(
      fact({ _skipContradictionCheck: true }),
      context({ fs: nodeFilesystem }),
      { deferCompiledCommit: true },
    );
    const deferred = result.structuredContent?.deferredCommit as {
      entity: Row;
      relationships: Row[];
      skipContradictionCheck: boolean;
      state: string;
      finalize: () => void;
      rollback: () => Promise<unknown>;
    };
    expect(result).toStrictEqual({
      content: [
        { type: "text", text: "Prepared FACT-a for a batched proof commit." },
      ],
      structuredContent: {
        created: 0,
        updated: 0,
        relationships_created: 1,
        warnings: ["Completed plan.", "semantic"],
        semanticAdvisor: { candidate_lane: "x" },
        claimKey: "k",
        deferredCommit: deferred,
        sourceWrites: [{ path: "docs/a.md" }],
      } as never,
    });
    expect([
      deferred.entity,
      deferred.relationships,
      deferred.skipContradictionCheck,
      deferred.state,
    ]).toStrictEqual([
      { id: "FACT-a", type: "fact", claim_key: "k", source: "docs/a.md" },
      [{ type: "relates_to", from: "FACT-a", to: "FACT-b" }],
      true,
      "prepared",
    ]);
    expect(goals).toStrictEqual([]);
    expect(releases[1]).toStrictEqual(["workspace", LOCK, undefined, false]);
    deferred.finalize();
    expect(deferred.state).toBe("committed");
    expect(() => deferred.finalize()).toThrow(
      "Cannot finalize deferred upsert FACT-a from state committed",
    );
    await expect(deferred.rollback()).rejects.toThrow(
      "Cannot roll back deferred upsert FACT-a after its compiled commit",
    );
    expect(sourceRollbacks).toBe(0);
  });

  test("roll back a prepared write once", async () => {
    scope = { existing: undefined };
    sourceWrite = { receipt: { path: "docs/a.md" } };
    const result = await executeUpsert(
      fact({ _skipContradictionCheck: "yes" }),
      context({ fs: nodeFilesystem }),
      { deferCompiledCommit: true },
    );
    const deferred = result.structuredContent?.deferredCommit as {
      skipContradictionCheck: boolean;
      state: string;
      finalize: () => void;
      rollback: () => Promise<unknown>;
    };
    expect(deferred.skipContradictionCheck).toBe(false);
    expect("sourceWrites" in (result.structuredContent ?? {})).toBe(true);
    const first = deferred.rollback();
    expect(deferred.state).toBe("rolling_back");
    expect(deferred.rollback()).toBe(first);
    expect(() => deferred.finalize()).toThrow(
      "Cannot finalize deferred upsert FACT-a from state rolling_back",
    );
    expect(await first).toStrictEqual([]);
    expect(deferred.state).toBe("rolled_back");
    expect(await deferred.rollback()).toStrictEqual([]);
    expect(sourceRollbacks).toBe(1);
  });

  test("settle the note of a write that is rolled back", async () => {
    const store = branchStorePath(root, "develop");
    mkdirSync(store, { recursive: true });
    scope = { existing: undefined };
    sourceWrite = { receipt: { path: "docs/a.md" } };
    const result = await executeUpsert(
      fact(),
      context({ fs: nodeFilesystem }),
      { deferCompiledCommit: true },
    );
    expect(settled(store)).toBe(0);
    await (
      result.structuredContent?.deferredCommit as {
        rollback: () => Promise<unknown>;
      }
    ).rollback();
    expect(settled(store)).toBe(1);
  });

  test("return the captured rollback failures only once", async () => {
    scope = { existing: undefined };
    sourceWrite = { receipt: { path: "docs/a.md" } };
    sourceRollbackFailure = new Error("source locked");
    const result = await executeUpsert(
      fact(),
      context({ fs: nodeFilesystem }),
      {
        deferCompiledCommit: true,
      },
    );
    const deferred = result.structuredContent?.deferredCommit as {
      rollback: () => Promise<unknown>;
    };
    expect(await deferred.rollback()).toStrictEqual([
      { step: "authored-source", error: sourceRollbackFailure },
    ]);
    expect(await deferred.rollback()).toStrictEqual([]);
  });

  test("commit the validated entity when no document was written", async () => {
    const result = await executeUpsert(fact(), context(), {
      deferCompiledCommit: true,
    });
    const deferred = result.structuredContent?.deferredCommit as {
      entity: Row;
    };
    expect(deferred.entity).toStrictEqual({
      id: "FACT-a",
      type: "fact",
      title: "A",
    });
    expect("sourceWrites" in (result.structuredContent ?? {})).toBe(false);
    expect("semanticAdvisor" in (result.structuredContent ?? {})).toBe(false);
  });
});

describe("a write refused before validation", () => {
  const misplaced = () => fact({ properties: { title: "A", why: "reason" } });

  test("throws the placement refusal, or reports it as an invalid dry run", async () => {
    const error = (await failure(
      executeUpsert(misplaced(), context()),
    )) as KbRejection;
    expect(error).toBeInstanceOf(KbRejection);
    expect(error.code).toBe("VALIDATION_FAILED");
    expect(validationCalls).toHaveLength(0);
    const dryInput = { ...(misplaced() as object), dryRun: true } as never;
    const refusal = reasonFieldsMisplacedRefusal(
      dryInput as unknown as Record<string, unknown>,
    ) as KbRejection;
    const dry = await executeUpsert(dryInput, context());
    expect(dry).toStrictEqual(refusedDryRun(refusal));
    expect(dry.content).toStrictEqual([
      {
        type: "text",
        text: `kb_validate_upsert: payload is invalid. ${refusal.message}`,
      },
    ]);
    expect(dry.structuredContent).toStrictEqual({
      valid: false,
      errors: [refusal.message],
      warnings: [],
      semanticAdvisor: null,
      normalizedPreview: null,
      errorCode: "VALIDATION_FAILED",
      rejection: {
        code: "VALIDATION_FAILED",
        issues: [{ rule: "reason_field_misplaced", field: "properties.why" }],
      },
      dryRun: true,
      skippedEffects: ["kb-write", "workspace-write"],
    } as never);
  });

  test("throws anything but a refusal, even from a dry run", async () => {
    spies.push(
      spyOn(assumptions, "carrySupersededAssumptions").mockRejectedValue(
        new Error("broken"),
      ),
    );
    for (const dryRun of [true, false])
      expect(
        (await failure(executeUpsert(fact({ dryRun }), context()))).message,
      ).toBe("broken");
  });

  test("reads the reasons of what a requirement supersedes with the store, and keeps their notes first", async () => {
    const reasons = spyOn(
      supersedeReason,
      "assertSupersededReasons",
    ).mockResolvedValue(["reason note"]);
    const carry = spyOn(
      assumptions,
      "carrySupersededAssumptions",
    ).mockImplementation(async (input) => ({
      input,
      notes: ["carried note"],
    }));
    spies.push(reasons, carry);
    const input = { type: "req", id: "REQ-a", properties: { title: "A" } };
    const result = await executeUpsert(input as never, context());
    expect(reasons.mock.calls).toStrictEqual([
      [input, { prolog, workspaceRoot: root }],
    ] as never);
    expect(carry.mock.calls).toStrictEqual([[input, prolog]] as never);
    const warnings = result.structuredContent?.warnings ?? [];
    expect(warnings.indexOf("reason note")).toBeGreaterThan(-1);
    expect(warnings.indexOf("carried note")).toBe(
      warnings.indexOf("reason note") + 1,
    );
  });

  test("a dry run without a store reads no reasons", async () => {
    const reasons = spyOn(
      supersedeReason,
      "assertSupersededReasons",
    ).mockResolvedValue(["reason note"]);
    const carry = spyOn(
      assumptions,
      "carrySupersededAssumptions",
    ).mockImplementation(async (input) => ({ input, notes: [] }));
    const preview = spyOn(
      validateModule,
      "executeValidateUpsert",
    ).mockResolvedValue({
      content: [{ type: "text", text: "preview" }],
      structuredContent: { valid: true } as never,
    });
    spies.push(reasons, carry, preview);
    const input = fact({ dryRun: true });
    const result = await executeUpsert(input, context({ prolog: undefined }));
    expect(result.structuredContent).toMatchObject({ valid: true });
    expect(reasons.mock.calls).toHaveLength(0);
    expect(carry.mock.calls).toStrictEqual([[input, undefined]] as never);
  });
});

describe("a batch write", () => {
  const edge = (from: string, to: string) => ({
    type: "relates_to",
    from,
    to,
  });
  const key = (selector: Row) =>
    `${selector.type}\0${selector.from}\0${selector.to}`;
  const factInput = (id: string) => ({
    type: "fact",
    id,
    properties: { title: id },
  });
  const factEntity = (id: string) => ({ id, type: "fact", title: id });
  const what = JSON.stringify({
    after: [],
    introduced: [],
    removed: [],
    unchanged: [],
  });
  let batchGoalCalls: unknown[][];
  let preflightCalls: unknown[][];
  let publishCalls: unknown[][];
  let publishRollbacks: number;
  let publishRollbackFailure: unknown;
  let preflight: (selectors: Row[], call: number) => Row;
  let published: { sourceWrites: Row[] };
  const answerWith = (kinds: string) => {
    commitAnswer = (): PrologQueryResult =>
      goals.at(-1)?.includes("what_if_analysis_json") === true
        ? { success: true, bindings: { JsonString: what } }
        : { success: true, bindings: { ChangeKinds: kinds } };
  };

  beforeEach(() => {
    batchGoalCalls = [];
    preflightCalls = [];
    publishCalls = [];
    publishRollbacks = 0;
    publishRollbackFailure = undefined;
    published = { sourceWrites: [] };
    preflight = (selectors) => ({
      shardRoot: "",
      preflight: selectors,
      liveByKey: new Map(selectors.map((selector) => [key(selector), true])),
      sourcePatches: new Map(),
      errors: [],
      errorCodes: [],
    });
    spies.push(
      spyOn(deleteModule, "preflightRelationshipRemovals").mockImplementation(
        async (...args) => {
          preflightCalls.push(args);
          return preflight(
            args[0] as unknown as Row[],
            preflightCalls.length,
          ) as never;
        },
      ),
      spyOn(deleteModule, "publishRelationshipRemovalFiles").mockImplementation(
        async (...args) => {
          publishCalls.push(args);
          return {
            ...published,
            rollback: async () => {
              publishRollbacks += 1;
              if (publishRollbackFailure !== undefined)
                throw publishRollbackFailure;
            },
          } as never;
        },
      ),
      spyOn(contradictions, "buildUpsertBatchCommitGoal").mockImplementation(
        (...args) => {
          batchGoalCalls.push(args);
          return "kb_commit_upsert_batch(stub)";
        },
      ),
    );
    validationFor = (payload) => ({
      ...validation,
      validated: {
        entity: { ...factEntity(String(payload.id)) },
        relationships:
          payload.id === "FACT-b"
            ? [edge("FACT-b", "FACT-x"), edge("FACT-b", "FACT-y")]
            : payload.id === "FACT-a"
              ? [edge("FACT-a", "FACT-b")]
              : [],
      },
    });
  });

  test("refuses a planned fact listed twice as a refused shape", async () => {
    const error = await failure(
      executeUpsert(
        fact({ plannedFacts: [factInput("FACT-b"), factInput("FACT-b")] }),
        context(),
      ),
    );
    expect(error).toMatchObject({ code: "ENTITY_VALIDATION_FAILED" });
    expect(error.message).toContain(
      "planned fact FACT-b is invalid: plannedFacts lists it more than once",
    );
  });

  test("validates the payload with the planned facts staged, and refuses a removal the batch adds", async () => {
    answerWith("[created,created]");
    const planned = [factInput("FACT-b")];
    const added = await failure(
      executeUpsert(
        fact({
          plannedFacts: planned,
          removeRelationships: [edge("FACT-b", "FACT-x")],
        }),
        context(),
      ),
    );
    expect(added.message).toContain(
      "removeRelationships: relates_to FACT-b->FACT-x is also added by this batch. Nothing was written.",
    );
    const own = await failure(
      executeUpsert(
        fact({
          plannedFacts: planned,
          removeRelationships: [edge("FACT-a", "FACT-b")],
        }),
        context(),
      ),
    );
    expect(own.message).toContain(
      "relates_to FACT-a->FACT-b is also added by this batch",
    );
    const staged = (
      validationCalls.at(-1)?.[2] as {
        staged: { entities: Map<string, unknown> };
      }
    ).staged;
    expect([...staged.entities.keys()]).toStrictEqual(["FACT-b"]);
    expect(validationCalls.at(-1)?.[2]).toMatchObject({
      allowReceiptsPrune: false,
    });
    expect(goals).toStrictEqual([]);
  });

  test("a batch contradiction is refused before anything is written", async () => {
    commitAnswer = () => ({
      success: true,
      bindings: {
        JsonString: JSON.stringify({
          after: [],
          introduced: [{ requirements: ["FACT-a", "REQ-z"], reason: "clash" }],
          removed: [],
          unchanged: [],
        }),
      },
    });
    scope = { existing: undefined };
    sourceWrite = { receipt: { path: "docs/a.md" } };
    const error = await failure(
      executeUpsert(
        fact({ plannedFacts: [factInput("FACT-b")] }),
        context({ fs: nodeFilesystem }),
      ),
    );
    expect(error.message).toContain("Contradiction detected");
    expect(sourceWriteCalls).toHaveLength(0);
    expect(batchGoalCalls).toHaveLength(0);
  });

  test("a plain upsert needs no batch module and commits one entity", async () => {
    commitAnswer = () => ({
      success: true,
      bindings: { ChangeKind: "updated" },
    });
    await executeUpsert(fact(), context());
    expect(goals).toStrictEqual(["commit-goal"]);
    expect(batchGoalCalls).toHaveLength(0);
    expect(preflightCalls).toHaveLength(0);
  });

  test("writes each fact's document ahead of the payload's and commits them in one batch", async () => {
    answerWith("[updated,created,created]");
    scope = { existing: undefined };
    sourceWriteFor = (input) => ({
      receipt: { path: `docs/${input.id}.md`, afterHash: `h-${input.id}` },
    });
    validation = { ...validation, relationships: [1, 2, 3] };
    const input = fact({
      plannedFacts: [factInput("FACT-b"), factInput("FACT-c")],
    });
    const ctx = context({ fs: nodeFilesystem });
    const result = await executeUpsert(input, ctx);
    expect(sourceWriteCalls.map((call) => (call[0] as Row).id)).toStrictEqual([
      "FACT-b",
      "FACT-c",
      "FACT-a",
    ]);
    expect(sourceWriteCalls[0]).toStrictEqual([
      factInput("FACT-b"),
      factEntity("FACT-b"),
      undefined,
      ctx,
    ]);
    const payloadEntry = {
      entity: { ...factEntity("FACT-a"), source: "docs/FACT-a.md" },
      relationships: [edge("FACT-a", "FACT-b")],
      skipContradictionCheck: false,
    };
    expect(batchGoalCalls).toStrictEqual([
      [
        [
          {
            entity: { ...factEntity("FACT-b"), source: "docs/FACT-b.md" },
            relationships: [edge("FACT-b", "FACT-x"), edge("FACT-b", "FACT-y")],
            skipContradictionCheck: false,
          },
          {
            entity: { ...factEntity("FACT-c"), source: "docs/FACT-c.md" },
            relationships: [],
            skipContradictionCheck: false,
          },
          payloadEntry,
        ],
        [],
      ],
    ]);
    expect(result.content[0]).toStrictEqual({
      type: "text",
      text: "Upserted FACT-a (created) with 3 relationship(s), after 2 planned fact(s) in one atomic batch.",
    });
    expect(result.structuredContent).toMatchObject({
      created: 2,
      updated: 1,
      relationships_created: 3,
      stagedFacts: ["FACT-b", "FACT-c"],
    });
    expect(result.structuredContent?.sourceWrites?.slice(0, 3)).toStrictEqual([
      { path: "docs/FACT-b.md", afterHash: "h-FACT-b" },
      { path: "docs/FACT-c.md", afterHash: "h-FACT-c" },
      { path: "docs/FACT-a.md", afterHash: "h-FACT-a" },
    ] as never);
    expect(result.structuredContent).not.toHaveProperty("removedRelationships");
    expect(preflightCalls).toHaveLength(0);
    expect(publishCalls).toHaveLength(0);
  });

  test("keeps a fact the scope or the writer leaves without a document as the store would hold it", async () => {
    answerWith("[updated,updated]");
    const input = fact({ plannedFacts: [factInput("FACT-b")] });
    // No document scope: nothing is written for the fact.
    scope = null;
    const quiet = await executeUpsert(input, context({ fs: nodeFilesystem }));
    expect(sourceWriteCalls).toHaveLength(0);
    // A document scope the writer declines.
    scope = { existing: undefined };
    sourceWrite = null;
    const declined = await executeUpsert(
      input,
      context({ fs: nodeFilesystem }),
    );
    expect(sourceWriteCalls).toHaveLength(2);
    for (const result of [quiet, declined]) {
      expect(result.structuredContent).toMatchObject({
        created: 0,
        updated: 2,
        stagedFacts: ["FACT-b"],
      });
      // Only the relationship shards were published.
      expect(
        result.structuredContent?.sourceWrites?.every((write) =>
          write.path.startsWith(".kb/relationships/"),
        ),
      ).toBe(true);
    }
    for (const call of batchGoalCalls)
      expect((call[0] as Row[])[0]?.entity).toStrictEqual(factEntity("FACT-b"));
    expect(publishRollbacks).toBe(0);
  });

  test("reports only the facts' documents when the payload writes none", async () => {
    answerWith("[created,created]");
    scope = { existing: undefined };
    sourceWriteFor = (input) =>
      input.id === "FACT-a"
        ? null
        : { receipt: { path: `docs/${input.id}.md`, afterHash: "h" } };
    validationFor = (payload) => ({
      ...validation,
      validated: { entity: factEntity(String(payload.id)), relationships: [] },
    });
    const result = await executeUpsert(
      fact({ plannedFacts: [factInput("FACT-b")] }),
      context({ fs: nodeFilesystem }),
    );
    expect(result.structuredContent?.sourceWrites).toStrictEqual([
      { path: "docs/FACT-b.md", afterHash: "h" },
    ] as never);
  });

  test("restores each fact's document, and names the step when its rollback fails", async () => {
    answerWith("[created,created]");
    scope = { existing: undefined };
    sourceWrite = { receipt: { path: "docs/x.md", afterHash: "h" } };
    sourceRollbackFailure = new Error("disk full");
    commitAnswer = () =>
      goals.at(-1)?.includes("what_if_analysis_json") === true
        ? { success: true, bindings: { JsonString: what } }
        : ({ success: false, bindings: {}, error: "no" } as never);
    const error = await failure(
      executeUpsert(
        fact({ plannedFacts: [factInput("FACT-b")] }),
        context({ fs: nodeFilesystem }),
      ),
    );
    expect(error).toBeInstanceOf(MutationRollbackFailureError);
    expect(
      (error as MutationRollbackFailureError).rollbackFailures,
    ).toStrictEqual([
      { step: "authored-source", error: sourceRollbackFailure },
      { step: "authored-source", error: sourceRollbackFailure },
    ]);
  });

  describe("removing relationships", () => {
    const removed = edge("FACT-a", "FACT-gone");

    test("commits the retracted edges with the payload, and reports them", async () => {
      answerWith("[updated]");
      const result = await executeUpsert(
        fact({ removeRelationships: [removed] }),
        context(),
      );
      expect(preflightCalls).toHaveLength(1);
      expect(preflightCalls[0]?.[0]).toStrictEqual([removed]);
      expect(batchGoalCalls).toStrictEqual([
        [
          [
            {
              entity: factEntity("FACT-a"),
              relationships: [edge("FACT-a", "FACT-b")],
              skipContradictionCheck: false,
            },
          ],
          [removed],
        ],
      ]);
      expect(publishCalls).toHaveLength(0);
      expect(result.content[0]).toStrictEqual({
        type: "text",
        text: "Upserted FACT-a (updated) with 0 relationship(s), removing 1 relationship(s).",
      });
      expect(result.structuredContent).toMatchObject({
        created: 0,
        updated: 1,
        relationships_created: 1,
        removedRelationships: [removed],
      });
      expect(result.structuredContent).not.toHaveProperty("stagedFacts");
      expect(result.structuredContent).not.toHaveProperty("sourceWrites");
    });

    test("with a filesystem reads them again once the write's own files are published, and publishes the removal", async () => {
      answerWith("[created]");
      scope = null;
      const again = edge("FACT-a", "FACT-again");
      const preflight0 = preflight;
      preflight = (selectors, call) =>
        call === 1
          ? {
              ...preflight0(selectors, call),
              liveByKey: new Map([[key(removed), true]]),
            }
          : {
              ...preflight0([again], call),
              liveByKey: new Map([[key(again), true]]),
            };
      published = {
        sourceWrites: [
          {
            path: ".kb/relationships/a.yaml",
            mode: "write",
            beforeHash: "b1",
            afterHash: "a1",
            created: false,
          },
          {
            path: "docs/old.md",
            mode: "write",
            beforeHash: "b2",
            afterHash: null,
            created: false,
          },
        ],
      };
      const ctx = context({ fs: nodeFilesystem });
      const result = await executeUpsert(
        fact({ removeRelationships: [removed] }),
        ctx,
      );
      expect(preflightCalls).toHaveLength(2);
      expect(publishCalls).toStrictEqual([
        [
          expect.objectContaining({
            preflight: [again],
            liveByKey: new Map([[key(again), true]]),
          }),
          ctx,
        ],
      ] as never);
      expect((batchGoalCalls[0] as unknown[])[1]).toStrictEqual([again]);
      // Only a file the removal leaves in place is bound to a receipt.
      expect(
        receipts.filter((call) => call[1] === ".kb/relationships/a.yaml"),
      ).toStrictEqual([[root, ".kb/relationships/a.yaml", "a1"]]);
      expect(receipts.some((call) => call[1] === "docs/old.md")).toBe(false);
      expect(result.structuredContent?.sourceWrites?.slice(1)).toStrictEqual([
        {
          path: ".kb/relationships/a.yaml",
          mode: "write",
          beforeHash: "b1",
          afterHash: "a1",
          created: false,
        },
        {
          path: "docs/old.md",
          mode: "write",
          beforeHash: "b2",
          afterHash: null,
          created: false,
        },
      ] as never);
      expect(result.structuredContent?.removedRelationships).toStrictEqual([
        removed,
      ] as never);
    });

    test("restores the removal's files when the store refuses the batch", async () => {
      commitAnswer = () =>
        goals.at(-1)?.includes("what_if_analysis_json") === true
          ? { success: true, bindings: { JsonString: what } }
          : ({ success: false, bindings: {}, error: "no" } as never);
      await failure(
        executeUpsert(
          fact({ removeRelationships: [removed] }),
          context({ fs: nodeFilesystem }),
        ),
      );
      expect(publishRollbacks).toBe(1);
      publishRollbackFailure = new Error("locked");
      const error = await failure(
        executeUpsert(
          fact({ removeRelationships: [removed] }),
          context({ fs: nodeFilesystem }),
        ),
      );
      expect(
        (error as MutationRollbackFailureError).rollbackFailures,
      ).toStrictEqual([
        { step: "relationship-removal", error: publishRollbackFailure },
      ]);
    });

    test("is not part of a symbol write, which is refused whole", async () => {
      const error = await failure(
        executeUpsert(
          {
            type: "symbol",
            id: "SYM-a",
            properties: {},
            removeRelationships: [],
          } as never,
          context(),
        ),
      );
      expect((error as KbRejection).code).toBe("VALIDATION_FAILED");
      expect(preflightCalls).toHaveLength(0);
    });
  });
});

describe("the notes and advice a write reports", () => {
  const written = { id: "REQ-a", type: "req", title: "A", source: "mcp://x" };
  const prior = { id: "REQ-a", type: "req", title: "Before" };
  let stopgapCalls: unknown[][];
  let droppedCalls: unknown[][];
  let closingCalls: unknown[][];
  let reasonCalls: unknown[];
  let footingInputs: unknown[][];
  let siblingCalls: unknown[];
  let quantityCalls: unknown[];
  let bodyCalls: unknown[][];
  let footing: Row | undefined;
  let stopgap: string | undefined;
  let closing: string | undefined;
  const footingAction = {
    operation: "kb_upsert",
    reason: "footing reason",
    required: true,
  };
  const siblingAction = {
    operation: "kb_query",
    input: { id: "REQ-s", includeBody: true },
    reason: "sibling decides",
    required: true,
  };
  const siblingRow = { requirementId: "REQ-s" };
  let siblings: Row;
  const requirement = () =>
    ({ type: "req", id: "REQ-a", properties: { title: "A" } }) as never;
  const answer = (kind: "created" | "updated") => {
    commitAnswer = () => ({ success: true, bindings: { ChangeKind: kind } });
  };

  beforeEach(() => {
    stopgapCalls = [];
    droppedCalls = [];
    closingCalls = [];
    reasonCalls = [];
    footingInputs = [];
    siblingCalls = [];
    quantityCalls = [];
    bodyCalls = [];
    footing = footingAction;
    stopgap = "stopgap note";
    closing = "closing note";
    siblings = { siblings: [], warnings: [], nextActions: [] };
    validation = {
      ...validation,
      validated: {
        entity: written,
        relationships: [
          { type: "supersedes", from: "REQ-a", to: "REQ-old" },
          { type: "supersedes", from: "REQ-a", to: 7 },
          { type: "relates_to", from: "REQ-a", to: "REQ-other" },
        ],
      },
    };
    spies.push(
      spyOn(assumptions, "stopgapNote").mockImplementation((...args) => {
        stopgapCalls.push(args);
        return stopgap;
      }),
      spyOn(assumptions, "droppedStopgapNote").mockImplementation((...args) => {
        droppedCalls.push(args);
        return undefined;
      }),
      spyOn(closingWords, "closingWordNote").mockImplementation((...args) => {
        closingCalls.push(args);
        return closing;
      }),
      spyOn(assumptions, "exceptionFootingInput").mockImplementation(
        (...args) => {
          footingInputs.push(args);
          return { id: "REQ-a", statement: "s", after: {}, changed: true };
        },
      ),
      spyOn(assumptions, "exceptionFootingAction").mockImplementation(
        () => footing as never,
      ),
      spyOn(reasonNote, "reasonNotes").mockImplementation(async (input) => {
        reasonCalls.push(input);
        return ["reason note"];
      }),
      spyOn(siblingModule, "siblingRequirements").mockImplementation(
        (input) => {
          siblingCalls.push(input);
          return siblings as never;
        },
      ),
      spyOn(quantityModule, "quantityWarnings").mockImplementation((input) => {
        quantityCalls.push(input);
        return ["quantity"];
      }),
      spyOn(contextWarning, "upsertDocumentBody").mockImplementation(
        (...args) => {
          bodyCalls.push(args);
          return "BODY";
        },
      ),
    );
  });

  test("a created requirement rests on what it says, and reads its siblings with no value before", async () => {
    answer("created");
    scope = { existing: prior };
    siblings = {
      siblings: [siblingRow],
      warnings: ["sibling warning"],
      nextActions: [siblingAction],
    };
    validation = { ...validation, derivedFields: [{ field: "title" }] };
    const input = requirement();
    const result = await executeUpsert(input, context({ fs: nodeFilesystem }));
    expect(stopgapCalls).toStrictEqual([["REQ-a", undefined, written]]);
    expect(droppedCalls).toStrictEqual([["REQ-a", undefined, written]]);
    expect(closingCalls).toStrictEqual([["REQ-a", undefined, written]]);
    expect(reasonCalls).toStrictEqual([
      {
        type: "req",
        id: "REQ-a",
        before: undefined,
        after: written,
        supersededIds: ["REQ-old"],
        prolog,
        workspaceRoot: root,
      },
    ]);
    expect(footingInputs).toStrictEqual([
      [input, true, prior, written, "BODY"],
    ]);
    expect(bodyCalls.map((call) => call[3])).toStrictEqual([
      { writtenPath: undefined },
      { writtenPath: undefined },
    ]);
    expect(bodyCalls[1]).toStrictEqual([
      input,
      written,
      root,
      {
        writtenPath: undefined,
      },
    ]);
    expect(siblingCalls).toStrictEqual([
      {
        type: "req",
        id: "REQ-a",
        entity: written,
        before: null,
        workspaceRoot: root,
      },
    ]);
    // A requirement's quantities are read once, before the write.
    expect(quantityCalls).toStrictEqual([
      {
        type: "req",
        id: "REQ-a",
        entity: written,
        relationships: validation.validated
          ? (validation.validated as Row).relationships
          : [],
        workspaceRoot: root,
      },
    ]);
    const warnings = result.structuredContent?.warnings ?? [];
    expect(warnings[0]).toBe("sibling warning");
    expect(warnings.slice(-5)).toStrictEqual([
      "quantity",
      "reason note",
      "stopgap note",
      "closing note",
      "footing reason",
    ]);
    expect(result.structuredContent?.siblings).toStrictEqual([
      siblingRow,
    ] as never);
    expect(result.structuredContent?.nextActions).toStrictEqual([
      siblingAction,
      { operation: "kb_upsert", reason: "stopgap note", required: false },
      { operation: "kb_upsert", reason: "closing note", required: false },
      footingAction,
    ] as never);
    expect(result.structuredContent?.derivedFields).toStrictEqual([
      { field: "title" },
    ] as never);
    expect(result.content[1]).toStrictEqual({
      type: "text",
      text: `Requirements on the same quantity: 1 required step(s), also in nextActions:\n1. kb_query: sibling decides Input: ${JSON.stringify(siblingAction.input)}`,
    });
  });

  test("an updated requirement is compared with the document it replaced", async () => {
    answer("updated");
    scope = { existing: prior };
    footing = undefined;
    const input = requirement();
    const result = await executeUpsert(input, context({ fs: nodeFilesystem }));
    expect(stopgapCalls).toStrictEqual([["REQ-a", prior, written]]);
    expect(droppedCalls).toStrictEqual([["REQ-a", prior, written]]);
    expect(closingCalls).toStrictEqual([["REQ-a", prior, written]]);
    expect(reasonCalls).toMatchObject([{ before: prior, after: written }]);
    expect(footingInputs).toStrictEqual([
      [input, false, prior, written, "BODY"],
    ]);
    expect(siblingCalls).toMatchObject([{ before: prior }]);
    const warnings = result.structuredContent?.warnings ?? [];
    expect(warnings.slice(-4)).toStrictEqual([
      "quantity",
      "reason note",
      "stopgap note",
      "closing note",
    ]);
    expect(result.structuredContent?.nextActions).toStrictEqual([
      { operation: "kb_upsert", reason: "stopgap note", required: false },
      { operation: "kb_upsert", reason: "closing note", required: false },
    ] as never);
    expect(result.structuredContent).not.toHaveProperty("siblings");
    expect(result.structuredContent).not.toHaveProperty("derivedFields");
  });

  test("an update that read no document is compared with what it wrote, and reads no reasons", async () => {
    answer("updated");
    scope = null;
    footing = undefined;
    await executeUpsert(requirement(), context());
    expect(stopgapCalls).toStrictEqual([["REQ-a", written, written]]);
    expect(droppedCalls).toStrictEqual([["REQ-a", written, written]]);
    expect(closingCalls).toStrictEqual([["REQ-a", written, written]]);
    expect(siblingCalls).toMatchObject([{ before: written }]);
    expect(reasonCalls).toStrictEqual([]);
  });

  test("a created requirement with no document read still reads the reasons it replaces", async () => {
    answer("created");
    scope = null;
    await executeUpsert(requirement(), context());
    expect(reasonCalls).toMatchObject([{ before: undefined, after: written }]);
    expect(footingInputs[0]?.[2]).toBeUndefined();
  });

  test("another entity is advised on its quantities after the write, and has no requirement notes", async () => {
    answer("updated");
    scope = { existing: prior };
    validation = {
      ...validation,
      validated: {
        entity: { id: "FACT-a", type: "fact", title: "A" },
        relationships: [{ type: "relates_to", from: "FACT-a", to: "FACT-b" }],
      },
    };
    const result = await executeUpsert(fact(), context({ fs: nodeFilesystem }));
    expect(quantityCalls).toStrictEqual([
      {
        type: "fact",
        id: "FACT-a",
        entity: { id: "FACT-a", type: "fact", title: "A" },
        before: prior,
        relationships: [{ type: "relates_to", from: "FACT-a", to: "FACT-b" }],
        workspaceRoot: root,
      },
    ]);
    expect(stopgapCalls).toStrictEqual([]);
    expect(droppedCalls).toStrictEqual([]);
    expect(closingCalls).toStrictEqual([]);
    expect(footingInputs).toStrictEqual([]);
    expect(result.structuredContent?.warnings).toContain("quantity");
    expect(result.structuredContent).not.toHaveProperty("nextActions");
    expect(result.structuredContent).not.toHaveProperty("contradictionCheck");
    // Without a document read it is compared with what it wrote.
    scope = null;
    quantityCalls = [];
    await executeUpsert(fact(), context());
    expect((quantityCalls[0] as Row).before).toStrictEqual({
      id: "FACT-a",
      type: "fact",
      title: "A",
    });
  });

  test("keeps the notes that need no action out of the advice when a requirement has none", async () => {
    answer("updated");
    scope = null;
    footing = undefined;
    siblings = {
      siblings: [],
      warnings: [],
      nextActions: [siblingAction],
    };
    stopgap = undefined;
    closing = undefined;
    const result = await executeUpsert(requirement(), context());
    expect(result.structuredContent?.nextActions).toStrictEqual([
      siblingAction,
    ] as never);
    expect(result.structuredContent?.warnings).not.toContain("footing reason");
    expect(result.structuredContent?.warnings.slice(-2)).toStrictEqual([
      "context",
      "quantity",
    ]);
  });

  test("warns when acquiring the workspace lock reclaimed a dead holder", async () => {
    const spy = spyOn(
      lockModule,
      "acquireWorkspaceMutationLock",
    ).mockImplementationOnce(
      async () =>
        ({
          ...LOCK,
          reclaimed: [
            {
              pid: 99999,
              acquiredAt: 0,
              reclaimedAt: 1,
              reclaimedByPid: process.pid,
            },
            {
              pid: 88888,
              acquiredAt: 0,
              reclaimedAt: 1,
              reclaimedByPid: process.pid,
            },
          ],
        }) as never,
    );
    try {
      const result = await executeUpsert(
        fact(),
        context({ fs: nodeFilesystem }),
      );
      expect(result.structuredContent?.warnings).toContain(
        "Reclaimed stale source-authoring lock from dead pid(s): 99999, 88888.",
      );
    } finally {
      spy.mockRestore();
    }
  });
});
