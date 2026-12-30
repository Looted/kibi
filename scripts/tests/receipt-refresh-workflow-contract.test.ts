import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");

type Step = {
  name?: string;
  id?: string;
  if?: string;
  uses?: string;
  run?: string;
  env?: Record<string, string>;
  with?: Record<string, unknown>;
};
type Job = {
  needs?: string[];
  if?: string;
  permissions?: Record<string, string>;
  steps?: Step[];
};

const text = readFileSync(
  join(ROOT, ".github", "workflows", "receipt-refresh.yml"),
  "utf8",
);
const workflow = Bun.YAML.parse(text) as {
  on: { schedule: { cron: string }[]; workflow_dispatch: unknown };
  permissions: Record<string, string>;
  jobs: Record<string, Job>;
};
const refresh = workflow.jobs.refresh as Job;
const steps = refresh.steps as Step[];
const step = (name: string) => {
  const found = steps.find((candidate) => candidate.name === name);
  expect(found, name).toBeDefined();
  return found as Step;
};

describe("the receipt refresh workflow for one pull request", () => {
  const inputs = workflow.on.workflow_dispatch as {
    inputs: Record<string, { required: boolean; type: string }>;
  };
  const publish = workflow.jobs.publish as Job;
  const report = workflow.jobs.report as Job;
  const named = (job: Job, name: string) => {
    const found = job.steps?.find((candidate) => candidate.name === name);
    expect(found, name).toBeDefined();
    return found as Step;
  };

  test("takes an optional pull request and head, with a concurrency group each", () => {
    expect(Object.keys(inputs.inputs)).toStrictEqual(["pull", "head"]);
    for (const input of Object.values(inputs.inputs))
      expect(input).toMatchObject({ required: false, type: "string" });
    expect(text).toContain(
      "group: kibi-receipt-refresh-${{ inputs.pull || 'develop' }}",
    );
  });

  test("goes on only for an open, labelled pull request at that head, asked with a read token", () => {
    const preflight = workflow.jobs.preflight as Job & {
      outputs: Record<string, string>;
    };
    expect(preflight.permissions).toStrictEqual({
      contents: "read",
      "pull-requests": "read",
    });
    const check = named(
      preflight,
      "Check that the pull request may be re-proved",
    );
    expect(check.if).toBe("${{ inputs.pull }}");
    expect(check.run).toBe("bun scripts/receipt-refresh.ts eligible");
    expect(check.env).toStrictEqual({
      GH_TOKEN: "${{ github.token }}",
      GH_REPO: "${{ github.repository }}",
      PULL: "${{ inputs.pull }}",
      HEAD_SHA: "${{ inputs.head }}",
    });
    expect(preflight.outputs.proceed).toBe(
      "${{ inputs.pull && steps.eligible.outputs.eligible == 'true' || !inputs.pull && steps.pending.outputs.exists == 'false' }}",
    );
    // Everything else hangs off that answer.
    expect(workflow.jobs["swipl-bundle"]?.if).toBe(
      "${{ needs.preflight.outputs.proceed == 'true' }}",
    );
    expect(refresh.needs).toContain("swipl-bundle");
    expect(
      (workflow.jobs["swipl-bundle"] as { with?: unknown }).with,
    ).toStrictEqual({ "save-cache": "${{ inputs.pull == '' }}" });
  });

  test("runs develop's copy of the local action and saves no cache for a pull request", () => {
    expect(step("Checkout develop's actions").with).toMatchObject({
      ref: "develop",
      path: ".develop-actions",
      "sparse-checkout": ".github/actions",
      "persist-credentials": false,
    });
    expect(step("Keep develop's actions out of the snapshot").run).toBe(
      "echo '/.develop-actions/' >> .git/info/exclude",
    );
    // A step with a local action from the proven tree never runs for a pull request.
    for (const candidate of steps)
      if (candidate.uses?.startsWith("./.github/"))
        expect(candidate.if).toBe("${{ !inputs.pull }}");
    expect(step("Install SWI-Prolog with develop's action").uses).toBe(
      "./.develop-actions/.github/actions/use-bundled-swipl",
    );
    for (const job of Object.values(workflow.jobs))
      for (const candidate of job.steps ?? []) {
        expect(candidate.uses ?? "").not.toStartWith("actions/cache");
        if (candidate.uses?.startsWith("oven-sh/setup-bun@"))
          expect(["${{ inputs.pull != '' }}", true]).toContain(
            candidate.with?.["no-cache"] as string | boolean,
          );
        if (candidate.uses?.startsWith("actions/setup-node@"))
          expect(candidate.with?.["package-manager-cache"]).toBe(
            "${{ inputs.pull == '' }}",
          );
      }
  });

  test("proves the pull request's head without a write credential", () => {
    const checkout = step("Checkout the pull request head");
    expect(checkout.if).toBe("${{ inputs.pull }}");
    expect(checkout.with).toStrictEqual({
      ref: "${{ inputs.head }}",
      "fetch-depth": 1,
      "persist-credentials": false,
    });
    expect(step("Checkout").if).toBe("${{ !inputs.pull }}");
    expect(
      step("Prove the pull request's tests without a current receipt").run,
    ).toBe("bun packages/cli/bin/kibi prove --all --stale");
    // Every step that can run for a pull request names no secret.
    for (const candidate of steps)
      if (!candidate.if?.includes("!inputs.pull"))
        expect(JSON.stringify(candidate)).not.toContain("secrets.");
    expect(refresh.permissions).toStrictEqual({ contents: "read" });
  });

  test("pushes receipts from a job that runs develop's code only", () => {
    expect(publish.needs).toStrictEqual(["refresh"]);
    expect(publish.if).toContain("inputs.pull");
    expect(publish.if).toContain("needs.refresh.outputs.changed == 'true'");
    expect(named(publish, "Checkout develop").with).toMatchObject({
      ref: "develop",
      "persist-credentials": false,
    });
    expect(named(publish, "Checkout the pull request head").with).toMatchObject(
      {
        ref: "${{ inputs.head }}",
        path: "pull-request",
      },
    );
    const push = named(
      publish,
      "Commit the receipts and push them to the pull request",
    );
    const lines = (push.run as string).split("\n");
    // Bun only ever runs from develop's checkout, on develop's script, and git
    // runs no hook in the pull request's.
    for (const line of lines.filter((l) => l.startsWith("bun ")))
      expect(line).toStartWith("bun scripts/receipt-refresh.ts ");
    expect(push.run).not.toMatch(/\bcd |bun (run|install|x)/);
    expect(push.run).toContain("receipt-refresh.ts apply");
    expect(push.run).toContain("core.hooksPath=/dev/null push");
    expect(push.run).toContain(
      '--force-with-lease="refs/heads/$BRANCH:$HEAD_SHA"',
    );
    expect(push.run).not.toMatch(/--force(?!-with-lease)/);
    // No input is pasted into a script.
    for (const job of [publish, report])
      for (const candidate of job.steps ?? [])
        expect(candidate.run ?? "").not.toContain("${{");
  });

  test("tells the pull request and takes its train label off when anything failed", () => {
    expect(report.needs).toStrictEqual([
      "preflight",
      "swipl-bundle",
      "refresh",
      "publish",
    ]);
    expect(report.if).toBe("${{ failure() && inputs.pull }}");
    const run = named(report, "Comment and remove the train label").run;
    expect(run).toContain('gh pr comment "$PULL"');
    expect(run).toContain("$RUN_URL");
    expect(run).toContain("--remove-label train");
  });
});

describe("the receipt refresh workflow", () => {
  test("runs daily and on demand, with read-only permissions", () => {
    expect(workflow.on.schedule).toHaveLength(1);
    expect(workflow.on.schedule[0]?.cron).toMatch(/^\d+ \d+ \* \* \*$/);
    expect("workflow_dispatch" in workflow.on).toBe(true);
    expect(workflow.permissions).toStrictEqual({ contents: "read" });
    expect(refresh.permissions).toStrictEqual({ contents: "read" });
  });

  test("works on develop only", () => {
    expect(step("Checkout").with).toMatchObject({ ref: "develop" });
    expect(text).toContain("--base develop");
  });

  test("ends before proving when a refresh pull request is open", () => {
    expect(workflow.jobs["swipl-bundle"]?.needs).toStrictEqual(["preflight"]);
    expect(workflow.jobs["swipl-bundle"]?.if).toContain(
      "needs.preflight.outputs.proceed == 'true'",
    );
    expect(refresh.needs).toContain("swipl-bundle");
  });

  test("proves only what expires within 48 hours and commits nothing when it fails", () => {
    const names = steps.map((candidate) => candidate.name);
    const prove = step("Prove the tests whose receipts expire within 48 hours");
    expect(prove.run).toBe(
      "bun packages/cli/bin/kibi prove --all --expiring-within 48",
    );
    // A failed step stops the job: the steps after it carry no always() or
    // failure() condition and the prove step does not continue on error.
    expect(prove).not.toHaveProperty("continue-on-error");
    const after = steps.slice(names.indexOf(prove.name));
    for (const later of after)
      expect(later.if ?? "").not.toMatch(/always|failure/);
    expect(names.indexOf("List the refreshed receipts")).toBeGreaterThan(
      names.indexOf(prove.name),
    );
  });

  test("pushes and opens the pull request with the merge token, never the default one", () => {
    const publish = step(
      "Commit the receipts as the token's owner and open the pull request",
    );
    expect(publish.if).toContain("steps.collect.outputs.changed == 'true'");
    expect(publish.env?.GH_TOKEN).toBe("${{ secrets.KIBI_MERGE_TOKEN }}");
    expect(step("Checkout").with).toMatchObject({
      token: "${{ secrets.KIBI_MERGE_TOKEN }}",
    });
    const code = text
      .split("\n")
      .filter((line) => !line.trim().startsWith("#"))
      .join("\n");
    // The one default token is the preflight's, which only reads.
    expect(code.match(/github\.token/g)).toHaveLength(1);
    expect(code).not.toMatch(/GITHUB_TOKEN/);
    expect(publish.env?.BRANCH).toBe("receipt-refresh/${{ github.run_id }}");
    expect(publish.run).toContain("--add-label train");
    expect(publish.run).toContain("bun scripts/receipt-refresh.ts identity");
    // Only the listed receipt files are staged, and no identity is hard-coded.
    expect(publish.run).toContain("receipt-refresh/files.txt");
    expect(publish.run).not.toMatch(/git add (-A|--all|\.)/);
    expect(publish.run).not.toMatch(/user\.(name|email)/);
  });
});
