import { afterEach, describe, expect, test } from "bun:test";
import { rmSync } from "node:fs";
import path from "node:path";
import { materializePredicateCorpus } from "../fixtures/predicate-corpus";
import { materializeFixtureRun } from "../fixtures/private";
import type { HeldOutCellRecord } from "../real-workflow-types";
import { CodexRuntimeError, requireRuntime } from "../real-workflow-types";
import { createBaselineVariant, freezeCandidateVariant } from "../variants";
import { CANONICAL_SKILL_ROOT, temporaryRoot } from "./fixture-test-helpers";
import { RUN_ID, receipt } from "./held-out-evaluation-test-helpers";

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

const surface = {
  frontmatterHash: "a".repeat(64),
  resourcesHash: "b".repeat(64),
};

function variants(skill: "kibi-usage" | "kibi-decisions") {
  return [
    createBaselineVariant({ skill, body: "baseline-body", ...surface }),
    freezeCandidateVariant({
      skill,
      variant: "one-shot",
      body: "comparator-body",
      provenance: "codex-one-shot",
      ...surface,
    }),
    {
      ...freezeCandidateVariant({
        skill,
        variant: "skillopt",
        body: "candidate-body",
        provenance: "skillopt",
        sourceRequestHash: "c".repeat(64),
        ...surface,
      }),
      description: "A candidate description.",
    },
  ] as const;
}

function setup() {
  const root = temporaryRoot();
  roots.push(root);
  const fixtureRun = materializeFixtureRun({
    runRoot: path.join(root, "fixture-run"),
    canonicalSkillRoot: CANONICAL_SKILL_ROOT,
  });
  const corpus = materializePredicateCorpus({
    artifactRoot: path.join(root, "predicate-corpus"),
  });
  return { root, fixtureRun, corpus };
}

describe("held-out evaluation runs on the selected host", () => {
  test("a host without an OS sandbox stages no bwrap, and every cell is recorded", async () => {
    const { root, fixtureRun, corpus } = setup();
    const module = await import("../held-out-evaluation");
    const recorded: HeldOutCellRecord[] = [];
    const launched: Array<{
      variant: string;
      description: string | undefined;
      timeoutMs: number;
    }> = [];
    const result = await module.defaultEvaluateHeldOut({
      skill: "kibi-decisions",
      variants: variants("kibi-decisions"),
      runtime: {
        fixtureRunRoot: fixtureRun.roots.runRoot,
        codexExecutable: "/staged/opencode",
        bwrapExecutable: "unavailable:opencode-permission-rules",
        timeoutMs: 90_000,
      },
      sourceWorktree: process.cwd(),
      artifactRoot: path.join(root, "evaluation"),
      runId: RUN_ID,
      roots: corpus.roots,
      env: { KIBI_SKILLOPT_HOST: "opencode" },
      recordCell: async (cell) => {
        recorded.push(cell);
      },
      cellRunner: async (options) => {
        launched.push({
          variant: options.request.variant,
          description: options.candidate?.description,
          timeoutMs: options.timeoutMs,
        });
        return {
          receipt: receipt(options.request, true),
          artifactDirectory: "/tmp/held-out-cell",
          receiptPath: "/tmp/held-out-cell/episode-receipt.json",
        };
      },
    });
    expect(result.cellCount).toBe(
      module.heldOutCellPlan("kibi-decisions").total,
    );
    expect(recorded).toHaveLength(result.cellCount);
    expect(recorded[0]).toMatchObject({
      kind: "skill",
      receiptStatus: "completed",
      hardPass: true,
      receiptPath: "/tmp/held-out-cell/episode-receipt.json",
    });
    expect(new Set(launched.map((cell) => cell.timeoutMs))).toEqual(
      new Set([90_000]),
    );
    // Only the candidate arm carries the replacement description.
    expect(
      new Set(
        launched
          .filter((cell) => cell.description !== undefined)
          .map((cell) => cell.variant),
      ),
    ).toEqual(new Set(["skillopt"]));
  });

  test("a skill with no predicate cells is eligible once its skill cells pass the skill gate", async () => {
    const { root, fixtureRun, corpus } = setup();
    const module = await import("../held-out-evaluation");
    expect(module.heldOutCellPlan("kibi-decisions").predicate).toBe(0);
    const result = await module.defaultEvaluateHeldOut({
      skill: "kibi-decisions",
      variants: variants("kibi-decisions"),
      runtime: {
        fixtureRunRoot: fixtureRun.roots.runRoot,
        codexExecutable: "/staged/opencode",
        bwrapExecutable: "unavailable:opencode-permission-rules",
      },
      sourceWorktree: process.cwd(),
      artifactRoot: path.join(root, "evaluation"),
      runId: RUN_ID,
      roots: corpus.roots,
      env: { KIBI_SKILLOPT_HOST: "opencode" },
      cellRunner: async ({ request }) => ({
        receipt: receipt(request, request.variant === "skillopt"),
        artifactDirectory: "/tmp/held-out-cell",
        receiptPath: "/tmp/held-out-cell/episode-receipt.json",
      }),
    });
    expect(result.eligibility).toBe("eligible");
  });

  test("an explicit host overrides the environment's selection", async () => {
    const { root, fixtureRun, corpus } = setup();
    const module = await import("../held-out-evaluation");
    const result = await module.defaultEvaluateHeldOut({
      skill: "kibi-decisions",
      variants: variants("kibi-decisions"),
      runtime: {
        fixtureRunRoot: fixtureRun.roots.runRoot,
        codexExecutable: "/staged/claude",
        bwrapExecutable: "unavailable:claude-code-permission-rules",
      },
      sourceWorktree: process.cwd(),
      artifactRoot: path.join(root, "evaluation"),
      runId: RUN_ID,
      roots: corpus.roots,
      env: { KIBI_SKILLOPT_HOST: "codex" },
      host: "claude-code",
      cellRunner: async ({ request }) => ({
        receipt: receipt(request, false),
        artifactDirectory: "/tmp/held-out-cell",
        receiptPath: "/tmp/held-out-cell/episode-receipt.json",
      }),
    });
    expect(result.eligibility).toBe("HELD_OUT_MATRIX_INELIGIBLE");
  });

  test("Codex still needs a staged bwrap and refuses the no-sandbox marker", async () => {
    const { root, fixtureRun, corpus } = setup();
    const module = await import("../held-out-evaluation");
    await expect(
      module.defaultEvaluateHeldOut({
        skill: "kibi-decisions",
        variants: variants("kibi-decisions"),
        runtime: {
          fixtureRunRoot: fixtureRun.roots.runRoot,
          codexExecutable: "/staged/codex",
          bwrapExecutable: "unavailable:opencode-permission-rules",
        },
        sourceWorktree: process.cwd(),
        artifactRoot: path.join(root, "evaluation"),
        runId: RUN_ID,
        roots: corpus.roots,
        env: {},
      }),
    ).rejects.toThrow("codex_cell_runtime_invalid");
  });
});

describe("requireRuntime by sandbox kind", () => {
  const staged = { fixtureRunRoot: "/fixtures", codexExecutable: "/bin/host" };

  test("permission-rule hosts accept only the no-sandbox marker", () => {
    expect(
      requireRuntime(
        { ...staged, bwrapExecutable: "unavailable:opencode-permission-rules" },
        "permission-rules",
      ).codexExecutable,
    ).toBe("/bin/host");
    for (const bwrapExecutable of ["/staged/bwrap", "bwrap"]) {
      expect(() =>
        requireRuntime({ ...staged, bwrapExecutable }, "permission-rules"),
      ).toThrow(CodexRuntimeError);
    }
  });

  test("a host executable is always an absolute path", () => {
    expect(() =>
      requireRuntime(
        {
          fixtureRunRoot: "/fixtures",
          codexExecutable: "opencode",
          bwrapExecutable: "unavailable:opencode-permission-rules",
        },
        "permission-rules",
      ),
    ).toThrow("codex_cell_runtime_invalid");
  });

  test("bwrap hosts keep refusing a marker, a relative path and the system bwrap", () => {
    for (const bwrapExecutable of [
      "unavailable:x",
      "bwrap",
      "/usr/bin/bwrap",
    ]) {
      expect(() => requireRuntime({ ...staged, bwrapExecutable })).toThrow(
        "codex_cell_runtime_invalid",
      );
    }
    expect(
      requireRuntime({ ...staged, bwrapExecutable: "/staged/bwrap" })
        .bwrapExecutable,
    ).toBe("/staged/bwrap");
  });
});
