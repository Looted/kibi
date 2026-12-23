import { describe, expect, test } from "bun:test";
import { canHoldOnPullRequest } from "../ci-if-condition";

const scope = {
  env: [
    { STEP: "true" },
    undefined,
    {
      EXECUTE: "${{ needs.reuse.outputs.execute }}",
      MIXED: "${{ github.ref }}",
    },
  ],
  matrix: {
    shard: [1, 2],
    node: ["22"],
    include: [{ os: "ubuntu-latest" }, { os: "windows-2025" }],
  },
  jobRuns: (job: string): boolean => job !== "off",
};

function holds(condition: unknown): boolean {
  return canHoldOnPullRequest(condition, scope);
}

describe("can a workflow condition hold on a pull request", () => {
  test.each([
    undefined,
    null,
    true,
    "always()",
    "success()",
    "!cancelled()",
    "!failure()",
    "!inputs.skip_tests",
    "${{ always() && (needs.reuse.result == 'skipped' || needs.reuse.outputs.execute != 'false') && github.actor != 'nektos/act' && !inputs.skip_tests && needs.build.result == 'success' }}",
    "github.event_name == 'pull_request'",
    "github.event_name != 'push'",
    "github.ref != 'refs/heads/develop'",
    "github.base_ref == 'master'",
    "startsWith(github.head_ref, 'merge-train/')",
    "github.event.pull_request.head.repo.full_name == github.repository",
    "runner.os != 'Windows'",
    "matrix.shard == 1",
    "matrix.shard != 1",
    "matrix.os == 'windows-2025'",
    "matrix.node == 22",
    "env.STEP == 'true'",
    "env.EXECUTE == 'true'",
    "env.EXECUTE != 'false'",
    "needs.off.result != 'success'",
    // Holds whatever the undecided half says.
    "github.event_name == 'pull_request' || steps.probe.outcome == 'success'",
    "github.base_ref == 'it''s' || false",
  ])("%p can hold", (condition) => {
    expect(holds(condition)).toBe(true);
  });

  test.each([
    false,
    "false",
    "null",
    "0",
    "''",
    "!always()",
    "cancelled()",
    "failure()",
    "always() && false",
    "inputs.skip_tests",
    "github.event_name == 'push'",
    "github.event_name != 'pull_request'",
    "github.ref == 'refs/heads/develop'",
    "github.actor == 'nektos/act'",
    "runner.os == 'Solaris'",
    "matrix.shard == 3",
    "matrix.node != 22",
    "env.STEP != 'true'",
    "needs.off.result == 'success'",
    "needs.build.result == 'failure'",
    "needs.build.result == 'cancelled'",
    "github.event_name == 'push' && steps.probe.outcome == 'success'",
  ])("%p never holds", (condition) => {
    expect(holds(condition)).toBe(false);
  });

  // An undecided term stays undecided under negation.
  test.each([
    "steps.probe.outcome == 'success'",
    "steps.probe.outcome != 'success'",
    "!steps.probe.outputs.skip",
    "hashFiles('a.json') != ''",
    "contains(github.event.pull_request.labels.*.name, 'train')",
    "startsWith(github.ref_name, 'v')",
    "github.ref == 'main'",
    "github.actor == 'someone'",
    "github.repository == github.event.repository.full_name",
    "'a' == 'a'",
    "!env.STEP == 'true'",
    "(env.STEP == 'true') == true",
    "env.ABSENT == 'true'",
    "env.MIXED == 'x'",
    "matrix.arch == 'x64'",
    "always() && steps.probe.outputs.run",
    "true && ${{ true }}",
    "always(",
    "(true",
    "true true",
    "&& true",
    "",
  ])("%p is not decided, so it owns nothing", (condition) => {
    expect(holds(condition)).toBe(false);
  });

  test("without a scope only the event itself is known", () => {
    expect(canHoldOnPullRequest("needs.any.result == 'success'")).toBe(true);
    expect(canHoldOnPullRequest("env.STEP == 'true'")).toBe(false);
    expect(canHoldOnPullRequest("matrix.shard == 1")).toBe(false);
  });
});
