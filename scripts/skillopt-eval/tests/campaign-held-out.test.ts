import { describe, expect, test } from "bun:test";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  campaignCandidateHash,
  composeCampaignManifest,
  readPublicFeedback,
  replaceCampaignBodyAndDescription,
} from "../campaign-artifacts";
import { runHeldOutCampaign } from "../campaign-held-out";
import {
  type CampaignDependencies,
  defaultCampaignDependencies,
} from "../campaign-workflow";
import { heldOutCellPlan } from "../held-out-evaluation";
import { campaignSurface } from "../real-workflow";
import {
  candidateManifest,
  dependencies,
  gates,
  sourceSurface,
  tempArtifact,
} from "./fixtures/campaign-workflow-fixtures";

type HeldOutInput = Parameters<CampaignDependencies["evaluateHeldOut"]>[0];

/** Held-out dependencies that run no cell: two finished cells are recorded. */
function heldOutDependencies(
  options: Readonly<{
    cliVersion?: string;
    eligibility?: "eligible" | "HELD_OUT_MATRIX_INELIGIBLE";
    failEvaluation?: boolean;
  }> = {},
) {
  const base = dependencies();
  const seen: HeldOutInput[] = [];
  const deps: Partial<CampaignDependencies> = {
    ...base.deps,
    runPreflight: async () => {
      base.calls.push("preflight");
      return {
        ...gates(),
        codexVersion: options.cliVersion ?? "opencode 1.19.6",
      } as never;
    },
    materializeHeldOutFixtures: async ({ runRoot }) => {
      base.calls.push("materialize-held-out");
      return runRoot;
    },
    evaluateHeldOut: async (input) => {
      base.calls.push("evaluate-held-out");
      seen.push(input);
      if (options.failEvaluation) throw new Error("cell_infrastructure");
      for (const variant of ["baseline", "one-shot"]) {
        await input.recordCell?.({
          kind: "skill",
          taskId: "kibi-usage-intent-consult-held-out-1",
          family: "intent-consult",
          variant,
          episodeId: `episode-${variant}`,
          receiptStatus: "completed",
          hardPass: true,
          score: 90,
          receiptPath: `/artifacts/${variant}/episode-receipt.json`,
          artifactDirectory: `/artifacts/${variant}`,
        });
      }
      return options.eligibility === "HELD_OUT_MATRIX_INELIGIBLE"
        ? { eligibility: "HELD_OUT_MATRIX_INELIGIBLE", cellCount: 63 }
        : {
            eligibility: "eligible",
            cellCount: 63,
            productionAdoption: "external-verdict-required",
          };
    },
  };
  return { deps, calls: base.calls, seen };
}

const baseInput = (root: string, deps: Partial<CampaignDependencies>) => ({
  sourceRoot: process.cwd(),
  artifactRoot: root,
  skill: "kibi-usage" as const,
  manifest: candidateManifest(),
  maxTargetEpisodes: 63,
  allowPaid: true,
  env: {},
  host: "opencode" as const,
  dependencies: deps,
});

describe("held-out campaign on a selected host", () => {
  test("runs the matrix through the host's runtime and records the host, version and every cell", async () => {
    const output = await tempArtifact("held-out");
    const fake = heldOutDependencies();
    try {
      const run = await runHeldOutCampaign({
        ...baseInput(output.root, fake.deps),
        cellTimeoutMs: 120_000,
      });
      expect(run).toMatchObject({
        status: "complete",
        eligibility: "eligible",
        cellCount: 63,
        cellTimeoutMs: 120_000,
        host: { id: "opencode", cliVersion: "opencode 1.19.6" },
      });
      // Preparation (preflight, canary) precedes any held-out fixture.
      expect(fake.calls).toEqual([
        "source-clean",
        "fixture-readiness",
        "preflight",
        "source-clean",
        "canary",
        "source-clean",
        "materialize-held-out",
        "budget",
        "evaluate-held-out",
        "runtime-cleanup",
        "source-clean",
      ]);
      expect(fake.calls).not.toContain("materialize");
      const input = fake.seen[0];
      if (input === undefined) throw new Error("evaluation_not_called");
      expect(input.host).toBe("opencode");
      expect(input.runtime?.timeoutMs).toBe(120_000);
      expect(input.runtime?.bwrapExecutable).toBe("/tmp/bwrap");
      expect(input.variants.map((variant) => variant.variant)).toEqual([
        "baseline",
        "one-shot",
        "skillopt",
      ]);
      // With no comparator manifest the one-shot arm repeats the baseline.
      expect(input.variants[1]?.bodyHash).toBe(input.variants[0]?.bodyHash);
      expect(input.variants[2]?.bodyHash).toBe(run.candidateBodyHash);
      expect(input.runId).toBe(run.runId);

      const host = JSON.parse(
        await readFile(join(output.root, "held-out-host.json"), "utf8"),
      );
      expect(host.host).toEqual({
        id: "opencode",
        cliVersion: "opencode 1.19.6",
      });
      const cells = JSON.parse(
        await readFile(join(output.root, "held-out-cells.json"), "utf8"),
      );
      expect(cells.cells).toHaveLength(2);
      expect(cells.host.id).toBe("opencode");
      const summary = JSON.parse(
        await readFile(join(output.root, "held-out-run.json"), "utf8"),
      );
      expect(summary).toMatchObject({
        artifactType: "skillopt-held-out-run",
        comparator: "baseline",
        eligibility: "eligible",
      });
      const campaign = JSON.parse(
        await readFile(join(output.root, "campaign.json"), "utf8"),
      );
      expect(campaign).toMatchObject({
        command: "held-out",
        status: "complete",
        host: { id: "opencode", cliVersion: "opencode 1.19.6" },
      });
      // Nothing a revise step or a development command reads is written.
      const names = await readdir(output.root);
      expect(names).not.toContain("evaluation.json");
      expect(names).not.toContain("public-feedback.json");
      await expect(
        readPublicFeedback(join(output.root, "held-out-cells.json")),
      ).rejects.toThrow();
    } finally {
      await rm(output.parent, { recursive: true, force: true });
    }
  });

  test("a comparator manifest fills the one-shot arm and an ineligible matrix is reported", async () => {
    const output = await tempArtifact("held-out-comparator");
    const fake = heldOutDependencies({
      eligibility: "HELD_OUT_MATRIX_INELIGIBLE",
    });
    const comparator = composeCampaignManifest({
      skill: "kibi-usage",
      surface: sourceSurface,
      insertions: [
        {
          headingAnchor: "## Closeout",
          paragraph: "Read the final state before closing out.",
        },
      ],
      provenance: { kind: "host-composed", modelSource: "none" },
    });
    try {
      const run = await runHeldOutCampaign({
        ...baseInput(output.root, fake.deps),
        comparator,
      });
      expect(run.eligibility).toBe("HELD_OUT_MATRIX_INELIGIBLE");
      expect(run.comparatorBodyHash).toBe(comparator.frozenBodyHash);
      expect(run.comparatorBodyHash).not.toBe(run.baselineBodyHash);
      expect(run.cellTimeoutMs).toBe(300_000);
      expect(
        JSON.parse(
          await readFile(join(output.root, "held-out-run.json"), "utf8"),
        ).comparator,
      ).toBe("manifest");
    } finally {
      await rm(output.parent, { recursive: true, force: true });
    }
  });

  test("refuses bad options before any artifact is written", async () => {
    const output = await tempArtifact("held-out-options");
    const fake = heldOutDependencies();
    const input = baseInput(output.root, fake.deps);
    try {
      await expect(
        runHeldOutCampaign({ ...input, allowPaid: false }),
      ).rejects.toThrow("allow_paid_required");
      await expect(
        runHeldOutCampaign({ ...input, cellTimeoutMs: 0 }),
      ).rejects.toThrow("cell_timeout_invalid");
      await expect(
        runHeldOutCampaign({ ...input, maxTargetEpisodes: 62 }),
      ).rejects.toThrow("target_budget_insufficient_before_canary");
      await expect(
        runHeldOutCampaign({
          ...input,
          manifest: { ...candidateManifest(), skill: "kibi-decisions" },
        }),
      ).rejects.toThrow();
      await expect(
        runHeldOutCampaign({ ...input, comparator: input.manifest }),
      ).rejects.toThrow("candidate_equals_comparator");
      expect(fake.calls).toEqual([]);
      await expect(readdir(output.root)).rejects.toThrow();
    } finally {
      await rm(output.parent, { recursive: true, force: true });
    }
  });

  test("a described candidate carries its description into the candidate arm", async () => {
    const output = await tempArtifact("held-out-described");
    const fake = heldOutDependencies();
    try {
      const real = await campaignSurface(process.cwd(), "kibi-usage");
      const described = replaceCampaignBodyAndDescription({
        skill: "kibi-usage",
        surface: real,
        body: `${real.body}\n## Extra\nRead the final state twice.\n`,
        description: "Use when the task touches governed code.",
      });
      await runHeldOutCampaign({
        ...baseInput(output.root, { ...fake.deps, surface: campaignSurface }),
        manifest: described,
      });
      const candidate = fake.seen[0]?.variants[2];
      expect(candidate?.description).toBe(
        "Use when the task touches governed code.",
      );
      expect(fake.seen[0]?.variants[0]?.description).toBeUndefined();
      expect(candidate?.bodyHash).toBe(campaignCandidateHash(described));
    } finally {
      await rm(output.parent, { recursive: true, force: true });
    }
  });

  test("an unreadable host record stops the run instead of being replaced", async () => {
    const output = await tempArtifact("held-out-corrupt");
    const fake = heldOutDependencies();
    try {
      await mkdir(output.root, { recursive: true });
      await writeFile(join(output.root, "held-out-host.json"), "{not json");
      await expect(
        runHeldOutCampaign(baseInput(output.root, fake.deps)),
      ).rejects.toThrow();
      expect(fake.calls).not.toContain("evaluate-held-out");
    } finally {
      await rm(output.parent, { recursive: true, force: true });
    }
  });

  test("a failed run keeps its root bound to one host and CLI version", async () => {
    const output = await tempArtifact("held-out-host");
    const failing = heldOutDependencies({ failEvaluation: true });
    try {
      await expect(
        runHeldOutCampaign(baseInput(output.root, failing.deps)),
      ).rejects.toThrow("cell_infrastructure");
      expect(failing.calls).toContain("runtime-cleanup");
      const failed = JSON.parse(
        await readFile(join(output.root, "campaign.json"), "utf8"),
      );
      expect(failed).toMatchObject({
        command: "held-out",
        status: "failed",
        host: { id: "opencode", cliVersion: "opencode 1.19.6" },
        error: "cell_infrastructure",
      });

      // Another harness never joins the evidence, before any preflight.
      const other = heldOutDependencies();
      await expect(
        runHeldOutCampaign({
          ...baseInput(output.root, other.deps),
          host: "claude-code",
        }),
      ).rejects.toThrow("held_out_host_mismatch");
      expect(other.calls).toEqual([]);

      // Another CLI version of the same harness is refused before any cell.
      const upgraded = heldOutDependencies({ cliVersion: "opencode 1.20.0" });
      await expect(
        runHeldOutCampaign(baseInput(output.root, upgraded.deps)),
      ).rejects.toThrow("held_out_cli_version_mismatch");
      expect(upgraded.calls).not.toContain("materialize-held-out");
      expect(upgraded.calls).not.toContain("evaluate-held-out");

      // The same harness and version retries the same reservation.
      const retry = heldOutDependencies();
      const run = await runHeldOutCampaign(baseInput(output.root, retry.deps));
      expect(run.runId).toBe(failed.runId);
    } finally {
      await rm(output.parent, { recursive: true, force: true });
    }
  });

  test("a source or surface change during the run is refused", async () => {
    const output = await tempArtifact("held-out-drift");
    const fake = heldOutDependencies();
    let reads = 0;
    try {
      await expect(
        runHeldOutCampaign(
          baseInput(output.root, {
            ...fake.deps,
            surface: async () => {
              reads += 1;
              return reads > 3
                ? { ...sourceSurface, body: `${sourceSurface.body}drift\n` }
                : sourceSurface;
            },
          }),
        ),
      ).rejects.toThrow("source_or_surface_changed");
    } finally {
      await rm(output.parent, { recursive: true, force: true });
    }
    const dirty = await tempArtifact("held-out-dirty");
    let cleanChecks = 0;
    try {
      await expect(
        runHeldOutCampaign(
          baseInput(dirty.root, {
            ...fake.deps,
            sourceClean: async () => {
              cleanChecks += 1;
              return cleanChecks < 2;
            },
          }),
        ),
      ).rejects.toThrow("source_not_clean_before_canary");
    } finally {
      await rm(dirty.parent, { recursive: true, force: true });
    }
    const late = await tempArtifact("held-out-late-dirty");
    let seenEvaluation = false;
    try {
      await expect(
        runHeldOutCampaign(
          baseInput(late.root, {
            ...fake.deps,
            evaluateHeldOut: async (input) => {
              seenEvaluation = true;
              return fake.deps.evaluateHeldOut?.(input) as never;
            },
            sourceClean: async () => !seenEvaluation,
          }),
        ),
      ).rejects.toThrow("source_not_clean_after_held_out");
    } finally {
      await rm(late.parent, { recursive: true, force: true });
    }
  });
});

describe("held-out fixtures stay behind the held-out route", () => {
  test("the held-out materializer writes the skill's held-out tasks and nothing public", async () => {
    const output = await tempArtifact("held-out-fixtures");
    try {
      await mkdir(output.parent, { recursive: true });
      const root = await defaultCampaignDependencies.materializeHeldOutFixtures(
        {
          runRoot: join(output.parent, "held-out-fixtures"),
          sourceRoot: process.cwd(),
          skill: "kibi-decisions",
        },
      );
      const heldOut = await readdir(join(root, "held-out", "tasks"));
      expect(heldOut).toHaveLength(heldOutCellPlan("kibi-decisions").total / 3);
      expect(heldOut.every((id) => id.startsWith("kibi-decisions-"))).toBe(
        true,
      );
      expect(await readdir(join(root, "public"))).toEqual([
        "corpus-manifest.json",
      ]);
    } finally {
      await rm(output.parent, { recursive: true, force: true });
    }
  });

  test("the development materializer writes no held-out task", async () => {
    const output = await tempArtifact("dev-fixtures");
    try {
      const root = await defaultCampaignDependencies.materializeFixtures({
        runRoot: join(output.parent, "dev-fixtures"),
        sourceRoot: process.cwd(),
        skill: "kibi-decisions",
      });
      expect(await readdir(join(root, "held-out"))).toEqual([
        "corpus-manifest.json",
      ]);
    } finally {
      await rm(output.parent, { recursive: true, force: true });
    }
  });

  test("the cohort sizes the budget check relies on", () => {
    expect(heldOutCellPlan("kibi-usage")).toMatchObject({
      predicate: 36,
      skill: 27,
      total: 63,
    });
    expect(heldOutCellPlan("kibi-decisions")).toMatchObject({
      predicate: 0,
      total: 48,
    });
  });
});
