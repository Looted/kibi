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
      "needs.preflight.outputs.exists == 'false'",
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
    expect(code).not.toMatch(/GITHUB_TOKEN|github\.token/);
    expect(publish.env?.BRANCH).toBe("receipt-refresh/${{ github.run_id }}");
    expect(publish.run).toContain("--add-label train");
    expect(publish.run).toContain("bun scripts/receipt-refresh.ts identity");
    // Only the listed receipt files are staged, and no identity is hard-coded.
    expect(publish.run).toContain("receipt-refresh/files.txt");
    expect(publish.run).not.toMatch(/git add (-A|--all|\.)/);
    expect(publish.run).not.toMatch(/user\.(name|email)/);
  });
});
