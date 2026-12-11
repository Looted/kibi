import { describe, expect, spyOn, test } from "bun:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { campaignMain } from "../campaign";
import { composeCampaignManifest, sha256Text } from "../campaign-artifacts";
import { buildSkillCatalog } from "../catalog";
import { surface } from "../real-workflow";
import {
  actualCandidateManifest,
  defaultCellDependencies,
  dependencies,
  gates,
  splitAwareTasks,
} from "./fixtures/campaign-workflow-fixtures";

describe("campaign CLI", () => {
  test("an unknown command prints the usage", async () => {
    const stderr: string[] = [];
    const err = spyOn(process.stderr, "write").mockImplementation(((
      text: string,
    ) => {
      stderr.push(text);
      return true;
    }) as never);
    try {
      expect(await campaignMain(["bogus"])).toBe(2);
    } finally {
      err.mockRestore();
    }
    expect(stderr.join("")).toContain(
      "Usage: campaign.ts <revise|compose|evaluate|confirm|held-out|package>",
    );
  });

  test("requires an artifact root and paid acknowledgement for paid commands", async () => {
    expect(await campaignMain(["evaluate", "--skill", "kibi-usage"])).toBe(2);

    const parent = await mkdtemp(join(tmpdir(), "campaign-cli-gate-"));
    try {
      const current = await surface(process.cwd(), "kibi-usage");
      const heading = current.body.match(/^ {0,3}#{1,6}[ \t]+\S.*$/m)?.[0];
      if (heading === undefined)
        throw new Error("test baseline heading missing");
      const manifest = composeCampaignManifest({
        skill: "kibi-usage",
        surface: current,
        insertions: [
          {
            headingAnchor: heading,
            paragraph:
              "Search the supplied target and read back the exact result.",
          },
        ],
        provenance: { kind: "host-composed", modelSource: "none" },
      });
      const manifestPath = join(parent, "candidate.json");
      await writeFile(manifestPath, `${JSON.stringify(manifest)}\n`, "utf8");
      expect(
        await campaignMain([
          "evaluate",
          "--artifact-root",
          join(parent, "artifacts"),
          "--skill",
          "kibi-usage",
          "--candidate-manifest",
          manifestPath,
          "--max-target-episodes",
          "8",
          "--repeats",
          "1",
        ]),
      ).toBe(1);
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  test("runs offline compose through the public command shape", async () => {
    const parent = await mkdtemp(join(tmpdir(), "campaign-cli-compose-"));
    try {
      const insertionPath = join(parent, "insertion.json");
      const current = await surface(process.cwd(), "kibi-usage");
      const heading = current.body.match(/^ {0,3}#{1,6}[ \t]+\S.*$/m)?.[0];
      if (heading === undefined)
        throw new Error("test baseline heading missing");
      await writeFile(
        insertionPath,
        JSON.stringify({
          headingAnchor: heading,
          paragraph:
            "Search the supplied target and read back the exact result.",
        }),
        "utf8",
      );
      const artifactRoot = join(parent, "artifacts");
      expect(
        await campaignMain([
          "compose",
          "--artifact-root",
          artifactRoot,
          "--skill",
          "kibi-usage",
          "--insertion-file",
          insertionPath,
        ]),
      ).toBe(0);
      expect(
        JSON.parse(await readFile(join(artifactRoot, "manifest.json"), "utf8"))
          .artifactType,
      ).toBe("skillopt-campaign-manifest");
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  test("composes a full body and rejects mixing revision modes", async () => {
    const parent = await mkdtemp(join(tmpdir(), "campaign-cli-body-"));
    try {
      const bodyPath = join(parent, "body.md");
      const body =
        "## New workflow\nReview sources before approving their plan.\n";
      await writeFile(bodyPath, body);
      const artifactRoot = join(parent, "artifacts");
      const args = [
        "compose",
        "--artifact-root",
        artifactRoot,
        "--skill",
        "kibi-bootstrap",
        "--body-file",
        bodyPath,
      ];
      expect(
        await campaignMain([...args, "--insertion-file", "unused.json"]),
      ).toBe(2);
      expect(await campaignMain(args)).toBe(0);
      const manifest = JSON.parse(
        await readFile(join(artifactRoot, "manifest.json"), "utf8"),
      );
      expect(manifest.revisionMode).toBe("body-replacement");
      expect(manifest.frozenBody).toBe(body);
      expect(manifest.provenance.kind).toBe("host-composed");
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  test("composes a body-and-description revision only together with a body file", async () => {
    const parent = await mkdtemp(join(tmpdir(), "campaign-cli-description-"));
    const stdout = spyOn(process.stdout, "write");
    try {
      const current = await surface(process.cwd(), "kibi-bootstrap");
      const bodyPath = join(parent, "body.md");
      const descriptionPath = join(parent, "description.txt");
      const description =
        "Use first when a repository has no Kibi store: bootstrap it from sources.";
      await writeFile(bodyPath, current.body);
      await writeFile(descriptionPath, `${description}\n`);
      const artifactRoot = join(parent, "artifacts");
      expect(
        await campaignMain([
          "compose",
          "--artifact-root",
          join(parent, "unpaired"),
          "--skill",
          "kibi-bootstrap",
          "--description-file",
          descriptionPath,
        ]),
      ).toBe(2);
      stdout.mockClear();
      expect(
        await campaignMain([
          "compose",
          "--artifact-root",
          artifactRoot,
          "--skill",
          "kibi-bootstrap",
          "--body-file",
          bodyPath,
          "--description-file",
          descriptionPath,
        ]),
      ).toBe(0);
      const manifest = JSON.parse(
        await readFile(join(artifactRoot, "manifest.json"), "utf8"),
      );
      expect(manifest).toMatchObject({
        schemaVersion: "1.2.0",
        revisionMode: "body-and-description-replacement",
        frozenBody: current.body,
        frozenDescription: description,
        frozenDescriptionHash: sha256Text(description),
      });
      const output = JSON.parse(String(stdout.mock.calls.at(-1)?.[0]));
      expect(output).toMatchObject({
        status: "complete",
        frozenBodyHash: sha256Text(current.body),
        frozenDescriptionHash: sha256Text(description),
      });

      await writeFile(descriptionPath, "First line.\nversion: 9.9.9\n");
      expect(
        await campaignMain([
          "compose",
          "--artifact-root",
          join(parent, "multiline"),
          "--skill",
          "kibi-bootstrap",
          "--body-file",
          bodyPath,
          "--description-file",
          descriptionPath,
        ]),
      ).toBe(1);
    } finally {
      stdout.mockRestore();
      await rm(parent, { recursive: true, force: true });
    }
  });

  test("rejects an assembled multi-skill manifest as a package candidate", async () => {
    const parent = await mkdtemp(join(tmpdir(), "campaign-cli-package-"));
    try {
      const manifestPath = join(parent, "assembled.json");
      await writeFile(
        manifestPath,
        JSON.stringify({ artifactType: "skillopt-bundle-manifest" }),
        "utf8",
      );
      expect(
        await campaignMain([
          "package",
          "--artifact-root",
          join(parent, "artifacts"),
          "--candidate-manifest",
          manifestPath,
        ]),
      ).toBe(1);
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  test("refuses revise and unknown hosts before any paid preparation", async () => {
    const saved = process.env.KIBI_SKILLOPT_HOST;
    try {
      process.env.KIBI_SKILLOPT_HOST = "claude-code";
      expect(
        await campaignMain([
          "revise",
          "--artifact-root",
          "/nonexistent/skillopt",
          "--skill",
          "kibi-usage",
          "--allow-paid",
        ]),
      ).toBe(2);
      process.env.KIBI_SKILLOPT_HOST = "other";
      expect(
        await campaignMain([
          "evaluate",
          "--artifact-root",
          "/nonexistent/skillopt",
          "--skill",
          "kibi-usage",
        ]),
      ).toBe(2);
    } finally {
      if (saved === undefined)
        Reflect.deleteProperty(process.env, "KIBI_SKILLOPT_HOST");
      else process.env.KIBI_SKILLOPT_HOST = saved;
    }
  });
});

describe("campaign cohort and timeout options", () => {
  async function run(
    args: string[],
    deps?: Parameters<typeof campaignMain>[1],
  ) {
    const stdout: string[] = [];
    const stderr: string[] = [];
    const out = spyOn(process.stdout, "write").mockImplementation(((
      text: string,
    ) => {
      stdout.push(text);
      return true;
    }) as never);
    const err = spyOn(process.stderr, "write").mockImplementation(((
      text: string,
    ) => {
      stderr.push(text);
      return true;
    }) as never);
    try {
      return {
        code: await campaignMain(args, deps),
        stdout: stdout.join(""),
        stderr: stderr.join(""),
      };
    } finally {
      out.mockRestore();
      err.mockRestore();
    }
  }

  test("refuses malformed and misplaced options with a usage error", async () => {
    const common = ["--artifact-root", "/tmp/never-used"];
    const cases: [string[], string][] = [
      [
        ["evaluate", ...common, "--cell-timeout-ms", "0"],
        "--cell-timeout-ms must be an integer from 1 to 3600000",
      ],
      [
        ["confirm", ...common, "--cell-timeout-ms", "3600001"],
        "--cell-timeout-ms must be an integer from 1 to 3600000",
      ],
      [
        ["evaluate", ...common, "--split", "held-out"],
        "--split must be development or train",
      ],
      [
        ["evaluate", ...common, "--family", ""],
        "--family requires a family name",
      ],
      [
        ["compose", ...common, "--cell-timeout-ms", "1000"],
        "--cell-timeout-ms applies to evaluate, confirm and held-out only",
      ],
      [
        ["confirm", ...common, "--split", "train"],
        "--split and --family apply to evaluate only",
      ],
      [
        ["package", ...common, "--family", "discovery-exact-lookup"],
        "--split and --family apply to evaluate only",
      ],
      [
        ["held-out", ...common, "--split", "held-out"],
        "--split and --family apply to evaluate only",
      ],
      [
        ["evaluate", ...common, "--one-shot-manifest", "one-shot.json"],
        "--one-shot-manifest applies to held-out only",
      ],
      [
        ["held-out", ...common, "--repeats", "1"],
        "--repeats and --noise-floor do not apply to held-out",
      ],
      [
        ["held-out", ...common, "--noise-floor", "floor.json"],
        "--repeats and --noise-floor do not apply to held-out",
      ],
      [
        ["held-out", ...common, "--cell-timeout-ms", "0"],
        "--cell-timeout-ms must be an integer from 1 to 3600000",
      ],
    ];
    for (const [args, message] of cases) {
      const result = await run(args);
      expect(result.code).toBe(2);
      expect(result.stderr).toContain(message);
    }
  });

  test("evaluate on a chosen split, family and limit reports them, and confirm checks the limit", async () => {
    const parent = await mkdtemp(join(tmpdir(), "campaign-cli-cohort-"));
    try {
      const manifest = await actualCandidateManifest();
      const manifestPath = join(parent, "candidate.json");
      await writeFile(manifestPath, `${JSON.stringify(manifest)}\n`, "utf8");
      const fake = dependencies();
      const deps = {
        ...defaultCellDependencies(fake.deps, { surface }),
        developmentTasks: splitAwareTasks,
      };
      const family = buildSkillCatalog("kibi-usage").find(
        (task) => task.split === "train",
      )?.family as string;
      const evaluated = await run(
        [
          "evaluate",
          "--artifact-root",
          join(parent, "evaluation"),
          "--skill",
          "kibi-usage",
          "--candidate-manifest",
          manifestPath,
          "--max-target-episodes",
          "60",
          "--repeats",
          "1",
          "--allow-paid",
          "--split",
          "train",
          "--family",
          family,
          "--cell-timeout-ms",
          "600000",
        ],
        deps,
      );
      expect(evaluated.stderr).toBe("");
      expect(evaluated.code).toBe(0);
      expect(JSON.parse(evaluated.stdout)).toMatchObject({
        split: "train",
        families: [family],
        cellTimeoutMs: 600_000,
      });
      // A train-split evaluation is never confirmable.
      const confirmed = await run(
        [
          "confirm",
          "--artifact-root",
          join(parent, "confirm"),
          "--previous-evaluation",
          join(parent, "evaluation", "evaluation.json"),
          "--max-target-episodes",
          "60",
          "--repeats",
          "1",
          "--allow-paid",
        ],
        deps,
      );
      expect(confirmed.code).toBe(1);
      expect(confirmed.stderr).toContain("confirmation_cohort_not_development");
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  test("confirm passes its limit through and defaults to the previous one", async () => {
    const parent = await mkdtemp(join(tmpdir(), "campaign-cli-confirm-"));
    try {
      const manifest = await actualCandidateManifest();
      const manifestPath = join(parent, "candidate.json");
      await writeFile(manifestPath, `${JSON.stringify(manifest)}\n`, "utf8");
      const fake = dependencies();
      const deps = {
        ...defaultCellDependencies(fake.deps, { surface }),
        developmentTasks: splitAwareTasks,
      };
      const evaluated = await run(
        [
          "evaluate",
          "--artifact-root",
          join(parent, "evaluation"),
          "--skill",
          "kibi-usage",
          "--candidate-manifest",
          manifestPath,
          "--max-target-episodes",
          "24",
          "--repeats",
          "1",
          "--allow-paid",
          "--cell-timeout-ms",
          "600000",
        ],
        deps,
      );
      expect(evaluated.code).toBe(0);
      const confirmArgs = (name: string, extra: string[]) => [
        "confirm",
        "--artifact-root",
        join(parent, name),
        "--previous-evaluation",
        join(parent, "evaluation", "evaluation.json"),
        "--max-target-episodes",
        "24",
        "--repeats",
        "1",
        "--allow-paid",
        ...extra,
      ];
      const mismatch = await run(
        confirmArgs("mismatch", ["--cell-timeout-ms", "300000"]),
        deps,
      );
      expect(mismatch.code).toBe(1);
      expect(mismatch.stderr).toContain("confirmation_cell_timeout_mismatch");
      const confirmed = await run(
        confirmArgs("matching", ["--cell-timeout-ms", "600000"]),
        deps,
      );
      expect(confirmed.code).toBe(0);
      expect(JSON.parse(confirmed.stdout)).toMatchObject({
        split: "development",
        cellTimeoutMs: 600_000,
      });
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });
  test("held-out takes exactly one candidate manifest and reports the host and verdict", async () => {
    const parent = await mkdtemp(join(tmpdir(), "campaign-cli-held-out-"));
    try {
      const manifest = await actualCandidateManifest();
      const manifestPath = join(parent, "candidate.json");
      await writeFile(manifestPath, `${JSON.stringify(manifest)}\n`, "utf8");
      const common = [
        "--artifact-root",
        join(parent, "held-out"),
        "--skill",
        "kibi-usage",
        "--max-target-episodes",
        "63",
        "--allow-paid",
      ];
      const two = await run([
        "held-out",
        ...common,
        "--candidate-manifest",
        manifestPath,
        "--candidate-manifest",
        manifestPath,
      ]);
      expect(two.code).toBe(2);
      expect(two.stderr).toContain(
        "held-out takes exactly one --candidate-manifest",
      );

      const fake = dependencies();
      const evaluated: unknown[] = [];
      const deps = {
        ...fake.deps,
        surface,
        runPreflight: async () =>
          ({ ...gates(), codexVersion: "opencode 1.19.6" }) as never,
        materializeHeldOutFixtures: async ({ runRoot }: { runRoot: string }) =>
          runRoot,
        evaluateHeldOut: async (input: { host?: string }) => {
          evaluated.push(input.host);
          return {
            eligibility: "HELD_OUT_MATRIX_INELIGIBLE" as const,
            cellCount: 63,
          };
        },
      };
      const ineligible = await run(
        [
          "held-out",
          ...common,
          "--host",
          "opencode",
          "--candidate-manifest",
          manifestPath,
          "--cell-timeout-ms",
          "120000",
        ],
        deps,
      );
      expect(ineligible.stderr).toBe("");
      expect(ineligible.code).toBe(1);
      expect(JSON.parse(ineligible.stdout)).toMatchObject({
        command: "held-out",
        status: "complete",
        host: { id: "opencode", cliVersion: "opencode 1.19.6" },
        eligibility: "HELD_OUT_MATRIX_INELIGIBLE",
        cellCount: 63,
        cellTimeoutMs: 120_000,
      });
      expect(evaluated).toEqual(["opencode"]);

      // A comparator manifest is read from its own flag; an eligible matrix
      // exits 0, and the candidate may not stand in as its own comparator.
      const comparatorPath = join(parent, "comparator.json");
      await writeFile(
        comparatorPath,
        `${JSON.stringify(
          composeCampaignManifest({
            skill: "kibi-usage",
            surface: await surface(process.cwd(), "kibi-usage"),
            insertions: [
              {
                headingAnchor: "## Interface Selection",
                paragraph: "Name the interface before the first call.",
              },
            ],
            provenance: { kind: "host-composed", modelSource: "none" },
          }),
        )}\n`,
        "utf8",
      );
      const withComparator = (root: string, one: string) => [
        "held-out",
        "--artifact-root",
        join(parent, root),
        "--skill",
        "kibi-usage",
        "--max-target-episodes",
        "63",
        "--allow-paid",
        "--host",
        "opencode",
        "--candidate-manifest",
        manifestPath,
        "--one-shot-manifest",
        one,
      ];
      const eligible = await run(withComparator("eligible", comparatorPath), {
        ...deps,
        evaluateHeldOut: async () => ({
          eligibility: "eligible" as const,
          cellCount: 63,
          productionAdoption: "external-verdict-required" as const,
        }),
      });
      expect(eligible.stderr).toBe("");
      expect(eligible.code).toBe(0);
      expect(JSON.parse(eligible.stdout).eligibility).toBe("eligible");
      const self = await run(withComparator("self", manifestPath), deps);
      expect(self.code).toBe(1);
      expect(self.stderr).toContain("candidate_equals_comparator");
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });
});
