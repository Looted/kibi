import { afterEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import * as fc from "fast-check";

import {
  openPlanApplyJournalById,
  planApplyJournalId,
} from "../../src/operations/mutation/plan-apply-journal.js";
import { executeApplyPlan } from "../../src/operations/planning/apply-plan.js";
import {
  type CompilePlanV1,
  compilePlanHash,
} from "../../src/operations/planning/compile-intent.js";
import { nodeFilesystem } from "../../src/public/operations/node-ports.js";
import type {
  FilesystemPort,
  OperationContext,
  PrologQueryResult,
} from "../../src/public/operations/runtime-types.js";
import { branchStoreKey } from "../../src/utils/branch-store-locator.js";
import {
  createGitWorkspace,
  isolateKibiEnv,
  removeTempDir,
  restoreWorkspaceCwd,
} from "../helpers/in-process-workspace.js";
import { spawnSync } from "../helpers/isolated-env.js";
import { isWhatIfGoal, whatIfResult } from "../helpers/what-if.js";

const CLI_BIN = path.resolve(import.meta.dir, "..", "..", "dist", "cli.js");

function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

const roots: string[] = [];

afterEach(() => {
  restoreWorkspaceCwd();
  for (const root of roots.splice(0)) removeTempDir(root);
});

function runCli(cwd: string, args: readonly string[], input?: unknown) {
  return spawnSync(process.execPath, [CLI_BIN, ...args], {
    cwd,
    encoding: "utf8",
    ...(input === undefined ? {} : { input: JSON.stringify(input) }),
  });
}

function errno(code: string, message: string): NodeJS.ErrnoException {
  const err = new Error(`${code}: ${message}`) as NodeJS.ErrnoException;
  err.code = code;
  return err;
}

function buildCompilePlan(spec: {
  reqIds: readonly string[];
  existingDocBody: string | null;
  updatedDocBody: string;
  extraDocBody: string | null;
}): CompilePlanV1 {
  const sourceWrites: CompilePlanV1["sourceWrites"] = [
    {
      path: "docs/primary-spec.md",
      mode: "write",
      beforeHash:
        spec.existingDocBody === null ? null : sha256(spec.existingDocBody),
      afterHash: sha256(spec.updatedDocBody),
      body: spec.updatedDocBody,
    },
    ...(spec.extraDocBody === null
      ? []
      : [
          {
            path: "docs/secondary-spec.md",
            mode: "write" as const,
            beforeHash: null,
            afterHash: sha256(spec.extraDocBody),
            body: spec.extraDocBody,
          },
        ]),
  ];

  const body: Omit<CompilePlanV1, "planHash"> = {
    version: "kibi.compile-plan.v1",
    status: "ready",
    expected: {
      branch: "main",
      kbSnapshotId: "missing",
      workspaceSnapshot: "a".repeat(64),
      sourceHashes:
        spec.existingDocBody === null
          ? {}
          : { "docs/primary-spec.md": sha256(spec.existingDocBody) },
    },
    target: {
      mode: "create",
      requirementId: spec.reqIds[0] ?? "REQ-fault-1",
      selectionReason: "property-fault-injection",
    },
    discovery: { candidates: [], abstained: true },
    propositions: [],
    contradictionAnalysis: { outcome: "no_conflict", witnesses: [] },
    proposals: [],
    steps: spec.reqIds.map((id, idx) => ({
      type: "req",
      id,
      properties: {
        title: `Fault injection requirement ${idx + 1}`,
        status: "open",
        semantic_text: `Requirement ${id} holds atomically across failures.`,
      },
      relationships: [],
    })),
    sourceWrites,
    diagnostics: [],
  };
  return { ...body, planHash: compilePlanHash(body) };
}

function makeContext(
  workspaceRoot: string,
  overrides?: {
    fs?: FilesystemPort;
    failStoreAtUpsert?: number;
    onStoreFault?: () => void;
  },
): OperationContext {
  let upsertCall = 0;
  const prolog: OperationContext["prolog"] = {
    query: async (goal): Promise<PrologQueryResult> => {
      if (isWhatIfGoal(goal)) return whatIfResult();
      if (goal.includes("kb_commit_upsert")) {
        upsertCall += 1;
        if (
          overrides?.failStoreAtUpsert !== undefined &&
          upsertCall >= overrides.failStoreAtUpsert
        ) {
          overrides.onStoreFault?.();
          return {
            success: false,
            bindings: {},
            error: `injected_store_failure_at_${upsertCall}`,
          };
        }
        return { success: true, bindings: { ChangeKind: "created" } };
      }
      return { success: true, bindings: { Results: "[]" } };
    },
    queryStatusJson: async () => ({ success: true, bindings: {} }),
    nextSolution: async () => null,
    save: async () => ({ success: true, bindings: {} }),
  };

  return {
    workspaceRoot,
    signal: new AbortController().signal,
    clock: () => new Date("2026-12-20T00:00:00.000Z"),
    prolog,
    fs: overrides?.fs ?? nodeFilesystem,
    git: {
      workspaceSnapshot: async () => ({
        version: "kibi.workspace-snapshot.v2",
        hash: "a".repeat(64),
        dirty: false,
        fileCount: 1,
      }),
    },
    branchAttachment: {
      gitBranch: "main",
      kbBranch: "main",
      storePath: path.join(workspaceRoot, ".kb", "branches", "main"),
      kind: "exact",
      migrationRequired: false,
    },
  };
}

function findLeftoverTempFiles(root: string): string[] {
  const found: string[] = [];
  const walk = (dir: string): void => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === ".git") continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.kibi-(?:source|rollback|plan)-/.test(entry.name)) {
        found.push(path.relative(root, full));
      }
    }
  };
  walk(root);
  return found;
}

describe("executeApplyPlan step-wise fault injection and journal preservation", () => {
  test("injected EIO/ENOSPC/EACCES filesystem and store commit faults leave zero torn files and converge cleanly on retry", async () => {
    const faultSpecArb = fc.record({
      reqCount: fc.integer({ min: 1, max: 3 }),
      hasExistingPrimary: fc.boolean(),
      hasSecondaryDoc: fc.boolean(),
      primarySeed: fc.stringMatching(/^[A-Za-z0-9 ,._-]{4,30}$/),
      updatedSeed: fc.stringMatching(/^[A-Za-z0-9 ,._-]{4,30}$/),
      faultMode: fc.constantFrom("write", "rename", "store"),
      // Which write, rename or store upsert fails. An index past the last one
      // the apply performs injects nothing, and the apply must then succeed.
      faultAt: fc.integer({ min: 1, max: 8 }),
      faultCode: fc.constantFrom("EIO", "ENOSPC", "EACCES"),
    });

    await fc.assert(
      fc.asyncProperty(faultSpecArb, async (spec) => {
        const restoreEnv = isolateKibiEnv();
        try {
          const cwd = createGitWorkspace();
          roots.push(cwd);
          mkdirSync(path.join(cwd, ".kb"), { recursive: true });

          const existingBody = spec.hasExistingPrimary
            ? `# Primary before\n${spec.primarySeed}\n`
            : null;
          if (existingBody !== null) {
            mkdirSync(path.join(cwd, "docs"), { recursive: true });
            writeFileSync(
              path.join(cwd, "docs", "primary-spec.md"),
              existingBody,
            );
          }

          const updatedBody = `# Primary after\n${spec.updatedSeed}\n`;
          const extraBody = spec.hasSecondaryDoc
            ? `# Secondary after\n${spec.updatedSeed}\n`
            : null;
          const reqIds = Array.from(
            { length: spec.reqCount },
            (_, index) => `REQ-fault-${index + 1}`,
          );
          const plan = buildCompilePlan({
            reqIds,
            existingDocBody: existingBody,
            updatedDocBody: updatedBody,
            extraDocBody: extraBody,
          });

          let injected = false;
          let writeCount = 0;
          let renameCount = 0;
          const faultyFs: FilesystemPort = {
            ...nodeFilesystem,
            writeFile: async (target, content) => {
              writeCount += 1;
              if (spec.faultMode === "write" && writeCount === spec.faultAt) {
                injected = true;
                throw errno(spec.faultCode, "injected write fault");
              }
              await nodeFilesystem.writeFile(target, content);
            },
            rename: async (fromPath, toPath) => {
              renameCount += 1;
              if (spec.faultMode === "rename" && renameCount === spec.faultAt) {
                injected = true;
                throw errno(spec.faultCode, "injected rename fault");
              }
              if (nodeFilesystem.rename) {
                await nodeFilesystem.rename(fromPath, toPath);
              }
            },
          };

          const faultyContext = makeContext(cwd, {
            fs: spec.faultMode === "store" ? nodeFilesystem : faultyFs,
            ...(spec.faultMode === "store"
              ? {
                  failStoreAtUpsert: spec.faultAt,
                  onStoreFault: () => {
                    injected = true;
                  },
                }
              : {}),
          });

          const faulted = await executeApplyPlan(
            { plan, approvedPlanHash: plan.planHash },
            faultyContext,
          ).then(
            (result) => ({ result, error: undefined }),
            (error: unknown) => ({ result: undefined, error }),
          );
          if (!injected) {
            expect(faulted.result?.structuredContent.outcome).toBe("applied");
            return;
          }
          expect(faulted.error).toBeDefined();

          // Invariant 1: pre-existing files keep exact bytes; created files are absent.
          if (existingBody === null) {
            expect(existsSync(path.join(cwd, "docs", "primary-spec.md"))).toBe(
              false,
            );
          } else {
            expect(
              readFileSync(path.join(cwd, "docs", "primary-spec.md"), "utf8"),
            ).toBe(existingBody);
          }
          expect(existsSync(path.join(cwd, "docs", "secondary-spec.md"))).toBe(
            false,
          );
          for (const reqId of reqIds) {
            expect(
              existsSync(path.join(cwd, ".kb", "requirements", `${reqId}.md`)),
            ).toBe(false);
          }
          expect(findLeftoverTempFiles(cwd)).toEqual([]);

          // Invariant 2: retry with healthy ports converges cleanly to applied.
          const healthy = await executeApplyPlan(
            { plan, approvedPlanHash: plan.planHash },
            makeContext(cwd),
          );
          expect(healthy.structuredContent.outcome).toBe("applied");
          expect(
            readFileSync(path.join(cwd, "docs", "primary-spec.md"), "utf8"),
          ).toBe(updatedBody);
          if (extraBody !== null) {
            expect(
              readFileSync(path.join(cwd, "docs", "secondary-spec.md"), "utf8"),
            ).toBe(extraBody);
          }
          for (const reqId of reqIds) {
            expect(
              existsSync(path.join(cwd, ".kb", "requirements", `${reqId}.md`)),
            ).toBe(true);
          }
          expect(
            openPlanApplyJournalById(
              makeContext(cwd),
              planApplyJournalId(plan.planHash),
            ).journal.state,
          ).toBe("committed");
        } finally {
          restoreEnv();
        }
      }),
      { numRuns: 100 },
    );

    const cliDir = createGitWorkspace();
    roots.push(cliDir);
    expect(runCli(cliDir, ["init", "--level", "remember"]).status).toBe(0);
    try {
      const statusOut = JSON.parse(
        runCli(cliDir, ["status", "--input", "-"], {}).stdout,
      ) as { data: { snapshotId: string; proofSnapshot: string } };
      const basePlan = buildCompilePlan({
        reqIds: ["REQ-cli-route-apply"],
        existingDocBody: null,
        updatedDocBody: "# Route apply spec\n",
        extraDocBody: null,
      });
      const boundBody: Omit<CompilePlanV1, "planHash"> = {
        ...basePlan,
        expected: {
          branch: "main",
          kbSnapshotId: statusOut.data.snapshotId,
          workspaceSnapshot: statusOut.data.proofSnapshot,
          sourceHashes: {},
        },
      };
      const cliPlan: CompilePlanV1 = {
        ...boundBody,
        planHash: compilePlanHash(boundBody),
      };
      const applied = runCli(cliDir, ["apply-plan", "--input", "-"], {
        plan: cliPlan,
        approvedPlanHash: cliPlan.planHash,
      });
      expect(applied.status).toBe(0);
      expect(
        (JSON.parse(applied.stdout) as { data: { outcome: string } }).data
          .outcome,
      ).toBe("applied");
    } finally {
      runCli(cliDir, ["engine", "stop"]);
    }
  }, 180_000);

  test("corrupt or non-ENOENT unreadable plan journals fail closed without clobbering existing journal bytes", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.stringMatching(/^[A-Za-z0-9_-]{3,20}$/),
        fc.string({ minLength: 1, maxLength: 40 }),
        async (reqSuffix, garbagePrefix) => {
          const restoreEnv = isolateKibiEnv();
          try {
            const cwd = createGitWorkspace();
            roots.push(cwd);
            mkdirSync(path.join(cwd, ".kb"), { recursive: true });

            const plan = buildCompilePlan({
              reqIds: [`REQ-preserve-${reqSuffix}`],
              existingDocBody: null,
              updatedDocBody: `# Spec ${reqSuffix}\n`,
              extraDocBody: null,
            });
            const journalId = planApplyJournalId(plan.planHash);
            const journalDir = path.join(
              cwd,
              ".kb",
              "recovery",
              "plan-apply",
              branchStoreKey("main"),
            );
            mkdirSync(journalDir, { recursive: true });
            const journalPath = path.join(journalDir, `${journalId}.json`);
            const plantedBytes = `{not-valid-json:${garbagePrefix}`;
            writeFileSync(journalPath, plantedBytes, "utf8");

            expect(() =>
              openPlanApplyJournalById(makeContext(cwd), journalId),
            ).toThrow(/cannot be recovered/);
            await expect(
              executeApplyPlan(
                { plan, approvedPlanHash: plan.planHash },
                makeContext(cwd),
              ),
            ).rejects.toThrow(/cannot be recovered/);

            // Existing corrupt/unreadable journal bytes are never overwritten.
            expect(readFileSync(journalPath, "utf8")).toBe(plantedBytes);
          } finally {
            restoreEnv();
          }
        },
      ),
      { numRuns: 20 },
    );

    const cliDir = createGitWorkspace();
    roots.push(cliDir);
    expect(runCli(cliDir, ["init", "--level", "remember"]).status).toBe(0);
    try {
      const statusOut = JSON.parse(
        runCli(cliDir, ["status", "--input", "-"], {}).stdout,
      ) as { data: { snapshotId: string; proofSnapshot: string } };
      const basePlan = buildCompilePlan({
        reqIds: ["REQ-cli-corrupt-journal"],
        existingDocBody: null,
        updatedDocBody: "# Corrupt journal spec\n",
        extraDocBody: null,
      });
      const boundBody: Omit<CompilePlanV1, "planHash"> = {
        ...basePlan,
        expected: {
          branch: "main",
          kbSnapshotId: statusOut.data.snapshotId,
          workspaceSnapshot: statusOut.data.proofSnapshot,
          sourceHashes: {},
        },
      };
      const cliPlan: CompilePlanV1 = {
        ...boundBody,
        planHash: compilePlanHash(boundBody),
      };
      const journalDir = path.join(
        cliDir,
        ".kb/recovery/plan-apply",
        branchStoreKey("main"),
      );
      mkdirSync(journalDir, { recursive: true });
      const journalPath = path.join(
        journalDir,
        `${planApplyJournalId(cliPlan.planHash)}.json`,
      );
      const plantedBytes = "{corrupt-cli-journal-do-not-clobber";
      writeFileSync(journalPath, plantedBytes, "utf8");
      const refused = runCli(cliDir, ["apply-plan", "--input", "-"], {
        plan: cliPlan,
        approvedPlanHash: cliPlan.planHash,
      });
      expect(refused.status).not.toBe(0);
      expect(`${refused.stdout}\n${refused.stderr}`).toMatch(
        /cannot be recovered/,
      );
      expect(readFileSync(journalPath, "utf8")).toBe(plantedBytes);
    } finally {
      runCli(cliDir, ["engine", "stop"]);
    }
  }, 60_000);
});
