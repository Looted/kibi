import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
type Job = {
  needs?: string[];
  if?: string;
  "timeout-minutes"?: number;
  steps: {
    name?: string;
    uses?: string;
    run?: string;
    with?: Record<string, string>;
  }[];
};
const ci = Bun.YAML.parse(
  readFileSync(path.join(ROOT, ".github/workflows/ci.yml"), "utf8"),
) as {
  on: { pull_request: { branches: string[] } };
  jobs: Record<string, Job>;
};
const job = ci.jobs["ci-differential"] as Job;

describe("the ci-differential job", () => {
  test("is a required check on pull requests into develop", () => {
    expect(ci.on.pull_request.branches).toContain("develop");
    expect(ci.jobs["ci-required"]?.needs).toContain("ci-differential");
  });

  test("uses the pipeline-built Prolog and builds every package the corpus drives", () => {
    expect(job.needs).toEqual(["reuse", "swipl-bundle"]);
    const steps = job.steps.map(
      (step) => `${step.uses ?? ""} ${step.run ?? ""}`,
    );
    expect(
      steps.some((step) =>
        step.includes("./.github/actions/use-bundled-swipl"),
      ),
    ).toBe(true);
    expect(steps.some((step) => step.includes("bun run build"))).toBe(true);
  });

  test("caches the installed release under a key that names its package versions", () => {
    const resolve = job.steps.find((step) => step.run?.includes("--cache-key"));
    expect(resolve?.run).toContain("scripts/differential/run.ts --cache-key");
    const cache = job.steps.find((step) =>
      step.uses?.startsWith("actions/cache@"),
    );
    expect(cache?.with?.key).toBe("${{ steps.baseline.outputs.key }}");
    expect(cache?.with?.path).toBe("${{ env.KIBI_DIFFERENTIAL_CACHE }}");
  });

  test("runs the differential and keeps the transcripts of a failed run", () => {
    expect(
      job.steps.some((step) =>
        step.run?.includes("bun scripts/differential/run.ts --out"),
      ),
    ).toBe(true);
    const upload = job.steps.find((step) =>
      step.uses?.startsWith("actions/upload-artifact@"),
    );
    expect(upload?.with?.name).toBe("differential-transcripts");
  });

  test("stays inside the time budget", () => {
    expect(job["timeout-minutes"]).toBeLessThanOrEqual(20);
    expect(job.if).toContain("!inputs.skip_tests");
  });
});
