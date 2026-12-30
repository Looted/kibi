import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as maintenance from "../../../src/plugins/maintenance-source-analysis.js";
import * as changes from "../../../src/plugins/source-change-analysis.js";
import { executePrepareImpactReview } from "../../../src/public/operations/impact-review-preparation.js";
import type { OperationContext } from "../../../src/public/operations/runtime-types.js";
import * as gate from "../../../src/traceability/analysis-gate.js";
import * as snapshots from "../../../src/traceability/git-change-snapshot.js";
import * as evaluator from "../../../src/traceability/impact-evaluator.js";
import * as knowledge from "../../../src/traceability/snapshot-knowledge.js";
import { gitRequiredMessage } from "../../../src/vcs/workspace-vcs.js";
import { expectGolden } from "../helpers/golden.js";

// biome-ignore lint/suspicious/noExplicitAny: the fakes stand in for wide types
type Loose = any;

const roots: string[] = [];
const spies: { mockRestore: () => void }[] = [];
afterEach(() => {
  for (const spy of spies.splice(0)) spy.mockRestore();
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

// biome-ignore lint/suspicious/noExplicitAny: see Loose
function spy(module: any, name: string): Loose {
  const created = spyOn(module, name);
  spies.push(created);
  return created;
}

const RECORD_SCHEMA = JSON.parse(
  readFileSync(
    join(
      import.meta.dir,
      "../../../src/traceability/impact-review.schema.json",
    ),
    "utf8",
  ),
);

/** A repository with a base commit, a head commit and an annotated tag. */
function repository() {
  const root = mkdtempSync(join(tmpdir(), "kibi-impact-prep-"));
  roots.push(root);
  const git = (...args: string[]) =>
    execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      stdio: "pipe",
    }).trim();
  git("init", "-q");
  git("config", "user.name", "Fixture");
  git("config", "user.email", "fixture@example.invalid");
  git("config", "tag.gpgSign", "false");
  git("config", "commit.gpgSign", "false");
  writeFileSync(join(root, "a.txt"), "one\n");
  git("add", ".");
  git("commit", "-qm", "base");
  const base = git("rev-parse", "HEAD");
  writeFileSync(join(root, "a.txt"), "two\n");
  git("commit", "-qam", "head");
  const head = git("rev-parse", "HEAD");
  git("tag", "-a", "-m", "tagged", "v1", base);
  git("tag", "-a", "-m", "tagged", "v2", head);
  return {
    root,
    base,
    head,
    tag: git("rev-parse", "v1"),
    headTag: git("rev-parse", "v2"),
    baseTree: git("rev-parse", `${base}^{tree}`),
    headTree: git("rev-parse", `${head}^{tree}`),
  };
}

function context(root: string): OperationContext {
  return {
    workspaceRoot: root,
    signal: new AbortController().signal,
    clock: () => new Date(0),
  };
}

const rel = (type: string, from: string, to: string) => ({ type, from, to });

const ROWS: Record<string, Loose[]> = {
  "tree-base": [
    {
      entity: {
        id: "REQ-a",
        type: "req",
        zeta: 1,
        title: "A",
        created_at: "c",
        updated_at: "u",
        proof_receipts: [],
      },
      relationships: [
        { ...rel("depends_on", "REQ-a", "REQ-c"), note: "dropped" },
        rel("relates_to", "REQ-a", "REQ-d"),
        rel("validates", "REQ-a", "REQ-gone"),
        rel("constrains", "REQ-a", "REQ-b"),
        rel("requires_predicate", "REQ-a", "REQ-c"),
        rel("requires_property", "REQ-a", "REQ-c"),
        rel("requires_rule", "REQ-a", "REQ-c"),
        rel("specified_by", "REQ-a", "REQ-c"),
        rel("supersedes", "REQ-a", "REQ-c"),
      ],
      sourceFile: "",
    },
    {
      entity: { id: "REQ-b", type: "req", title: "B" },
      relationships: [],
      sourceFile: ".kb/b.md",
    },
    {
      entity: { id: "REQ-c", title: "C" },
      relationships: [
        rel("verified_by", "REQ-c", "REQ-a"),
        rel("constrains", "REQ-x", "REQ-y"),
        rel("validates", "REQ-ab", "REQ-a"),
      ],
      sourceFile: ".kb/c.md",
    },
    { entity: { id: "REQ-ab", type: "test" }, relationships: [] },
  ],
  "tree-head": [
    {
      entity: { id: "REQ-a", type: "req", title: "A2" },
      relationships: [rel("depends_on", "REQ-b", "REQ-a")],
      sourceFile: ".kb/a.md",
    },
    {
      entity: { id: "REQ-b", type: "req", title: "B" },
      relationships: [],
    },
  ],
};

const analysis = (fields: Record<string, unknown>) => ({
  providerId: "prov",
  providerFingerprint: "pf",
  diagnosticCodes: [],
  ...fields,
});

const POLICY = {
  id: "policy-1",
  version: "3",
  allowedPartial: [
    {
      providerId: "other",
      providerFingerprint: "pf",
      diagnosticCode: "C1",
      limitationClass: "elsewhere",
    },
    {
      providerId: "prov",
      providerFingerprint: "other-fp",
      diagnosticCode: "C1",
      limitationClass: "elsewhere",
    },
    {
      providerId: "prov",
      providerFingerprint: "pf",
      diagnosticCode: "C9",
      limitationClass: "elsewhere",
    },
    {
      providerId: "prov",
      providerFingerprint: "pf",
      diagnosticCode: "C1",
      limitationClass: "local",
    },
    { providerId: "prov", providerFingerprint: "pf", diagnosticCode: "C8" },
  ],
};

function preparedReview(files: Loose[] = defaultFiles()) {
  return {
    policy: POLICY,
    policyFingerprint: "policy-fp",
    evaluatorFingerprint: "evaluator-fp",
    providerSetFingerprint: "provider-fp",
    knowledgeFingerprint: "knowledge-fp",
    scopeFingerprint: "scope-fp",
    files,
    scopedRequirementIdsByPath: new Map([
      ["z.ts", ["REQ-b", "REQ-a"]],
      ["a.ts", ["REQ-missing"]],
    ]),
    baseEntities: new Map<string, Loose>([
      ["REQ-a", { fingerprint: "fa", artifactPath: ".kb/a.md" }],
      [
        "REQ-b",
        { fingerprint: "fb", artifactPath: ".kb/b.md", sourcePath: "src/b" },
      ],
      ["REQ-missing", { fingerprint: "fm", artifactPath: ".kb/m.md" }],
    ]),
    headEntities: new Map<string, Loose>([
      ["REQ-a", { fingerprint: "fa2", artifactPath: ".kb/a.md" }],
    ]),
    scopePayload: {},
  };
}

function defaultFiles(): Loose[] {
  return [
    {
      path: "z.ts",
      newHunkRanges: [{ start: 1, end: 2 }],
      analysisReviews: ["kept out"],
      before: {
        analysis: analysis({
          status: "unsupported",
          diagnosticCodes: ["b", "a"],
          obligation: { kind: "unsupported_review" },
        }),
      },
      after: {
        analysis: analysis({
          status: "partial",
          diagnosticCodes: ["C1", "C0"],
          obligation: {
            kind: "partial_review",
            ranges: [{ startLine: 3, endLine: 4 }],
          },
        }),
      },
    },
    {
      path: "m.ts",
      newHunkRanges: [],
      analysisReviews: null,
      before: { analysis: analysis({ obligation: { kind: "none" } }) },
      after: {
        analysis: analysis({
          status: "failed",
          obligation: { kind: "blocked" },
        }),
      },
    },
    {
      path: "a.ts",
      newHunkRanges: [],
      analysisReviews: [],
      before: null,
      after: {
        analysis: analysis({
          status: "unsupported",
          obligation: { kind: "unsupported_review" },
        }),
      },
    },
    { path: "n.ts", newHunkRanges: [], analysisReviews: [], after: {} },
  ];
}

type Fixture = ReturnType<typeof repository>;

function fakeSnapshot(repo: Fixture, overrides: Record<string, unknown> = {}) {
  const snapshot: Loose = {
    headCommit: repo.base,
    baseTree: repo.baseTree,
    headTree: repo.headTree,
    readGit: () => Buffer.from(""),
    readBlobs: () => new Map(),
    inventory: "INVENTORY",
    checks: 0,
    assertUnchanged() {
      snapshot.checks += 1;
    },
    ...overrides,
  };
  return snapshot;
}

function harness(
  repo: Fixture,
  options: {
    snapshot?: Loose;
    files?: Loose[];
    providerPrints?: string[];
    evaluatorPrints?: string[];
  } = {},
) {
  const snapshot = options.snapshot ?? fakeSnapshot(repo);
  const providerPrints = [...(options.providerPrints ?? ["provider-fp"])];
  const evaluatorPrints = [...(options.evaluatorPrints ?? ["evaluator-fp"])];
  const next = (values: string[]) =>
    values.length > 1 ? (values.shift() as string) : values[0];
  return {
    snapshot,
    staged: spy(snapshots, "captureStagedSnapshot").mockReturnValue(snapshot),
    diff: spy(snapshots, "captureDiffSnapshot").mockReturnValue(snapshot),
    config: spy(maintenance, "readSnapshotSourceConfig").mockReturnValue(
      "CONFIG",
    ),
    providerPrint: spy(
      maintenance,
      "fingerprintMaintenanceSourceSet",
    ).mockImplementation(() => next(providerPrints)),
    service: spy(
      maintenance,
      "createMaintenanceSourceAnalysisService",
    ).mockReturnValue("SERVICE"),
    analyze: spy(changes, "analyzeSourceChanges").mockResolvedValue(
      new Map([["z.ts", "ANALYSIS"]]),
    ),
    evaluatorPrint: spy(
      evaluator,
      "fingerprintImpactEvaluator",
    ).mockImplementation(() => next(evaluatorPrints)),
    prepare: spy(evaluator, "prepareImpactReview").mockReturnValue(
      preparedReview(options.files),
    ),
    knowledge: spy(knowledge, "readSnapshotKnowledge").mockImplementation(
      (_readGit: unknown, tree: string) =>
        ROWS[tree === repo.baseTree ? "tree-base" : "tree-head"],
    ),
    baseKnowledge: spy(
      knowledge,
      "readBaseSnapshotKnowledge",
    ).mockImplementation(
      (_readGit: unknown, tree: string) =>
        ROWS[tree === repo.baseTree ? "tree-base" : "tree-head"],
    ),
    obligation: spy(gate, "analysisObligation").mockImplementation(
      (_side: unknown, value: Loose) => value.obligation,
    ),
  };
}

const diffScope = (base: string, head: string) => ({
  scope: { kind: "diff" as const, baseCommit: base, headCommit: head },
});

async function prepare(repo: Fixture, input: Loose): Promise<Loose> {
  return executePrepareImpactReview(input, context(repo.root));
}

describe("executePrepareImpactReview", () => {
  test("prepares the compact authoring inputs of a staged change", async () => {
    const repo = repository();
    const calls = harness(repo);
    const result = await prepare(repo, { scope: { kind: "staged" } });
    expect(result.content).toStrictEqual([
      {
        type: "text",
        text: "Prepared the complete staged impact-review scope: 4 file(s), 4 listed from offset 0; every review decision remains unauthored.",
      },
    ]);
    const data = result.structuredContent;
    expect(data.snapshot).toStrictEqual({
      kind: "staged",
      baseCommit: repo.base,
      baseTree: repo.baseTree,
      headCommit: null,
      headTree: repo.headTree,
      headTreeSource: "index",
    });
    expect(calls.staged).toHaveBeenCalledWith(repo.root);
    expect(calls.diff).not.toHaveBeenCalled();
    expect(calls.config).toHaveBeenCalledWith(calls.snapshot, repo.baseTree);
    expect(calls.providerPrint).toHaveBeenCalledWith(repo.root, "CONFIG");
    expect(calls.providerPrint).toHaveBeenCalledTimes(2);
    expect(calls.evaluatorPrint).toHaveBeenCalledTimes(2);
    expect(calls.service).toHaveBeenCalledWith(repo.root, "CONFIG");
    expect(calls.analyze).toHaveBeenCalledWith("INVENTORY", "SERVICE");
    expect(calls.prepare).toHaveBeenCalledWith(calls.snapshot, {
      providerSetFingerprint: "provider-fp",
      evaluatorFingerprint: "evaluator-fp",
      analyses: new Map([["z.ts", "ANALYSIS"]]),
    });
    // Knowledge is read only for named paths.
    expect(calls.knowledge).not.toHaveBeenCalled();
    expect(calls.snapshot.checks).toBe(2);
    const { snapshot: _snapshot, ...stable } = data;
    expectGolden("impact-review-preparation", stable);
    expect(data.fileCount).toBe(4);
    expect(data.files.map((file: Loose) => file.path)).toEqual([
      "a.ts",
      "m.ts",
      "n.ts",
      "z.ts",
    ]);
    expect(data.requirements).toStrictEqual([
      {
        id: "REQ-a",
        before: {
          state: "present",
          entityFingerprint: "fa",
          artifactPath: ".kb/a.md",
        },
        after: {
          state: "present",
          entityFingerprint: "fa2",
          artifactPath: ".kb/a.md",
        },
      },
      {
        id: "REQ-b",
        before: {
          state: "present",
          entityFingerprint: "fb",
          artifactPath: ".kb/b.md",
        },
        after: { state: "absent", entityFingerprint: null, artifactPath: null },
      },
      {
        id: "REQ-missing",
        before: {
          state: "present",
          entityFingerprint: "fm",
          artifactPath: ".kb/m.md",
        },
        after: { state: "absent", entityFingerprint: null, artifactPath: null },
      },
    ]);
    expect(data).not.toHaveProperty("evidence");
    expect(data.authoring).toStrictEqual({
      operation: "kb_author_impact_review",
      recordPath: ".kibi/impact-review.json",
      authoredFields: [
        "files[].decision",
        "files[].analysisReviews",
        "reviewer.id",
        "reviewedAt",
      ],
      schema: {
        id: RECORD_SCHEMA.$id,
        skill: "kibi-commit-review",
        resource: "resources/impact-review.schema.json",
      },
      instructions: expect.stringContaining("kb_author_impact_review"),
    });
  });

  test("a later page carries only its own files' requirements and obligations", async () => {
    const repo = repository();
    harness(repo);
    const data = (await prepare(repo, { scope: { kind: "staged" }, offset: 3 }))
      .structuredContent;
    expect(data.fileCount).toBe(4);
    expect(data.files.map((file: Loose) => file.path)).toEqual(["z.ts"]);
    expect(data.requirements.map((row: Loose) => row.id)).toEqual([
      "REQ-a",
      "REQ-b",
    ]);
    expect(
      new Set(data.residualReviewObligations.map((row: Loose) => row.path)),
    ).toEqual(new Set(["z.ts"]));
    expect(data.files[0].pendingObligations).toBe(2);
  });

  test("named paths return complete evidence with requirement context", async () => {
    const repo = repository();
    const calls = harness(repo);
    const data = (
      await prepare(repo, {
        scope: { kind: "staged" },
        paths: ["z.ts", "a.ts", "z.ts"],
      })
    ).structuredContent;
    expect(calls.baseKnowledge.mock.calls).toEqual([
      [calls.snapshot.readGit, repo.baseTree, calls.snapshot.readBlobs],
    ]);
    expect(calls.knowledge.mock.calls).toEqual([
      [calls.snapshot.readGit, repo.headTree, calls.snapshot.readBlobs],
    ]);
    expect(data.files).toHaveLength(4);
    expect(data.evidence.map((row: Loose) => row.path)).toEqual([
      "a.ts",
      "z.ts",
    ]);
    const z = data.evidence[1];
    expect(Object.hasOwn(z, "analysisReviews")).toBe(false);
    expect(z.newHunkRanges).toEqual([{ start: 1, end: 2 }]);
    expectGolden("impact-review-named-evidence", z.requirements);
    expect(
      z.requirements.before.map((row: Loose) => Object.keys(row.entity)),
    ).toEqual([
      ["id", "title", "type", "zeta"],
      ["id", "title", "type"],
    ]);
    expect(
      Object.keys(z.requirements.before[0].relatedEntities[2].entity),
    ).toStrictEqual(["id", "title"]);
    await expect(
      prepare(repo, { scope: { kind: "staged" }, paths: ["q.ts", "r.ts"] }),
    ).rejects.toThrow("Not in the captured review inventory: q.ts, r.ts");
  });

  test("a path without scoped requirements has none in its evidence", async () => {
    const repo = repository();
    harness(repo);
    const data = (
      await prepare(repo, { scope: { kind: "staged" }, paths: ["m.ts"] })
    ).structuredContent;
    expect(data.evidence).toHaveLength(1);
    expect(data.evidence[0].path).toBe("m.ts");
    expect(data.evidence[0].requirements).toStrictEqual({
      before: [],
      after: [],
    });
  });

  test("an empty path list asks for no evidence", async () => {
    const repo = repository();
    harness(repo);
    const data = (await prepare(repo, { scope: { kind: "staged" }, paths: [] }))
      .structuredContent;
    expect(data).not.toHaveProperty("evidence");
  });

  test("a file may be named like a missing value", async () => {
    const repo = repository();
    harness(repo, {
      files: [
        {
          path: "undefined",
          newHunkRanges: [],
          analysisReviews: [],
          after: {
            analysis: analysis({
              status: "unsupported",
              obligation: { kind: "unsupported_review" },
            }),
          },
        },
      ],
    });
    const data = (await prepare(repo, { scope: { kind: "staged" } }))
      .structuredContent;
    expect(data.residualReviewObligations).toStrictEqual([
      {
        path: "undefined",
        side: "after",
        status: "unsupported",
        diagnosticCodes: [],
        kind: "unsupported_review",
        wholeFile: true,
        pending: true,
      },
    ]);
  });

  test("refuses a workspace outside Git, naming the operation", async () => {
    const outside = mkdtempSync(join(tmpdir(), "kibi-impact-nogit-"));
    roots.push(outside);
    await expect(
      executePrepareImpactReview(
        { scope: { kind: "staged" } },
        context(outside),
      ),
    ).rejects.toMatchObject({
      code: "GIT_REQUIRED",
      message: gitRequiredMessage("impact_review", "kb_prepare_impact_review"),
    });
  });

  test("keeps equal relationships and orders the rest", async () => {
    const repo = repository();
    harness(repo);
    const twice = rel("verified_by", "REQ-c", "REQ-a");
    const saved = ROWS["tree-base"][2].relationships;
    ROWS["tree-base"][2].relationships = [twice, twice];
    try {
      const data = (
        await prepare(repo, { scope: { kind: "staged" }, paths: ["z.ts"] })
      ).structuredContent;
      const edges = data.evidence[0].requirements.before[0].relationships;
      expect(
        edges.filter((edge: Loose) => edge.type === "verified_by"),
      ).toHaveLength(2);
    } finally {
      ROWS["tree-base"][2].relationships = saved;
    }
  });

  test("prepares an explicit diff of full commit ids", async () => {
    const repo = repository();
    const calls = harness(repo);
    const result = await prepare(repo, diffScope(repo.base, repo.head));
    expect(result.content[0].text).toBe(
      "Prepared the complete diff impact-review scope: 4 file(s), 4 listed from offset 0; every review decision remains unauthored.",
    );
    expect(result.structuredContent.snapshot).toStrictEqual({
      kind: "diff",
      baseCommit: repo.base,
      baseTree: repo.baseTree,
      headCommit: repo.head,
      headTree: repo.headTree,
      headTreeSource: "commit",
    });
    expect(calls.diff).toHaveBeenCalledWith(repo.root, repo.base, repo.head);
    expect(calls.staged).not.toHaveBeenCalled();
  });

  test("refuses diff ids that are not full lowercase object ids", async () => {
    const repo = repository();
    const calls = harness(repo);
    const message =
      "Diff scope requires full lowercase hexadecimal baseCommit and headCommit object IDs";
    for (const [base, head] of [
      [repo.base.slice(0, 39), repo.head],
      [repo.base, repo.head.toUpperCase()],
      [` ${repo.base}`, repo.head],
      [repo.base, `${repo.head}0`],
      [`${repo.base}a`, repo.head],
    ])
      await expect(
        prepare(repo, diffScope(base as string, head as string)),
      ).rejects.toThrow(message);
    expect(calls.diff).not.toHaveBeenCalled();
    const long = "a".repeat(64);
    await expect(prepare(repo, diffScope(long, long))).rejects.toThrow(
      /^Command failed: git rev-parse --verify --end-of-options a{64}\^\{commit\}/,
    );
  });

  test("refuses a diff whose identity moved", async () => {
    const repo = repository();
    const moved =
      "Selected diff commit or tree identity changed during impact review preparation";
    harness(repo);
    await expect(prepare(repo, diffScope(repo.tag, repo.head))).rejects.toThrow(
      moved,
    );
    await expect(
      prepare(repo, diffScope(repo.base, repo.headTag)),
    ).rejects.toThrow(moved);
    for (const overrides of [
      { headCommit: repo.head },
      { baseTree: repo.headTree },
      { headTree: repo.baseTree },
    ]) {
      const calls = harness(repo, { snapshot: fakeSnapshot(repo, overrides) });
      await expect(
        prepare(repo, diffScope(repo.base, repo.head)),
      ).rejects.toThrow(moved);
      expect(calls.analyze).not.toHaveBeenCalled();
    }
    for (const changeOn of [1, 2]) {
      const snapshot = fakeSnapshot(repo);
      snapshot.assertUnchanged = () => {
        snapshot.checks += 1;
        snapshot.headTree =
          snapshot.checks === changeOn ? repo.baseTree : repo.headTree;
      };
      harness(repo, { snapshot });
      await expect(
        prepare(repo, diffScope(repo.base, repo.head)),
      ).rejects.toThrow(moved);
    }
  });

  test("refuses a closure that changed while preparing", async () => {
    const repo = repository();
    const changed =
      "Trusted source-provider or impact-evaluator closure changed during impact review preparation";
    harness(repo, { providerPrints: ["provider-fp", "provider-2"] });
    await expect(prepare(repo, { scope: { kind: "staged" } })).rejects.toThrow(
      changed,
    );
    harness(repo, { evaluatorPrints: ["evaluator-fp", "evaluator-2"] });
    await expect(prepare(repo, { scope: { kind: "staged" } })).rejects.toThrow(
      changed,
    );
  });

  test("refuses a partial review the policy does not cover once", async () => {
    const repo = repository();
    const partial = (codes: string[]) => [
      {
        path: "p.ts",
        newHunkRanges: [],
        analysisReviews: [],
        after: {
          analysis: analysis({
            status: "partial",
            diagnosticCodes: codes,
            obligation: { kind: "partial_review", ranges: [] },
          }),
        },
      },
    ];
    for (const codes of [["C0"], ["C1", "C9"], ["C8"]]) {
      harness(repo, { files: partial(codes) });
      await expect(
        prepare(repo, { scope: { kind: "staged" } }),
      ).rejects.toThrow(
        "Partial review obligation is not covered by the trusted policy: p.ts (after)",
      );
    }
  });
});
