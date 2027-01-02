import { afterEach, describe, expect, spyOn, test } from "bun:test";
import * as repositoryFiles from "@getkibi/agent-core/git-repository-files";
import * as kibiLevel from "@getkibi/agent-core/kibi-level";
import {
  GIT_MISSING_NOT_CHECKED,
  notCheckedLine,
} from "@getkibi/agent-core/version-control";
import {
  GitRequired,
  InputError,
  OperationError,
} from "../../../src/cli-errors.js";
import * as aggregated from "../../../src/commands/aggregated-checks.js";
import * as impact from "../../../src/public/impact-diagnostics.js";
import {
  analysisCacheDir,
  executeCheck,
  invalidLevelDiagnostic,
  uncompiledBranchStoreViolation,
  withMergeBlocks,
  withNotChecked,
  withSymbolDebtSummary,
} from "../../../src/public/operations/check-executor.js";
import * as format from "../../../src/public/operations/check-format-shared.js";
import * as helpers from "../../../src/public/operations/check-helpers.js";
import * as policy from "../../../src/public/operations/check-policy-rules.js";
import { failAfterConnectionLoss } from "../../../src/public/operations/concurrent-collectors.js";
import * as firmness from "../../../src/public/operations/decision-firmness.js";
import * as discovery from "../../../src/public/operations/discovery-executors.js";
import * as domainCoverage from "../../../src/public/operations/domain-coverage.js";
import * as entityContext from "../../../src/public/operations/entity-context.js";
import * as evidenceFloor from "../../../src/public/operations/evidence-floor.js";
import * as plans from "../../../src/public/operations/migration-plan.js";
import * as originReview from "../../../src/public/operations/origin-review.js";
import * as predicates from "../../../src/public/operations/predicate-schema-conformance.js";
import * as claims from "../../../src/public/operations/proof-contract-claims.js";
import type {
  OperationContext,
  PrologPort,
} from "../../../src/public/operations/runtime-types.js";
import * as analysisCache from "../../../src/public/operations/source-analysis-cache.js";
import * as dangling from "../../../src/public/operations/source-path-dangling.js";
import * as quarantine from "../../../src/public/operations/source-quarantine.js";
import * as parity from "../../../src/public/operations/source-relationship-parity.js";
import * as reporting from "../../../src/public/operations/specs/reporting.js";
import * as coordinates from "../../../src/public/operations/symbol-coordinates-check.js";
import * as debt from "../../../src/public/operations/symbol-debt.js";
import * as granularity from "../../../src/public/operations/symbol-granularity-check.js";
import * as snapshots from "../../../src/public/operations/workspace-snapshot.js";
import * as resolver from "../../../src/utils/branch-resolver.js";
import * as branchStore from "../../../src/utils/branch-store.js";
import * as kbManifest from "../../../src/utils/kb-manifest.js";

// biome-ignore lint/suspicious/noExplicitAny: spies on many differently typed exports
type AnySpy = any;
const spies: { mockRestore: () => void }[] = [];
afterEach(() => {
  for (const spy of spies.splice(0)) spy.mockRestore();
});

// biome-ignore lint/suspicious/noExplicitAny: see AnySpy
function spy(module: any, name: string): AnySpy {
  const created = spyOn(module, name);
  spies.push(created);
  return created;
}

const ROOT = "/ws/context";
const ATTACHED = {
  gitBranch: "feature",
  kbBranch: "kb-feature",
  storePath: "/ws/store",
};

type Prolog = PrologPort & { queries: string[] };

function prologPort(
  answer: (goal: string) => Promise<{
    success: boolean;
    bindings: Record<string, unknown>;
  }> = async () => ({ success: true, bindings: {} }),
  extra: Partial<PrologPort> = {},
): Prolog {
  const queries: string[] = [];
  return {
    queries,
    query: async (goal: string) => {
      queries.push(goal);
      return (await answer(goal)) as never;
    },
    nextSolution: async () => null,
    save: async () => ({ success: true, bindings: {} }),
    ...extra,
  } as Prolog;
}

function context(overrides: Partial<OperationContext> = {}): OperationContext {
  return {
    workspaceRoot: ROOT,
    signal: new AbortController().signal,
    clock: () => new Date(Date.UTC(2026, 0, 2)),
    prolog: prologPort(),
    ...overrides,
  };
}

const finding = (rule: string, extra: Record<string, unknown> = {}) => ({
  rule,
  entityId: `E-${rule}`,
  description: `${rule} found`,
  ...extra,
});

const realBuildStructuredContent = format.buildStructuredContent;

type HarnessOptions = {
  rules?: readonly string[];
  impact?: unknown;
  snapshot?: boolean;
  status?: unknown;
  statusError?: unknown;
  partitionQuality?: readonly Record<string, unknown>[];
  aggregated?: readonly Record<string, unknown>[];
  manifest?: unknown;
};

/** Replace every collaborator with a recording fake. */
function harness(options: HarnessOptions = {}) {
  const rules = new Set(options.rules ?? []);
  const calls = {
    snapshot: spy(snapshots, "readWorkspaceSnapshot").mockResolvedValue(
      options.snapshot === false
        ? { available: false, reason: "dirty" }
        : { available: true, snapshot: { hash: "snap-hash" } },
    ),
    resolveRules: spy(helpers, "resolveCheckRules").mockReturnValue(rules),
    impact: spy(helpers, "analyzeKbCheckImpact").mockResolvedValue(
      options.impact,
    ),
    impactQuality: spy(helpers, "qualityDiagnosticsFromImpact").mockReturnValue(
      [{ id: "Q-impact" }],
    ),
    staged: spy(helpers, "stagedEntityIdStyleDiagnostics").mockReturnValue([
      { id: "Q-staged" },
    ]),
    queryPlan: spy(helpers, "collectQueryPlanSafetyViolations").mockReturnValue(
      [finding("query-plan-safety")],
    ),
    partition: spy(helpers, "partitionCheckFindings").mockImplementation(
      (findings: unknown[]) => ({
        violations: [...findings],
        qualityDiagnostics: [...(options.partitionQuality ?? [])],
      }),
    ),
    scope: spy(helpers, "scopeQualityDiagnosticsToImpact").mockReturnValue([
      { id: "Q-scoped" },
    ]),
    full: spy(impact, "collectFullKbQualityDiagnostics").mockResolvedValue([
      { id: "Q-full" },
    ]),
    status: spy(discovery, "executeStatus").mockImplementation(async () => {
      if (options.statusError !== undefined) throw options.statusError;
      return (
        options.status ?? { structuredContent: { migrationPlan: "STATUS" } }
      );
    }),
    actions: spy(plans, "buildActionsFromCheck").mockImplementation(
      (input: unknown) => ({ actionsFrom: input }),
    ),
    plan: spy(plans, "buildMigrationPlan").mockImplementation(
      (input: unknown) => ({ planFrom: input }),
    ),
    merge: spy(plans, "mergeMigrationPlans").mockImplementation(
      (input: unknown) => ({ merged: input }),
    ),
    summary: spy(format, "buildSummary").mockImplementation(
      (input: unknown) => ({ summaryOf: input }),
    ),
    structured: spy(format, "buildStructuredContent").mockImplementation(
      (input: unknown) => input,
    ),
    manifest: spy(kbManifest, "readKbManifest").mockReturnValue(
      (options.manifest ?? null) as never,
    ),
    aggregated: spy(aggregated, "runAggregatedChecks").mockResolvedValue(
      options.aggregated ?? [finding("aggregated")],
    ),
    parity: spy(
      parity,
      "collectSourceRelationshipParityViolations",
    ).mockResolvedValue([finding("source-relationship-parity")]),
    predicates: spy(
      predicates,
      "collectPredicateSchemaConformanceViolations",
    ).mockResolvedValue([finding("predicate-schema-conformance")]),
    dangling: spy(
      dangling,
      "collectSourcePathDanglingViolations",
    ).mockReturnValue([finding("source-path-dangling")]),
    granularity: spy(
      granularity,
      "collectSymbolGranularityViolations",
    ).mockResolvedValue([finding("granularity")]),
    coordinates: spy(
      coordinates,
      "collectSymbolCoordinatesMissingViolations",
    ).mockResolvedValue([finding("coordinates")]),
    origin: spy(
      originReview,
      "collectOriginReviewViolations",
    ).mockResolvedValue([finding("origin")]),
    entityContext: spy(
      entityContext,
      "collectEntityContextViolations",
    ).mockReturnValue([finding("entity-context")]),
    firmness: spy(
      firmness,
      "collectDecisionFirmnessViolations",
    ).mockReturnValue([finding("firmness")]),
    policy: spy(policy, "collectCheckPolicyViolations").mockResolvedValue([
      finding("policy"),
    ]),
    floor: spy(
      evidenceFloor,
      "collectEvidenceFloorViolations",
    ).mockResolvedValue([finding("floor")]),
    claims: spy(
      claims,
      "collectProofContractClaimViolations",
    ).mockResolvedValue([finding("claims")]),
    bindings: spy(reporting, "perContractTestBindings").mockResolvedValue(
      "BINDINGS",
    ),
    resolve: spy(resolver, "resolveBranchAttachment").mockImplementation(() => {
      throw new Error("no branch");
    }),
    inspect: spy(branchStore, "inspectBranchStore").mockReturnValue({
      state: "missing",
      path: "/ws/store",
    }),
    reason: spy(branchStore, "uncompiledBranchStoreReason").mockReturnValue(
      null,
    ),
  };
  return calls;
}

/** Stands for the port the check hands its collectors: `port` behind a guard. */
function samePort(port: PrologPort) {
  return { portOf: port };
}

/** Stands for the operation context handed to a collector. */
function sameContext(ctx: OperationContext) {
  return { contextOf: ctx };
}

/** One argument of a collector call, the guarded port included. */
function expectArgument(actual: unknown, expected: unknown): void {
  const marker = expected as {
    portOf?: PrologPort;
    contextOf?: OperationContext;
  };
  if (marker?.portOf !== undefined) {
    // The guard forwards what is not an engine request to the port itself.
    expect((actual as PrologPort).nextSolution).toBe(
      marker.portOf.nextSolution,
    );
  } else if (marker?.contextOf !== undefined) {
    const ctx = marker.contextOf;
    const got = actual as OperationContext;
    expect(got.workspaceRoot).toBe(ctx.workspaceRoot);
    expect(got.clock).toBe(ctx.clock);
    expect(got.prolog?.nextSolution).toBe(ctx.prolog?.nextSolution);
  } else expect(actual).toEqual(expected);
}

/** `toHaveBeenCalledWith`, for calls whose arguments include a guarded port. */
function expectCalledWith(spy: AnySpy, ...expected: unknown[]): void {
  const actual = spy.mock.calls[0] as unknown[];
  expect(actual).toHaveLength(expected.length);
  expected.forEach((value, index) => expectArgument(actual[index], value));
}

// biome-ignore lint/suspicious/noExplicitAny: structured content is the fake's input
type Loose = any;

async function run(
  args: Record<string, unknown>,
  ctx: OperationContext = context(),
  options: Record<string, unknown> = {},
): Promise<Loose> {
  return executeCheck(args as never, ctx, options as never);
}

const ALL_RULES = [
  "query-plan-safety",
  "source-relationship-parity",
  "predicate-schema-conformance",
  "source-path-dangling",
];

describe("uncompiledBranchStoreViolation", () => {
  test("is null without a resolvable branch or a reason", () => {
    const calls = harness();
    expect(uncompiledBranchStoreViolation(context(), "/ws")).toBeNull();
    expect(calls.resolve).toHaveBeenCalledWith("/ws");
    calls.resolve.mockReturnValue({ error: "detached" });
    expect(uncompiledBranchStoreViolation(context(), "/ws")).toBeNull();
    expect(calls.inspect).not.toHaveBeenCalled();
    calls.resolve.mockReturnValue(ATTACHED);
    expect(uncompiledBranchStoreViolation(context(), "/ws")).toBeNull();
    expect(calls.inspect).toHaveBeenCalledWith("/ws", "kb-feature");
    expect(calls.reason).toHaveBeenCalledWith(
      "/ws",
      { state: "missing", path: "/ws/store" },
      "kb-feature",
    );
  });

  test("describes a store that was never compiled", () => {
    const calls = harness();
    calls.reason.mockReturnValue({
      detail: 42,
      authoredSources: 3,
      remediation: "sync",
    });
    const attached = context({ branchAttachment: ATTACHED as never });
    expect(uncompiledBranchStoreViolation(attached, "/ws")).toStrictEqual({
      rule: "branch-store-not-compiled",
      entityId: "kb-feature",
      description: "42",
      suggestion:
        "Run kibi sync to compile this branch's store from the authored .kb/ sources (or apply the branch-store-compile action of the returned migrationPlan with kb_apply_plan), then rerun kb_check. Run kibi init once to install the git hooks that compile a new branch on checkout.",
      source: "/ws/store",
      evidence: {
        store: { state: "missing", path: "/ws/store" },
        authoredSources: 3,
        remediation: "sync",
      },
    });
    expect(calls.resolve).not.toHaveBeenCalled();
    calls.reason.mockReturnValue({
      detail: "never compiled",
      authoredSources: 1,
      generation: 0,
      remediation: "sync",
    });
    expect(
      uncompiledBranchStoreViolation(attached, "/ws")?.evidence,
    ).toStrictEqual({
      store: { state: "missing", path: "/ws/store" },
      authoredSources: 1,
      generation: 0,
      remediation: "sync",
    });
  });
});

describe("analysisCacheDir", () => {
  test("keeps analyses only in a known, writable branch store", () => {
    const calls = harness();
    expect(analysisCacheDir(context(), "/ws", {})).toBeUndefined();
    expect(
      analysisCacheDir(context(), "/ws", { branchStoreAttached: false }),
    ).toBeUndefined();
    expect(calls.resolve).not.toHaveBeenCalled();
    expect(
      analysisCacheDir(context(), "/ws", { branchStoreAttached: true }),
    ).toBeUndefined();
    expect(calls.resolve).toHaveBeenCalledWith("/ws");
    calls.resolve.mockReturnValue({ error: "detached" });
    expect(
      analysisCacheDir(context(), "/ws", { branchStoreAttached: true }),
    ).toBeUndefined();
    calls.resolve.mockReturnValue(ATTACHED);
    expect(
      analysisCacheDir(context(), "/ws", { branchStoreAttached: true }),
    ).toBe("/ws/store");
    const attached = context({ branchAttachment: ATTACHED as never });
    expect(analysisCacheDir(attached, "/ws", {})).toBe("/ws/store");
    const readOnly = context({
      branchAttachment: { ...ATTACHED, readOnly: {} } as never,
    });
    expect(analysisCacheDir(readOnly, "/ws", {})).toBeUndefined();
  });
});

describe("a check where no Git executable can be found", () => {
  const withoutGit = () =>
    spy(repositoryFiles, "gitMissingIn").mockReturnValue(true);

  test("adds what it could not check to the result", () => {
    withoutGit();
    const payload = { structuredContent: { violations: [] } } as never;
    const bare = withNotChecked(payload, ROOT) as Loose;
    expect(bare.content).toStrictEqual([
      { type: "text", text: notCheckedLine() },
    ]);
    expect(bare.structuredContent).toStrictEqual({
      violations: [],
      notChecked: GIT_MISSING_NOT_CHECKED,
    });
    const first = { type: "text", text: "verdict" };
    const kept = withNotChecked(
      { content: [first], structuredContent: {} } as never,
      ROOT,
    ) as Loose;
    expect(kept.content).toStrictEqual([
      first,
      { type: "text", text: notCheckedLine() },
    ]);
  });

  test("refuses only the changed check, which is the commit gate", async () => {
    withoutGit();
    await expect(run({ changed: true })).rejects.toMatchObject({
      code: "GIT_NOT_AVAILABLE",
      message: expect.stringContaining("kb_check changed:true"),
    });
    harness();
    const full = await run({});
    expect(full.structuredContent.notChecked).toBe(GIT_MISSING_NOT_CHECKED);
  });

  test("keeps the code of a refusal for the missing Git, and wraps others", async () => {
    const calls = harness();
    const refused = new OperationError("GIT_NOT_AVAILABLE", "no git", false);
    calls.resolveRules.mockImplementation(() => {
      throw refused;
    });
    await expect(run({})).rejects.toBe(refused);
    calls.resolveRules.mockImplementation(() => {
      throw new OperationError("OTHER", "something else", false);
    });
    await expect(run({})).rejects.toThrow(
      /^Check execution failed: something else$/,
    );
  });
});

describe("executeCheck", () => {
  test("wraps every failure", async () => {
    harness();
    await expect(run({}, context({ prolog: undefined }))).rejects.toThrow(
      "Check execution failed: Check operation requires a Prolog runtime",
    );
    spy(snapshots, "readWorkspaceSnapshot").mockRejectedValue("plain text");
    await expect(run({})).rejects.toThrow(
      /^Check execution failed: plain text$/,
    );
  });

  test("reports only the uncompiled branch store", async () => {
    const calls = harness({ impact: { impactDiagnostics: [] } });
    calls.reason.mockReturnValue({
      detail: "never compiled",
      authoredSources: 2,
      remediation: "sync",
    });
    const ctx = context({ branchAttachment: ATTACHED as never });
    const result = await run({ workspaceRoot: "/ws/args" }, ctx);
    const violation = uncompiledBranchStoreViolation(ctx, "/ws/args");
    const evaluated = { ruleCount: 1, rules: ["branch-store-not-compiled"] };
    const migrationPlan = {
      merged: [
        "STATUS",
        {
          planFrom: {
            expected: { branch: "feature", kbBranch: "kb-feature" },
            evaluatedDomains: ["quality"],
            actions: {
              actionsFrom: { violations: [violation], qualityDiagnostics: [] },
            },
          },
        },
      ],
    };
    expect(result.content).toStrictEqual([
      {
        type: "text",
        text: {
          summaryOf: {
            violations: [violation],
            evaluated,
            impactResult: { impactDiagnostics: [] },
            qualityDiagnostics: [],
          },
        },
      },
    ]);
    expect(result.structuredContent).toStrictEqual({
      violations: [violation],
      evaluated,
      diagnostics: [
        {
          category: "SYNC_ERROR",
          severity: "error",
          message: "never compiled",
          file: "/ws/store",
          suggestion: violation?.suggestion,
        },
      ],
      qualityDiagnostics: [],
      impactResult: { impactDiagnostics: [] },
      migrationPlan,
    });
    expect(calls.status).toHaveBeenCalledWith({}, ctx);
    expect(calls.aggregated).not.toHaveBeenCalled();

    calls.inspect.mockReturnValue({ state: "missing" });
    calls.resolve.mockReturnValue(ATTACHED);
    const bare = await run({}, context(), { branchStoreAttached: true });
    expect(Object.hasOwn(bare.structuredContent.diagnostics[0], "file")).toBe(
      false,
    );
    expect(
      bare.structuredContent.migrationPlan.merged[1].planFrom.expected,
    ).toStrictEqual({ branch: null, kbBranch: null });
  });

  test("skips the store check without a known store", async () => {
    const calls = harness();
    calls.reason.mockReturnValue({ detail: "x", authoredSources: 1 });
    calls.resolve.mockReturnValue(ATTACHED);
    const result = await run({ rules: [] });
    expect(result.structuredContent.violations).toStrictEqual([]);
    expect(calls.inspect).not.toHaveBeenCalled();
  });

  test("a level setting that names no level is a warning, and the check runs at test", async () => {
    harness({ snapshot: false, rules: ["evidence-floor"] });
    const level = spyOn(kibiLevel, "readKibiLevel").mockReturnValue({
      level: "test",
      source: "package.json",
      invalid: "prove",
    });
    try {
      const result = await run({}, context());
      expect(level).toHaveBeenCalledWith(ROOT);
      expect(result.structuredContent.diagnostics.at(-1)).toStrictEqual({
        category: "CONFIG_WARNING",
        severity: "warning",
        message:
          'level in .kb/setup.json is "prove", which is not a Kibi level (remember or test), so Kibi runs at test.',
        file: "package.json",
        suggestion:
          'Ask the person which level the project uses and set level in .kb/setup.json to "remember" or "test".',
      });
    } finally {
      level.mockRestore();
    }
  });

  test("asks the quality scan to leave out coverage-depth findings only at the remember level", async () => {
    const calls = harness({ rules: ["aggregated"] });
    const asLevel = async (
      level: "remember" | "test",
    ): Promise<Record<string, unknown>> => {
      const read = spyOn(kibiLevel, "readKibiLevel").mockReturnValue({
        level,
        source: "package.json",
      });
      try {
        calls.full.mockClear();
        await run({}, context());
        return calls.full.mock.calls[0][0];
      } finally {
        read.mockRestore();
      }
    };
    expect((await asLevel("remember")).omitCoverageDepth).toBe(true);
    expect((await asLevel("test")).omitCoverageDepth).toBe(false);
  });

  test("the proof snapshot and the status plan share one read of the working tree", async () => {
    const calls = harness({ rules: ["aggregated"] });
    let reads = 0;
    const host = context({
      git: {
        workspaceSnapshot: async () => {
          reads += 1;
          return { hash: "tree" };
        },
      } as never,
    });
    await run({}, host);
    const snapshotContext = calls.snapshot.mock.calls[0][0] as OperationContext;
    const statusContext = calls.status.mock.calls[0][1] as OperationContext;
    expect(statusContext.git).toBe(snapshotContext.git);
    await snapshotContext.git?.workspaceSnapshot?.(ROOT);
    await statusContext.git?.workspaceSnapshot?.(ROOT);
    expect(reads).toBe(1);
  });

  test("skips workspace snapshot when explicit rules exclude evidence-floor", async () => {
    const skippedExplicit = harness({ rules: ["query-plan-safety"] });
    await run({ rules: ["query-plan-safety"] }, context());
    expect(skippedExplicit.snapshot).not.toHaveBeenCalled();
    expect(skippedExplicit.floor.mock.calls[0][2]).toStrictEqual({
      freshEvidence: false,
      checkedAt: "2026-01-02T00:00:00.000Z",
    });
    expect(skippedExplicit.origin.mock.calls[0][3]).toBeDefined();
    expect(skippedExplicit.entityContext.mock.calls[0][2]).toBeDefined();
    expect(skippedExplicit.firmness.mock.calls[0][2]).toBeDefined();
  });

  test("skips workspace snapshot on impact-scoped check without evidence-floor", async () => {
    const skippedWithImpact = harness({
      rules: ["query-plan-safety"],
      impact: { impactDiagnostics: [] },
    });
    await run({}, context());
    expect(skippedWithImpact.snapshot).not.toHaveBeenCalled();
  });

  test("reads workspace snapshot and forwards snapshotEvidence when evidence-floor is active", async () => {
    const withEvidenceFloor = harness({ rules: ["evidence-floor"] });
    await run({ rules: ["evidence-floor"] }, context());
    expect(withEvidenceFloor.snapshot).toHaveBeenCalledTimes(1);
    expect(withEvidenceFloor.floor.mock.calls[0][2]).toStrictEqual({
      freshEvidence: false,
      checkedAt: "2026-01-02T00:00:00.000Z",
      snapshotEvidence: { available: true, snapshot: { hash: "snap-hash" } },
    });
  });

  test("runs no rule for an empty rule set", async () => {
    const calls = harness({ snapshot: false });
    const ctx = context();
    const explicit = await run({ rules: [] }, ctx);
    expect(explicit.structuredContent).toStrictEqual({
      violations: [],
      evaluated: { ruleCount: 0, rules: [] },
      diagnostics: [],
      qualityDiagnostics: [],
      impactResult: undefined,
      migrationPlan: {
        merged: [
          "STATUS",
          {
            planFrom: {
              expected: { branch: null, kbBranch: null },
              evaluatedDomains: ["quality"],
              actions: {
                actionsFrom: { violations: [], qualityDiagnostics: [] },
              },
            },
          },
        ],
      },
    });
    expect(explicit.content).toStrictEqual([
      {
        type: "text",
        text: {
          summaryOf: {
            violations: [],
            evaluated: { ruleCount: 0, rules: [] },
            impactResult: undefined,
            qualityDiagnostics: [],
          },
        },
      },
    ]);
    expect(calls.full).not.toHaveBeenCalled();
    expect(calls.aggregated).not.toHaveBeenCalled();
    expect(calls.resolveRules).toHaveBeenCalledWith({ rules: [] }, "test");
    expect(calls.impact).toHaveBeenCalledWith(ROOT, { rules: [] });
    expect(calls.staged).toHaveBeenCalledWith(ROOT, { rules: [] });
    expect(calls.impactQuality).toHaveBeenCalledWith(undefined);

    const full = await run({ maxDiagnostics: 7 }, ctx);
    expect(full.structuredContent.qualityDiagnostics).toStrictEqual([
      { id: "Q-full" },
    ]);
    const [input] = calls.full.mock.calls[0];
    expect(Object.keys(input).sort()).toEqual([
      "checkedAt",
      "maxDiagnostics",
      "now",
      "prolog",
      "proofTestBindings",
      "workspaceRoot",
    ]);
    expectArgument(input.prolog, samePort(ctx.prolog as PrologPort));
    expect(input).toMatchObject({
      workspaceRoot: ROOT,
      checkedAt: "2026-01-02T00:00:00.000Z",
      now: new Date(Date.UTC(2026, 0, 2)),
      maxDiagnostics: 7,
    });
    expect(await input.proofTestBindings()).toBe("BINDINGS");
    expectCalledWith(calls.bindings, sameContext(ctx));

    await run({ rules: [] }, ctx, {
      collectFullQualityDiagnosticsForExplicitRules: true,
    });
    expect(calls.full).toHaveBeenCalledTimes(2);
    expect(Object.hasOwn(calls.full.mock.calls[1][0], "maxDiagnostics")).toBe(
      false,
    );
  });

  test("lists impact diagnostics for an empty rule set over changed files", async () => {
    const impactResult = {
      sourceFiles: ["a.ts"],
      linkedEntities: [],
      extractedSymbols: [],
    };
    const calls = harness({ impact: impactResult });
    const result = await run({ sourceFiles: ["a.ts"] });
    expect(result.structuredContent.qualityDiagnostics).toStrictEqual([
      { id: "Q-impact" },
      { id: "Q-staged" },
    ]);
    expect(calls.impactQuality).toHaveBeenCalledWith(impactResult);
    expect(calls.full).not.toHaveBeenCalled();
  });

  test("passes the snapshot hash to the quality scan", async () => {
    const calls = harness();
    await run({});
    expect(calls.full.mock.calls[0][0].proofSnapshot).toBe("snap-hash");
    const ruled = harness({ rules: ["aggregated"] });
    await run({});
    expect(ruled.full.mock.calls[0][0].proofSnapshot).toBe("snap-hash");
  });

  test("keeps the check result without a resolvable branch", async () => {
    harness({
      statusError: new Error("Failed to resolve active branch: detached"),
    });
    const result = await run({ rules: [] });
    expect(result.structuredContent.migrationPlan.planFrom).toBeDefined();
    harness({ statusError: "Failed to resolve active branch: text" });
    expect(
      (await run({ rules: [] })).structuredContent.migrationPlan.planFrom,
    ).toBeDefined();
    harness({ status: {} });
    expect(
      (await run({ rules: [] })).structuredContent.migrationPlan.planFrom,
    ).toBeDefined();
    harness({ statusError: new Error("disk full") });
    await expect(run({ rules: [] })).rejects.toThrow(
      "Check execution failed: disk full",
    );
    harness({ statusError: "broken" });
    await expect(run({ rules: [] })).rejects.toThrow(
      "Check execution failed: broken",
    );
  });

  test("runs the aggregated checks at the manifest's schema version", async () => {
    const calls = harness({
      rules: ALL_RULES,
      manifest: { schemaVersion: 17 },
    });
    const prolog = prologPort();
    await run({ workspaceRoot: "/ws/args" }, context({ prolog }));
    expectCalledWith(
      calls.aggregated,
      samePort(prolog),
      new Set(ALL_RULES),
      17,
    );
  });

  test("runs every selected rule and gathers its findings", async () => {
    const calls = harness({
      rules: ALL_RULES,
      partitionQuality: [
        { id: "Q-advisory" },
        { id: "scoped_check_omitted_quality" },
      ],
      aggregated: [
        finding("aggregated", { source: "a.md", suggestion: "fix a" }),
        finding("plain"),
      ],
    });
    const invalidate = { count: 0 };
    const prolog = prologPort(undefined, {
      invalidateCache: () => {
        invalidate.count += 1;
      },
    });
    const ctx = context({
      prolog,
      branchAttachment: { ...ATTACHED, readOnly: {} } as never,
    });
    const result = await run(
      { workspaceRoot: "/ws/args", freshEvidence: true, sourceFiles: ["a"] },
      ctx,
    );
    expect(invalidate.count).toBe(1);
    const rules = new Set(ALL_RULES);
    // A store without a manifest runs every schema-gated rule as before it.
    expectCalledWith(calls.aggregated, samePort(prolog), rules, 0);
    expect(calls.manifest).toHaveBeenCalledWith("/ws/args");
    expect(calls.queryPlan).toHaveBeenCalledWith();
    expectCalledWith(calls.parity, "/ws/args", samePort(prolog));
    expectCalledWith(calls.predicates, samePort(prolog));
    expect(calls.dangling).toHaveBeenCalledWith("/ws/args");
    expectCalledWith(
      calls.granularity,
      samePort(prolog),
      "/ws/args",
      rules,
      null,
    );
    expectCalledWith(calls.coordinates, samePort(prolog), "/ws/args", rules);
    const sharedSnapshot = (calls.origin.mock.calls[0] as unknown[])?.[3];
    expect(sharedSnapshot).toBeDefined();
    expectCalledWith(
      calls.origin,
      samePort(prolog),
      rules,
      "/ws/args",
      sharedSnapshot,
    );
    expect(calls.entityContext).toHaveBeenCalledWith(
      rules,
      "/ws/args",
      sharedSnapshot,
    );
    expect(calls.firmness).toHaveBeenCalledWith(
      rules,
      "/ws/args",
      sharedSnapshot,
    );
    expectCalledWith(calls.policy, samePort(prolog), rules, "/ws/args");
    expectCalledWith(calls.floor, sameContext(ctx), rules, {
      freshEvidence: true,
      checkedAt: "2026-01-02T00:00:00.000Z",
      snapshotEvidence: { available: true, snapshot: { hash: "snap-hash" } },
    });
    expectCalledWith(calls.claims, sameContext(ctx), rules);
    const order = [
      "aggregated",
      "plain",
      "query-plan-safety",
      "source-relationship-parity",
      "source-path-dangling",
      "granularity",
      "coordinates",
      "predicate-schema-conformance",
      "origin",
      "entity-context",
      "firmness",
      "policy",
      "floor",
      "claims",
    ];
    expect(
      calls.partition.mock.calls[0][0].map((row: { rule: string }) => row.rule),
    ).toEqual(order);
    const content = result.structuredContent;
    expect(content.violations.map((row: { rule: string }) => row.rule)).toEqual(
      order,
    );
    // Every violation says it fails the merge; diagnostics restate them
    // for the envelope, whose schema is fixed.
    expect(content.diagnostics[0]).toStrictEqual({
      category: "SYNC_ERROR",
      severity: "error",
      message: "aggregated found",
      file: "a.md",
      suggestion: "fix a",
    });
    expect(content.diagnostics[1]).toStrictEqual({
      category: "SYNC_ERROR",
      severity: "error",
      message: "plain found",
    });
    expect(
      content.violations.every(
        (v: { blocks?: string }) => v.blocks === "merge",
      ),
    ).toBe(true);
    expect(content.evaluated).toStrictEqual({ ruleCount: 4, rules: ALL_RULES });
    expect(prolog.queries).toEqual([]);
    expect(content.qualityDiagnostics).toStrictEqual([
      { id: "Q-advisory", blocks: "none" },
      { id: "scoped_check_omitted_quality", blocks: "none" },
      { id: "Q-full", blocks: "none" },
    ]);
    const [fullInput] = calls.full.mock.calls[0];
    expect(await fullInput.hardViolationEntityIds).toEqual(
      new Set(order.map((rule) => `E-${rule}`)),
    );
    expectArgument(fullInput.prolog, samePort(prolog));
    expect(fullInput).toMatchObject({
      workspaceRoot: "/ws/args",
      checkedAt: "2026-01-02T00:00:00.000Z",
    });
    expect(await fullInput.proofTestBindings()).toBe("BINDINGS");
    // The plan repairs the findings as the rules gave them, untagged.
    expect(calls.actions).toHaveBeenCalledWith({
      violations: content.violations.map(
        ({ blocks: _blocks, ...violation }: { blocks: string }) => violation,
      ),
      qualityDiagnostics: [{ id: "Q-advisory" }, { id: "Q-full" }],
    });
    expect(result.content[0].type).toBe("text");
    expect(result.content[0].text.summaryOf).toStrictEqual({
      violations: content.violations,
      evaluated: content.evaluated,
      impactResult: undefined,
      qualityDiagnostics: content.qualityDiagnostics,
    });
    expect(Object.keys(content).sort()).toEqual([
      "diagnostics",
      "evaluated",
      "impactResult",
      "migrationPlan",
      "qualityDiagnostics",
      "violations",
    ]);
    expect(content.migrationPlan.merged[0]).toBe("STATUS");
  });

  test("skips the rules that were not selected", async () => {
    const calls = harness({ rules: ["aggregated"] });
    const result = await run({ maxDiagnostics: 3 }, context(), {
      branchStoreAttached: true,
    });
    for (const skipped of [
      calls.queryPlan,
      calls.parity,
      calls.predicates,
      calls.dangling,
    ])
      expect(skipped).not.toHaveBeenCalled();
    expect(calls.granularity.mock.calls[0][3]).toBeNull();
    expect(calls.floor.mock.calls[0][2].freshEvidence).toBe(false);
    expect(calls.full.mock.calls[0][0].maxDiagnostics).toBe(3);
    expect(
      result.structuredContent.violations.map((row: Loose) => row.rule),
    ).toEqual([
      "aggregated",
      "granularity",
      "coordinates",
      "origin",
      "entity-context",
      "firmness",
      "policy",
      "floor",
      "claims",
    ]);
  });

  test("shares one analysis cache of the attached store and saves it once", async () => {
    const calls = harness({ rules: ["aggregated"] });
    const events: string[] = [];
    const cache = {
      get: () => undefined,
      set: () => undefined,
      save: () => {
        events.push("save");
      },
    };
    const open = spy(analysisCache, "openSourceAnalysisCache").mockReturnValue(
      cache,
    );
    const collect = spy(debt, "collectSymbolDebt").mockImplementation(
      async () => {
        events.push("debt");
        return { total: 0, fileCount: 0, files: [] };
      },
    );
    calls.granularity.mockImplementation(async () => {
      events.push("granularity");
      return [];
    });
    await run({}, context({ branchAttachment: ATTACHED as never }));
    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0]?.[0]).toBe("/ws/store");
    expect(calls.granularity.mock.calls[0][3]).toBe(cache);
    expect(collect.mock.calls[0]?.[2]).toBe(cache);
    expect(events).toStrictEqual(["granularity", "debt", "save"]);
  });

  test("tells the plan which diagnostics the impact analysis listed", async () => {
    const listed = { id: "I-1" };
    const calls = harness({
      rules: ["aggregated"],
      impact: { impactDiagnostics: [listed] },
    });
    await run({ rules: ["aggregated"] });
    const [input] = calls.actions.mock.calls.at(-1);
    expect(input.impactDiagnostics).toStrictEqual(new Set([listed]));
    expect(input.impactDiagnostics.has(listed)).toBe(true);
    calls.impact.mockResolvedValue(undefined);
    await run({ rules: ["aggregated"] });
    expect(
      Object.hasOwn(calls.actions.mock.calls.at(-1)[0], "impactDiagnostics"),
    ).toBe(false);
  });

  test("keeps impact diagnostics when the rules were chosen", async () => {
    const impactResult = {
      sourceFiles: ["a.ts"],
      linkedEntities: [],
      extractedSymbols: [],
    };
    const calls = harness({
      rules: ["aggregated"],
      impact: impactResult,
      partitionQuality: [{ id: "Q-advisory" }],
      snapshot: false,
    });
    const explicit = await run({ rules: ["aggregated"], sourceFiles: ["a"] });
    expect(explicit.structuredContent.qualityDiagnostics).toStrictEqual([
      { id: "Q-advisory", blocks: "none" },
      { id: "Q-impact", blocks: "none" },
      { id: "Q-staged", blocks: "none" },
    ]);
    expect(calls.scope).not.toHaveBeenCalled();
    const scoped = await run({ sourceFiles: ["a"] });
    expect(calls.scope).toHaveBeenCalledWith(
      [{ id: "Q-advisory" }],
      impactResult,
    );
    expect(scoped.structuredContent.qualityDiagnostics).toStrictEqual([
      { id: "Q-scoped", blocks: "none" },
      { id: "Q-impact", blocks: "none" },
      { id: "Q-staged", blocks: "none" },
    ]);
    const unscoped = await run({});
    expect(unscoped.structuredContent.qualityDiagnostics[0]).toStrictEqual({
      id: "Q-advisory",
      blocks: "none",
    });
    expect(calls.full).not.toHaveBeenCalled();
  });

  test("lists a scoped check's blocking findings about the change and counts the rest", async () => {
    const impactResult = {
      sourceFiles: ["a.ts"],
      linkedEntities: [
        {
          id: "E-aggregated",
          relationshipType: "implements",
          sourceSymbolId: "SYM-a",
          sourceSymbolName: "a",
        },
      ],
      extractedSymbols: [],
    };
    const calls = harness({ rules: ALL_RULES, impact: impactResult });
    const changed = spy(helpers, "changedKbEntityIds").mockReturnValue(
      new Set(["E-origin"]),
    );
    const fit = spy(format, "fitScopedCheckToBudget");
    const scoped = await run({ sourceFiles: ["a.ts"] });
    expect(changed).toHaveBeenCalledWith(ROOT);
    const structured = calls.structured.mock.calls.at(-1)[0];
    // Linked, changed and store-level findings are listed.
    expect(structured.violations.map((v: Loose) => v.rule)).toEqual([
      "aggregated",
      "source-relationship-parity",
      "origin",
    ]);
    expect(structured.diagnostics).toHaveLength(3);
    expect(structured.omittedViolations.total).toBe(10);
    expect(structured.summarizePlan).toBe(true);
    expect(fit).toHaveBeenCalledWith(
      withMergeBlocks(structured),
      undefined,
      true,
      false,
    );
    // The plan still repairs every finding.
    expect(calls.actions.mock.calls.at(-1)[0].violations).toHaveLength(13);
    expect(scoped.content[0].text.summaryOf.omittedViolations).toEqual(
      structured.omittedViolations,
    );

    await run({ sourceFiles: ["a.ts"], includeMigrationPlan: true });
    expect(
      Object.hasOwn(calls.structured.mock.calls.at(-1)[0], "summarizePlan"),
    ).toBe(false);
    expect(fit).toHaveBeenLastCalledWith(
      withMergeBlocks(calls.structured.mock.calls.at(-1)[0]),
      undefined,
      true,
      true,
    );

    fit.mockClear();
    const unscoped = await run({});
    const full = calls.structured.mock.calls.at(-1)[0];
    expect(full.violations).toHaveLength(13);
    expect(Object.hasOwn(full, "omittedViolations")).toBe(false);
    expect(Object.hasOwn(full, "summarizePlan")).toBe(false);
    // An unscoped check keeps to the same budget, with its own hint.
    expect(fit).toHaveBeenCalledWith(
      withMergeBlocks(full),
      undefined,
      false,
      false,
    );
    expect(unscoped.structuredContent).toStrictEqual(
      withMergeBlocks({
        ...full,
        symbolDebt: { total: 0, fileCount: 0 },
      }),
    );

    // A rule selection, or the command that prints every finding, is
    // listed in full.
    fit.mockClear();
    await run({ rules: ALL_RULES });
    await run({}, context(), { fullListing: true });
    expect(fit).not.toHaveBeenCalled();
  });

  test("keeps an unscoped result and its debt list within budget", async () => {
    const many = Array.from({ length: 400 }, (_, index) => ({
      rule: "required-fields",
      entityId: `REQ-${index}`,
      description: "x".repeat(80),
    }));
    const calls = harness({ rules: ALL_RULES, aggregated: many });
    calls.structured.mockImplementation(realBuildStructuredContent);
    calls.merge.mockImplementation(() => ({
      planHash: "hash",
      status: "blocked",
      summary: { actions: many.length },
      actions: many.map((violation, index) => ({
        id: `A-${index}`,
        code: "fix",
        state: "blocked",
        detail: violation.description,
      })),
    }));
    const files = Array.from({ length: 300 }, (_, index) => ({
      path: `src/f${index}.ts`,
      unrecorded: ["a", "b"],
    }));
    spy(debt, "collectSymbolDebt").mockResolvedValue({
      total: 600,
      fileCount: 300,
      files,
    });
    const listed = await run({ includeSymbolDebt: true });
    expect(listed.structuredContent.truncated).toBe(true);
    // The other fake rules add one finding each.
    expect(listed.structuredContent.count).toBe(412);
    const listedDebt = listed.structuredContent.symbolDebt;
    expect(listedDebt.files.length).toBeGreaterThan(0);
    expect(listedDebt.files).toStrictEqual(
      files.slice(0, listedDebt.files.length),
    );
    expect(listedDebt.filesOmitted).toBe(300 - listedDebt.files.length);
    expect(JSON.stringify(listed.structuredContent).length).toBeLessThanOrEqual(
      format.SCOPED_CHECK_BUDGET_CHARS,
    );
    // The plan nobody asked for in full is summarized to fit.
    expect(Object.hasOwn(listed.structuredContent, "migrationPlan")).toBe(
      false,
    );
    expect(listed.structuredContent.migrationPlanSummary.planHash).toBe("hash");
    const counted = await run({});
    expect(counted.structuredContent.symbolDebt).toStrictEqual({
      total: 600,
      fileCount: 300,
    });
    const withPlan = await run({ includeMigrationPlan: true });
    expect(withPlan.structuredContent.migrationPlan.actions).toHaveLength(400);
  });

  test("lists only impact diagnostics for explicit rules without impact", async () => {
    const calls = harness({ rules: ["aggregated"] });
    const result = await run({ rules: ["aggregated"] });
    expect(result.structuredContent.qualityDiagnostics).toStrictEqual([
      { id: "Q-impact", blocks: "none" },
      { id: "Q-staged", blocks: "none" },
    ]);
    expect(calls.full).not.toHaveBeenCalled();
    await run({ rules: ["aggregated"] }, context(), {
      collectFullQualityDiagnosticsForExplicitRules: true,
    });
    expect(calls.full).toHaveBeenCalledTimes(1);
    expect(Object.hasOwn(calls.full.mock.calls[0][0], "maxDiagnostics")).toBe(
      false,
    );
    expect(Object.hasOwn(calls.full.mock.calls[0][0], "proofSnapshot")).toBe(
      true,
    );
  });

  test("leaves the snapshot out of the quality scan when none is clean", async () => {
    const calls = harness({ rules: ["aggregated"], snapshot: false });
    await run({});
    expect(Object.hasOwn(calls.full.mock.calls[0][0], "proofSnapshot")).toBe(
      false,
    );
  });

  test("reports symbol debt only for an unscoped check and drops it when the engine cannot project it", async () => {
    const debtGoal = (goal: string) => goal.startsWith("findall([Id,symbol");
    harness({ rules: ["required-fields"] });
    const answering = prologPort(async () => ({
      success: true,
      bindings: { Rows: "[]" },
    }));
    const unscoped = await run({}, context({ prolog: answering }));
    expect(unscoped.structuredContent.symbolDebt).toStrictEqual({
      total: 0,
      fileCount: 0,
    });
    expect(answering.queries.filter(debtGoal)).toHaveLength(1);

    harness({ rules: ["required-fields"] });
    const scoped = prologPort();
    const scopedResult = await run(
      { sourceFiles: ["a.ts"] },
      context({ prolog: scoped }),
    );
    expect(Object.hasOwn(scopedResult.structuredContent, "symbolDebt")).toBe(
      false,
    );
    expect(scoped.queries.filter(debtGoal)).toEqual([]);

    harness({ rules: ["required-fields"] });
    const failing = prologPort(async (goal) => ({
      success: !debtGoal(goal),
      bindings: {},
    }));
    const failed = await run({}, context({ prolog: failing }));
    expect(Object.hasOwn(failed.structuredContent, "symbolDebt")).toBe(false);
    expect(failing.queries.filter(debtGoal)).toHaveLength(1);
  });

  test("summarizes a fitted scoped result with its groups and truncation", async () => {
    harness({
      rules: ALL_RULES,
      impact: {
        sourceFiles: ["a.ts"],
        linkedEntities: [],
        extractedSymbols: [],
      },
    });
    const violationGroups = [{ rule: "aggregated", count: 2 }];
    const truncation = { budgetChars: 10, hint: "narrow it" };
    spy(format, "fitScopedCheckToBudget").mockImplementation(() => ({
      violations: [],
      violationGroups,
      truncation,
    }));
    const scoped = await run({ sourceFiles: ["a.ts"] });
    const summaryOf = scoped.content[0].text.summaryOf;
    expect(summaryOf.qualityDiagnostics).toStrictEqual([]);
    expect(summaryOf.violationGroups).toStrictEqual([
      { rule: "aggregated", count: 2, blocks: "merge" },
    ]);
    expect(summaryOf.truncation).toBe(truncation);
  });

  test("adds one debt sentence to the summary only for a debt", () => {
    expect(withSymbolDebtSummary(undefined, "S")).toBe("S");
    expect(
      withSymbolDebtSummary({ total: 0, fileCount: 0, files: [] }, "S"),
    ).toBe("S");
    expect(withSymbolDebtSummary({ total: 3, fileCount: 2 }, "S")).toBe(
      "S\nSymbol records (not blocking): 3 declaration(s) in 2 file(s) with symbol records have none; a commit is judged on them only when it adds or changes them. includeSymbolDebt: true lists them.",
    );
    expect(
      withSymbolDebtSummary(
        {
          total: 3,
          fileCount: 2,
          files: [
            { path: "a.ts", unrecorded: ["x", "y"] },
            { path: "b.ts", unrecorded: ["z"] },
          ],
        },
        "S",
      ),
    ).toBe(
      "S\nSymbol records (not blocking): 3 declaration(s) in 2 file(s) with symbol records have none; a commit is judged on them only when it adds or changes them.",
    );
  });

  test("counts the compared fact pairs of domain contradictions", async () => {
    const counted = async (count: unknown, success = true) => {
      harness({ rules: ["domain-contradictions"] });
      const prolog = prologPort(async () => ({
        success,
        bindings: { Count: count },
      }));
      const result = await run({}, context({ prolog }));
      expect(prolog.queries[0]).toBe(
        "kb_domain_contradiction_pairs_examined(Count)",
      );
      return result.structuredContent.evaluated;
    };
    expect(await counted("0")).toStrictEqual({
      ruleCount: 1,
      rules: ["domain-contradictions"],
      domainContradictions: { factPairsExamined: 0 },
    });
    expect(await counted(12)).toStrictEqual({
      ruleCount: 1,
      rules: ["domain-contradictions"],
      domainContradictions: { factPairsExamined: 12 },
    });
    for (const rejected of [-1, 1.5, "x"])
      expect(await counted(rejected)).toStrictEqual({
        ruleCount: 1,
        rules: ["domain-contradictions"],
      });
    expect(await counted(4, false)).toStrictEqual({
      ruleCount: 1,
      rules: ["domain-contradictions"],
    });
    harness({ rules: ["domain-contradictions"] });
    const failing = prologPort(async () => {
      throw new Error("unknown procedure");
    });
    expect(
      (await run({}, context({ prolog: failing }))).structuredContent.evaluated,
    ).toStrictEqual({ ruleCount: 1, rules: ["domain-contradictions"] });
  });
});

describe("withMergeBlocks", () => {
  test("tags what each finding of the full check stops", () => {
    const base = {
      violations: [{ rule: "r" }],
      count: 1,
      evaluated: { rules: [] },
      diagnostics: [{ category: "SYNC_ERROR", severity: "error" }],
    };
    expect(
      withMergeBlocks({
        ...base,
        qualityDiagnostics: [
          { id: "q-block", blocking: true },
          { id: "q-advice", severity: "warning" },
        ],
        impactDiagnostics: [
          { id: "i-block", severity: "error" },
          { id: "i-advice", blocking: false },
        ],
        violationGroups: [{ rule: "r", count: 2, entityIds: [] }],
      } as never),
    ).toStrictEqual({
      violations: [{ rule: "r", blocks: "merge" }],
      count: 1,
      evaluated: { rules: [] },
      diagnostics: [{ category: "SYNC_ERROR", severity: "error" }],
      qualityDiagnostics: [
        { id: "q-block", blocking: true, blocks: "merge" },
        { id: "q-advice", severity: "warning", blocks: "none" },
      ],
      impactDiagnostics: [
        { id: "i-block", severity: "error", blocks: "commit" },
        { id: "i-advice", blocking: false, blocks: "none" },
      ],
      violationGroups: [
        { rule: "r", count: 2, entityIds: [], blocks: "merge" },
      ],
    } as never);
    const bare = withMergeBlocks(base as never);
    for (const key of [
      "qualityDiagnostics",
      "impactDiagnostics",
      "violationGroups",
    ])
      expect(Object.hasOwn(bare, key)).toBe(false);
  });
});

describe("executeCheck changed", () => {
  test("runs the commit gate instead of the KB rules", async () => {
    const calls: unknown[] = [];
    const prolog = prologPort();
    const result = await executeCheck(
      { changed: true, sourceFiles: ["a.ts"], workspaceRoot: "/ws/args" },
      context({ prolog }),
      {
        changedGateRunner: async (...args) => {
          calls.push(args);
          return {
            exitCode: 0,
            stdout: JSON.stringify({ structuredContent: { violations: [] } }),
          };
        },
      },
    );
    expect(calls).toStrictEqual([["/ws/args", ["a.ts"], undefined]]);
    expect(prolog.queries).toEqual([]);
    expect(result.structuredContent).toMatchObject({
      changed: true,
      commitAllowed: true,
    });
    const defaulted: unknown[] = [];
    await executeCheck({ changed: true }, context({ prolog }), {
      changedGateRunner: async (...args) => {
        defaulted.push(args);
        return { exitCode: 1, stdout: "{}" };
      },
    });
    expect(defaulted).toStrictEqual([[ROOT, undefined, undefined]]);
  });

  test("keeps the code of a refusal and does not call it a failed run", async () => {
    for (const refusal of [
      new GitRequired("needs a Git repository"),
      new InputError("VALIDATION_FAILED", "nope.ts is untracked"),
    ])
      await expect(
        executeCheck({ changed: true }, context({ prolog: prologPort() }), {
          changedGateRunner: async () => {
            throw refusal;
          },
        }),
      ).rejects.toBe(refusal);
  });

  test("judges a commit range when given a base, and refuses a base without changed, by code", async () => {
    const calls: unknown[] = [];
    await executeCheck(
      { changed: true, base: "origin/develop" },
      context({ prolog: prologPort() }),
      {
        changedGateRunner: async (...args) => {
          calls.push(args);
          return { exitCode: 0, stdout: "{}" };
        },
      },
    );
    expect(calls).toStrictEqual([[ROOT, undefined, "origin/develop"]]);
    const refused = await executeCheck(
      { base: "origin/develop" },
      context({ prolog: prologPort() }),
    ).catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(InputError);
    expect(refused).toMatchObject({
      code: "VALIDATION_FAILED",
      message:
        "base names the commit range the changed check judges; send it with changed:true.",
      retryable: false,
    });
  });

  test("names a failed gate run", async () => {
    await expect(
      executeCheck({ changed: true }, context({ prolog: prologPort() }), {
        changedGateRunner: async () => {
          throw new Error("no git");
        },
      }),
    ).rejects.toThrow(/^Check execution failed: no git$/);
  });
});

describe("executeCheck details", () => {
  test("names the file a level setting came from", () => {
    const resolved = (source: "package.json" | "setup.json") => ({
      level: "test" as const,
      source,
      invalid: "prove",
    });
    expect(invalidLevelDiagnostic(ROOT, resolved("package.json")).file).toBe(
      "package.json",
    );
    expect(invalidLevelDiagnostic(ROOT, resolved("setup.json")).file).toBe(
      ".kb/setup.json",
    );
  });

  test("runs the source quarantine rule only when it is selected", async () => {
    const quarantined = spy(
      quarantine,
      "collectSourceQuarantineViolations",
    ).mockResolvedValue([finding("source-quarantined")]);
    const calls = harness({ rules: ["source-quarantined"] });
    await run({ workspaceRoot: "/ws/args" });
    expect(quarantined).toHaveBeenCalledWith("/ws/args");
    expect(
      calls.structured.mock.calls
        .at(-1)[0]
        .violations.map((violation: Loose) => violation.rule),
    ).toContain("source-quarantined");

    quarantined.mockClear();
    const others = harness({ rules: ["required-fields"] });
    await run({});
    expect(quarantined).not.toHaveBeenCalled();
    expect(
      others.structured.mock.calls
        .at(-1)[0]
        .violations.map((violation: Loose) => violation.rule),
    ).not.toContain("source-quarantined");
  });

  test("leaves coverage-depth findings out of a remember-level check only", async () => {
    const calls = harness({
      rules: ["aggregated"],
      partitionQuality: [
        { id: "coverage_depth_review" },
        { id: "logical_coverage_review" },
        { id: "Q-advisory" },
      ],
    });
    calls.full.mockResolvedValue([
      { id: "logical_coverage_review" },
      { id: "Q-full" },
    ]);
    const qualityIds = async (level: "remember" | "test") => {
      const read = spyOn(kibiLevel, "readKibiLevel").mockReturnValue({
        level,
        source: "package.json",
      });
      try {
        await run({});
        return calls.structured.mock.calls
          .at(-1)[0]
          .qualityDiagnostics.map((diagnostic: Loose) => diagnostic.id);
      } finally {
        read.mockRestore();
      }
    };
    expect(await qualityIds("remember")).toStrictEqual([
      "Q-advisory",
      "Q-full",
    ]);
    expect(await qualityIds("test")).toStrictEqual([
      "coverage_depth_review",
      "logical_coverage_review",
      "Q-advisory",
      "logical_coverage_review",
      "Q-full",
    ]);
  });

  test("pages a rule selection from the offset asked for", async () => {
    harness({ rules: ALL_RULES });
    const page = spy(format, "pageCheckFindings");
    await run({ rules: ALL_RULES });
    expect(page.mock.calls.at(-1).slice(1)).toStrictEqual([0, false, false]);
    await run({ rules: ALL_RULES, offset: 7, includeMigrationPlan: true });
    expect(page.mock.calls.at(-1).slice(1)).toStrictEqual([7, false, true]);
    await run({ rules: ALL_RULES, offset: 2, includeMigrationPlan: false });
    expect(page.mock.calls.at(-1).slice(1)).toStrictEqual([2, false, false]);
  });

  test("a full listing keeps the whole symbol debt list", async () => {
    const files = Array.from({ length: 4000 }, (_, index) => ({
      path: `src/f${index}.ts`,
      unrecorded: ["a", "b"],
    }));
    harness({ rules: ALL_RULES });
    spy(debt, "collectSymbolDebt").mockResolvedValue({
      total: 8000,
      fileCount: 4000,
      files,
    });
    const full = await run({ includeSymbolDebt: true }, context(), {
      fullListing: true,
    });
    expect(full.structuredContent.symbolDebt.files).toHaveLength(4000);
    expect(
      Object.hasOwn(full.structuredContent.symbolDebt, "filesOmitted"),
    ).toBe(false);
    const fitted = await run({ includeSymbolDebt: true });
    expect(fitted.structuredContent.symbolDebt.files.length).toBeLessThan(4000);
    expect(fitted.structuredContent.symbolDebt.filesOmitted).toBeGreaterThan(0);
  });

  test("an unchanged check wraps a refusal that only a changed check keeps", async () => {
    harness();
    spy(snapshots, "readWorkspaceSnapshot").mockRejectedValue(
      new InputError("VALIDATION_FAILED", "nope.ts is untracked"),
    );
    const refused = await run({}).catch((error: unknown) => error);
    expect(refused).not.toBeInstanceOf(InputError);
    expect((refused as Error).message).toBe(
      "Check execution failed: nope.ts is untracked",
    );
  });
});

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
};

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 5));

describe("collectors that run together", () => {
  const unhandled: unknown[] = [];
  const record = (reason: unknown) => unhandled.push(reason);
  afterEach(() => {
    process.off("unhandledRejection", record);
    unhandled.length = 0;
  });

  test("start before any of them has answered and merge in the fixed order", async () => {
    const calls = harness({ rules: ALL_RULES });
    const gates = {
      aggregated: deferred<unknown[]>(),
      parity: deferred<unknown[]>(),
      origin: deferred<unknown[]>(),
      floor: deferred<unknown[]>(),
      full: deferred<unknown[]>(),
    };
    calls.aggregated.mockReturnValue(gates.aggregated.promise);
    calls.parity.mockReturnValue(gates.parity.promise);
    calls.origin.mockReturnValue(gates.origin.promise);
    calls.floor.mockReturnValue(gates.floor.promise);
    calls.full.mockReturnValue(gates.full.promise);
    const finished = run({});
    await tick();
    // Every collector has been asked while none has answered.
    for (const started of [
      calls.aggregated,
      calls.parity,
      calls.origin,
      calls.floor,
      calls.full,
      calls.coordinates,
      calls.policy,
      calls.claims,
      calls.status,
    ])
      expect(started).toHaveBeenCalledTimes(1);
    // They answer in the opposite order of the merge.
    gates.full.resolve([{ id: "Q-late" }]);
    gates.floor.resolve([finding("floor")]);
    gates.origin.resolve([finding("origin")]);
    gates.parity.resolve([finding("source-relationship-parity")]);
    gates.aggregated.resolve([finding("aggregated")]);
    const result = await finished;
    expect(
      result.structuredContent.violations.map(
        (row: { rule: string }) => row.rule,
      ),
    ).toEqual([
      "aggregated",
      "query-plan-safety",
      "source-relationship-parity",
      "source-path-dangling",
      "granularity",
      "coordinates",
      "predicate-schema-conformance",
      "origin",
      "entity-context",
      "firmness",
      "policy",
      "floor",
      "claims",
    ]);
  });

  test("hand the full quality scan the flagged entities once the rules end", async () => {
    const calls = harness({ rules: ALL_RULES });
    const gate = deferred<unknown[]>();
    calls.floor.mockReturnValue(gate.promise);
    const finished = run({});
    await tick();
    const [fullInput] = calls.full.mock.calls[0];
    // The scan was started while a rule was still running.
    let flagged: unknown;
    void Promise.resolve(fullInput.hardViolationEntityIds).then((ids) => {
      flagged = ids;
    });
    await tick();
    expect(flagged).toBeUndefined();
    gate.resolve([finding("floor")]);
    await finished;
    expect(flagged).toContain("E-floor");
    expect(flagged).toContain("E-aggregated");
  });

  test("report the failure a sequential run reports, after all have ended", async () => {
    process.on("unhandledRejection", record);
    const calls = harness({ rules: ALL_RULES });
    const early = deferred<unknown[]>();
    const slow = deferred<unknown[]>();
    calls.floor.mockReturnValue(early.promise);
    calls.origin.mockReturnValue(slow.promise);
    calls.aggregated.mockImplementation(() =>
      Promise.reject(new Error("aggregated failed")),
    );
    calls.full.mockImplementation(() =>
      Promise.reject(new Error("full scan failed")),
    );
    let settled = false;
    const outcome = run({}).then(
      () => "resolved",
      (error: Error) => {
        // The collector that was still running has ended by now.
        return `${error.message} / slow ended: ${settled}`;
      },
    );
    await tick();
    // The later collector fails first, the earlier one while others still run.
    early.reject(new Error("floor failed"));
    await tick();
    slow.reject(new Error("origin failed"));
    settled = true;
    expect(await outcome).toBe(
      "Check execution failed: aggregated failed / slow ended: true",
    );
    await tick();
    expect(unhandled).toEqual([]);
  });

  test("a collector that throws before it awaits fails like one that rejects", async () => {
    process.on("unhandledRejection", record);
    const calls = harness({ rules: ALL_RULES });
    calls.entityContext.mockImplementation(() => {
      throw new Error("entity context threw");
    });
    calls.firmness.mockImplementation(() => {
      throw new Error("firmness threw");
    });
    await expect(run({})).rejects.toThrow(
      "Check execution failed: entity context threw",
    );
    await tick();
    expect(unhandled).toEqual([]);
  });

  test("a failure of the full quality scan comes after the rules' own", async () => {
    process.on("unhandledRejection", record);
    const calls = harness({ rules: ALL_RULES });
    calls.full.mockImplementation(() =>
      Promise.reject(new Error("full scan failed")),
    );
    await expect(run({})).rejects.toThrow(
      "Check execution failed: full scan failed",
    );
    calls.policy.mockImplementation(() =>
      Promise.reject(new Error("policy failed")),
    );
    await expect(run({})).rejects.toThrow(
      "Check execution failed: policy failed",
    );
    await tick();
    expect(unhandled).toEqual([]);
  });

  test("fullQuality settles before statusPlan, and symbolDebt finishes before rejection", async () => {
    process.on("unhandledRejection", record);
    const calls = harness({ rules: ALL_RULES });
    const statusPlanSpy = spy(discovery, "executeStatus");
    const debtSpy = spy(debt, "collectSymbolDebt");
    calls.full.mockImplementation(() =>
      Promise.reject(new Error("full scan failed")),
    );
    statusPlanSpy.mockImplementation(() =>
      Promise.reject(new Error("status plan failed")),
    );
    await expect(run({})).rejects.toThrow(
      "Check execution failed: full scan failed",
    );

    calls.full.mockResolvedValue([]);
    const slowDebt = deferred<unknown>();
    debtSpy.mockReturnValue(slowDebt.promise as never);
    let debtSettled = false;
    const outcome = run({}).then(
      () => "resolved",
      (error: Error) => `${error.message} / debt settled: ${debtSettled}`,
    );
    await tick();
    debtSettled = true;
    slowDebt.resolve(undefined);
    expect(await outcome).toBe(
      "Check execution failed: status plan failed / debt settled: true",
    );
    await tick();
    expect(unhandled).toEqual([]);
  });
});

describe("a check's engine port after the connection is lost", () => {
  const lost = () => Object.assign(new Error("write EPIPE"), { code: "EPIPE" });

  test("fails requests made after a lost connection with that error, without sending them", async () => {
    let sent = 0;
    const port = prologPort(async () => {
      sent += 1;
      if (sent === 1) throw lost();
      return { success: true, bindings: {} };
    });
    const guarded = failAfterConnectionLoss(port);
    const first = await guarded.query("a").catch((error: Error) => error);
    expect((first as Error).message).toBe("write EPIPE");
    await expect(guarded.query("b")).rejects.toBe(first);
    await expect(guarded.save()).rejects.toBe(first);
    expect(port.queries).toEqual(["a"]);
  });

  test("keeps going after a failure that is not a lost connection", async () => {
    let sent = 0;
    const port = prologPort(async () => {
      sent += 1;
      if (sent === 1) throw new Error("Prolog said no");
      return { success: true, bindings: {} };
    });
    const guarded = failAfterConnectionLoss(port);
    await expect(guarded.query("a")).rejects.toThrow("Prolog said no");
    await expect(guarded.query("b")).resolves.toMatchObject({ success: true });
  });

  test("leaves what is not an engine request alone", () => {
    const port = prologPort(undefined, { invalidateCache: () => undefined });
    const guarded = failAfterConnectionLoss(port);
    expect(guarded.invalidateCache).toBe(port.invalidateCache);
    expect(guarded.oneShotMode).toBe(port.oneShotMode);
  });

  test("a check stops asking the engine once a collector lost it", async () => {
    const calls = harness({ rules: ALL_RULES });
    const prolog = prologPort(async () => {
      throw lost();
    });
    // The first collector to ask loses the connection; the next one is
    // refused with the same error and never reaches the engine.
    calls.aggregated.mockImplementation(async (port: PrologPort) =>
      port.query("first"),
    );
    calls.origin.mockImplementation(async (port: PrologPort) => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      return port.query("second");
    });
    await expect(run({}, context({ prolog }))).rejects.toThrow(
      "Check execution failed: write EPIPE",
    );
    expect(prolog.queries).toEqual(["first"]);
  });

  test("passes freshEvidence, checkedAt, and snapshotEvidence to collectDomainCoverageViolations", async () => {
    harness({ rules: ALL_RULES });
    const domainSpy = spy(
      domainCoverage,
      "collectDomainCoverageViolations",
    ).mockResolvedValue([]);
    await run({});
    await run({ freshEvidence: true });
    expect(domainSpy).toHaveBeenCalledTimes(2);
    expect(domainSpy.mock.calls[0]?.[2]).toMatchObject({
      freshEvidence: false,
      checkedAt: expect.any(String),
    });
    expect(domainSpy.mock.calls[0]?.[2]).toHaveProperty("snapshotEvidence");
    expect(domainSpy.mock.calls[1]?.[2]).toMatchObject({
      freshEvidence: true,
      checkedAt: expect.any(String),
    });
    expect(domainSpy.mock.calls[1]?.[2]).toHaveProperty("snapshotEvidence");
    // Without a rule that needs the snapshot, the option is left out.
    harness({ rules: ["domain-coverage"] });
    await run({ rules: ["domain-coverage"] });
    expect(domainSpy.mock.calls[2]?.[2]).not.toHaveProperty("snapshotEvidence");
  });
});
