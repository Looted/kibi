import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");

type Step = {
  name?: string;
  if?: string;
  uses?: string;
  run?: string;
  env?: Record<string, string>;
  with?: Record<string, string | number>;
};
type Job = {
  needs?: string[];
  if?: string;
  "timeout-minutes"?: number;
  env?: Record<string, string>;
  steps: Step[];
};
const ci = Bun.YAML.parse(
  readFileSync(path.join(ROOT, ".github/workflows/ci.yml"), "utf8"),
) as {
  on: { pull_request: { branches: string[] } };
  jobs: Record<string, Job>;
};
const job = ci.jobs["ci-staged-mutation"] as Job;
const JUDGE = "${{ env.JUDGE_RANGE == 'true' }}";

describe("the ci-staged-mutation job", () => {
  test("is a required check on pull requests into develop", () => {
    expect(ci.on.pull_request.branches).toContain("develop");
    expect(ci.jobs["ci-required"]?.needs).toContain("ci-staged-mutation");
  });

  test("starts like the other test jobs, after the reuse decision and the bundled Prolog", () => {
    expect(job.needs).toEqual(["reuse", "swipl-bundle"]);
    expect(job.if).toBe(ci.jobs["ci-change-gate"]?.if);
  });

  test("judges only pull requests into develop, and every other event passes without running", () => {
    expect(job.env?.JUDGE_RANGE).toBe(
      "${{ github.event_name == 'pull_request' && github.base_ref == 'develop' && 'true' || 'false' }}",
    );
    // ci-required counts a skipped job as a failure, so the job itself runs
    // on every event and only its steps are conditional.
    expect(job.if).not.toContain("JUDGE_RANGE");
    for (const step of job.steps) {
      expect(step.if).toBe(JUDGE);
    }
  });

  test("checks out the full history so the merge base with the base branch exists", () => {
    const checkout = job.steps.find((step) =>
      step.uses?.startsWith("actions/checkout@"),
    );
    expect(checkout?.with?.["fetch-depth"]).toBe(0);
  });

  test("prepares what the lanes' mapped tests need: dependencies, the bundled Prolog and a build", () => {
    const text = job.steps.map(
      (step) => `${step.uses ?? ""}\n${step.run ?? ""}`,
    );
    const at = (needle: string) =>
      text.findIndex((entry) => entry.includes(needle));
    expect(at("bun install --frozen-lockfile")).toBeGreaterThan(-1);
    expect(at("tools/skillopt")).toBeGreaterThan(-1);
    expect(at("./.github/actions/use-bundled-swipl")).toBeGreaterThan(
      at("bun install --frozen-lockfile"),
    );
    expect(at("bun run build")).toBeGreaterThan(
      at("./.github/actions/use-bundled-swipl"),
    );
    expect(at("scripts/staged-mutation.ts")).toBeGreaterThan(
      at("bun run build"),
    );
  });

  test("runs the commit-time check against the merge base with the base branch across 8 shards, never opting out", () => {
    expect(
      (job as { strategy?: { matrix?: { shard?: number[] } } }).strategy?.matrix
        ?.shard,
    ).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    const run = job.steps.at(-1);
    expect(run?.env?.BASE_REF).toBe("${{ github.base_ref }}");
    const lines = String(run?.run).trim().split("\n");
    expect(lines).toEqual([
      'git fetch --no-tags origin "+refs/heads/${BASE_REF}:refs/remotes/origin/${BASE_REF}"',
      'bun scripts/staged-mutation.ts --base "origin/${BASE_REF}" --shard "${{ matrix.shard }}/8"',
    ]);
    for (const env of [job.env, run?.env]) {
      expect(env).not.toHaveProperty("KIBI_STAGED_MUTATION");
    }
  });

  test("caps Stryker's workers and the run inside the job's own timeout", () => {
    expect(job.env?.KIBI_STAGED_MUTATION_CONCURRENCY).toBe("4");
    const cap = Number(job.env?.KIBI_STAGED_MUTATION_TIMEOUT);
    expect(cap).toBeGreaterThan(0);
    // The setup (install, build, bundled Prolog) takes the rest.
    expect((job["timeout-minutes"] ?? 0) * 60).toBeGreaterThan(cap + 600);
  });
});
