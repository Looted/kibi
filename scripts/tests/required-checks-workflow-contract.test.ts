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

/** What a part of an `if:` can evaluate to once the run is cancelled. */
type Outcome = { yes: boolean; no: boolean };

// In a cancelled run always() and cancelled() are true, success() and
// failure() are false.
const STATUS: Record<string, boolean> = {
  always: true,
  cancelled: true,
  success: false,
  failure: false,
};

const TOKEN = /'(?:[^']|'')*'|&&|\|\||[=!<>]=|[!<>()[\],]|[\w.*-]+/g;

/**
 * Whether GitHub could still start a job or step with this `if:` after its run
 * is cancelled. Anything besides the status functions may be true or false.
 */
function holdsAfterCancellation(condition: unknown): boolean {
  const tokens =
    String(condition)
      .replaceAll(/\$\{\{|\}\}/g, "")
      .match(TOKEN) ?? [];
  let at = 0;
  let status = false;
  const eat = (token: string): boolean => {
    if (tokens[at] !== token) return false;
    at += 1;
    return true;
  };
  const unknown: Outcome = { yes: true, no: true };
  const unary = (): Outcome => {
    if (eat("!")) {
      const inner = unary();
      return { yes: inner.no, no: inner.yes };
    }
    if (eat("(")) {
      const inner = or();
      eat(")");
      return inner;
    }
    const name = (tokens[at++] ?? "").toLowerCase();
    let value = unknown;
    if (eat("(")) {
      while (at < tokens.length && !eat(")")) if (!eat(",")) or();
      const known = STATUS[name];
      if (known !== undefined) {
        status = true;
        value = { yes: known, no: !known };
      }
    }
    // Index and property access after a name or call: needs['a'].result.
    for (;;) {
      if (eat("[")) {
        or();
        eat("]");
      } else if (tokens[at]?.startsWith(".")) at += 1;
      else break;
    }
    return value;
  };
  const comparison = (): Outcome => {
    let value = unary();
    while (/^([=!<>]=|[<>])$/.test(tokens[at] ?? "")) {
      at += 1;
      unary();
      value = unknown;
    }
    return value;
  };
  const and = (): Outcome => {
    let value = comparison();
    while (eat("&&")) {
      const next = comparison();
      value = { yes: value.yes && next.yes, no: value.no || next.no };
    }
    return value;
  };
  const or = (): Outcome => {
    let value = and();
    while (eat("||")) {
      const next = and();
      value = { yes: value.yes || next.yes, no: value.no && next.no };
    }
    return value;
  };
  const result = or();
  // A condition this reader cannot read to its end is reported, not trusted.
  if (at < tokens.length) return true;
  // Without a status function GitHub requires success() as well.
  return status && result.yes;
}

/** Jobs whose own or step condition can still hold in a cancelled run. */
function startsAfterCancellation(
  file: string,
  jobs: Record<string, Job>,
): string[] {
  return Object.entries(jobs)
    .filter(([, job]) =>
      [job.if, ...(job.steps ?? []).map((step) => step.if)].some(
        holdsAfterCancellation,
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
    const reported = [
      "${{ always() && needs.build.result == 'success' }}",
      "Always()",
      "always ()",
      "${{ failure() || cancelled() }}",
      "CANCELLED ()",
      "!failure()",
      "${{ !success() && github.actor != 'nektos/act' }}",
      "! Failure ()",
      "!(success() || failure())",
      "!cancelled() || !failure()",
      "!failure() && (success() || inputs.force)",
      "needs['swipl-bundle'].result == 'success' && !failure()",
      "needs['swipl-bundle'].result == 'success' || always()",
      "github.event.commits[0].message != 'x' && !success()",
    ];
    const stopped = [
      "${{ !cancelled() }}",
      "!Cancelled ()",
      "failure()",
      "success() && !failure()",
      "!failure() && !cancelled()",
      "!success() && !cancelled() && needs.build.result != 'skipped'",
      "needs.build.result == 'cancelled'",
      "contains(github.ref, 'always()')",
      "hashFiles('a.json') != ''",
      "needs['swipl-bundle'].result == 'success' && !cancelled() && !failure()",
    ];
    const jobs = (conditions: string[]): Record<string, Job> =>
      Object.fromEntries(
        conditions.flatMap((condition) => [
          [`job ${condition}`, { if: condition }],
          [`step ${condition}`, { steps: [{ if: condition }, {}] }],
        ]),
      );
    expect(startsAfterCancellation("new.yml", jobs(reported))).toEqual(
      Object.keys(jobs(reported)).map((id) => `new.yml:${id}`),
    );
    expect(startsAfterCancellation("new.yml", jobs(stopped))).toEqual([]);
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
