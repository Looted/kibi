import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");

type Job = {
  name?: string;
  if?: string;
  needs?: string[];
  uses?: string;
  steps?: Array<{
    name?: string;
    if?: string;
    env?: Record<string, string>;
    run?: string;
  }>;
};
type Workflow = {
  concurrency?: { group?: string; "cancel-in-progress"?: unknown };
  on?: Record<string, unknown>;
  jobs: Record<string, Job>;
};

function workflow(name: string): Workflow {
  return Bun.YAML.parse(
    readFileSync(join(ROOT, ".github", "workflows", name), "utf8"),
  ) as Workflow;
}

describe("one required check per workflow", () => {
  for (const [file, aggregate, exempt] of [
    ["ci.yml", "ci-required", []],
    ["proof.yml", "proof-required", []],
  ] as const) {
    test(`${aggregate} needs every other ${file} job and passes only when all succeed`, () => {
      const jobs = workflow(file).jobs;
      const job = jobs[aggregate];
      expect(job?.name).toBe(aggregate);
      // It must report even when a needed job fails or is skipped, or a
      // ruleset requiring it would wait forever instead of failing.
      expect(job?.if).toContain("always()");
      const others = Object.keys(jobs).filter(
        (id) => id !== aggregate && !(exempt as readonly string[]).includes(id),
      );
      expect([...(job?.needs ?? [])].sort()).toEqual(others.sort());
      const step = job?.steps?.[0];
      expect(step?.env?.RESULTS).toBe("${{ toJSON(needs) }}");
      expect(step?.run).toContain("exit 1");
      // A skip is a failure unless this run recorded that the same git tree
      // already passed. The exception is explicit so a renamed job cannot
      // turn every skip into a pass.
      expect(step?.run).toContain('r == "skipped"');
      expect(step?.run).toContain('reuse_result == "success"');
    });
  }

  test("the aggregate fails on a skipped, failed or cancelled job and passes when all succeed", () => {
    const run = String(workflow("ci.yml").jobs["ci-required"]?.steps?.[0]?.run);
    const check = (
      results: Record<string, string>,
      extra: Record<string, string> = {},
    ) =>
      Bun.spawnSync(["bash", "-c", run], {
        env: {
          ...process.env,
          ...extra,
          RESULTS: JSON.stringify(
            Object.fromEntries(
              Object.entries(results).map(([id, result]) => [id, { result }]),
            ),
          ),
        },
      }).exitCode;
    expect(check({ a: "success", b: "success" })).toBe(0);
    expect(check({ reuse: "skipped", a: "success" })).toBe(0);
    for (const bad of ["failure", "skipped", "cancelled"])
      expect(check({ a: "success", b: bad })).toBe(1);
    // A recorded reuse may skip the jobs that would have retested the tree.
    // It may not turn a failure, a cancellation, or a failed reuse into a pass.
    expect(
      check(
        { reuse: "success", a: "skipped", b: "skipped" },
        { EXECUTE: "false", REUSE_RESULT: "success" },
      ),
    ).toBe(0);
    expect(
      check(
        { reuse: "success", a: "failure" },
        { EXECUTE: "false", REUSE_RESULT: "success" },
      ),
    ).toBe(1);
    expect(
      check(
        { reuse: "failure", a: "skipped" },
        { EXECUTE: "false", REUSE_RESULT: "failure" },
      ),
    ).toBe(1);
    expect(
      check(
        { reuse: "success", a: "skipped" },
        { EXECUTE: "true", REUSE_RESULT: "success" },
      ),
    ).toBe(1);
  });
});

/** Jobs whose own or step condition can still hold in a cancelled run. */
function startsAfterCancellation(
  file: string,
  jobs: Record<string, Job>,
): string[] {
  return Object.entries(jobs)
    .filter(([, job]) =>
      [job.if, ...(job.steps ?? []).map((step) => step.if)].some((value) =>
        /always\(\)|(?<!!)cancelled\(\)/.test(String(value)),
      ),
    )
    .map(([id]) => `${file}:${id}`);
}

describe("a superseded pull request run stops", () => {
  // GitHub still starts an always() job or step after a run is cancelled, so
  // the old run keeps its concurrency group and the next one waits for it.
  test("only the required aggregates run after cancellation in pull request workflows", () => {
    const files = new Set(
      readdirSync(join(ROOT, ".github", "workflows")).filter(
        (file) =>
          file.endsWith(".yml") &&
          Object.hasOwn(workflow(file).on ?? {}, "pull_request"),
      ),
    );
    // A Set visits entries added during the loop, so nested calls are covered.
    for (const file of files)
      for (const job of Object.values(workflow(file).jobs))
        if (job.uses?.startsWith("./.github/workflows/"))
          files.add(job.uses.slice("./.github/workflows/".length));
    for (const file of ["ci.yml", "proof.yml", "release-pack.yml"])
      expect(files).toContain(file);
    expect(files).toContain("release-smoke.yml");
    expect(files).toContain("swipl-build.yml");

    const found = [...files].flatMap((file) =>
      startsAfterCancellation(file, workflow(file).jobs),
    );
    expect(found.sort()).toEqual([
      "ci.yml:ci-required",
      "proof.yml:proof-required",
    ]);
  });

  test("a job or step that would start after cancellation is reported", () => {
    const jobs: Record<string, Job> = {
      job: { if: "${{ always() && needs.build.result == 'success' }}" },
      step: { steps: [{ if: "always()" }] },
      cancel: { if: "${{ failure() || cancelled() }}" },
      stops: {
        if: "${{ !cancelled() }}",
        steps: [{ if: "failure()" }, { run: "true" }],
      },
    };
    expect(startsAfterCancellation("new.yml", jobs)).toEqual([
      "new.yml:job",
      "new.yml:step",
      "new.yml:cancel",
    ]);
  });

  // GitHub keeps one pending run per concurrency group and a newer one
  // replaces it, so a develop run shares a group only with its own commit.
  test("CI cancels only pull request runs and never drops a develop run", () => {
    const concurrency = workflow("ci.yml").concurrency;
    expect(concurrency?.["cancel-in-progress"]).toBe(
      "${{ github.event_name == 'pull_request' }}",
    );
    expect(concurrency?.group).toBe(
      "${{ github.workflow }}-${{ github.event_name == 'pull_request' && github.ref || github.sha }}",
    );
  });
});

describe("proof fails fast on KB-only gates", () => {
  test("the kb_search gold-set gates run on their own job, after the KB sync and off the prove shards", () => {
    const jobs = workflow("proof.yml").jobs;
    const steps = (jobs["search-gates"]?.steps ?? []).map((step) => step.name);
    const at = (name: string) => {
      const index = steps.indexOf(name);
      expect(index, name).toBeGreaterThanOrEqual(0);
      return index;
    };
    const sync = at("Sync and validate integrity of the proof snapshot");
    const answers = at("Gate kb_search answers on the repository gold set");
    const hints = at("Gate kb_search hints on reworded questions");
    const floor = at(
      "Reject evidence-floor regressions before executing contracts",
    );
    expect(answers).toBeGreaterThan(sync);
    expect(hints).toBeGreaterThan(answers);
    expect(floor).toBeGreaterThan(hints);
    // A prove shard must not run them: they used to sit in front of shard 1.
    const shardSteps = (jobs.prove?.steps ?? []).map((step) => step.name);
    expect(shardSteps).not.toContain(
      "Gate kb_search answers on the repository gold set",
    );
    expect(shardSteps).not.toContain(
      "Gate kb_search hints on reworded questions",
    );
    expect(jobs["search-gates"]?.needs).toEqual(["swipl-bundle", "reuse"]);
    expect(jobs["proof-required"]?.needs).toContain("search-gates");
    // No prove step shares the runner, so the latency thresholds measure search.
    expect(steps.some((name) => name?.includes("Prove"))).toBe(false);
    const cancel = jobs["search-gates"]?.steps?.find(
      (step) => step.name === "Cancel the proof run after a failed gate",
    ) as
      | {
          name?: string;
          run?: string;
          if?: string;
          "continue-on-error"?: boolean;
        }
      | undefined;
    expect(cancel?.run).toContain('gh run cancel "${GITHUB_RUN_ID}"');
    expect(cancel?.if).toContain("failure()");
    expect(cancel?.["continue-on-error"]).toBe(true);
    expect(floor).toBeLessThan(steps.indexOf(cancel?.name));
  });
});
