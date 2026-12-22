import { describe, expect, test } from "bun:test";
import { findForbiddenCoverageTests } from "../check-no-new-coverage-tests.js";
import { selectDiffMutationTargets } from "../run-diff-mutation.js";

describe("Slice 18 CI hardening: no-new-coverage-tests and diff-scoped mutation", () => {
  test("forbids newly added *.coverage.test.* files while allowing behavioral tests", () => {
    const added = [
      "packages/cli/tests/operations/derive-test-plan.test.ts",
      "packages/cli/tests/commands/foo-remaining.coverage.test.ts",
      "packages/antigravity/tests/hook.coverage.test.mjs",
      "packages/core/tests/test_obligations.plt",
    ];
    expect(findForbiddenCoverageTests(added)).toEqual([
      "packages/cli/tests/commands/foo-remaining.coverage.test.ts",
      "packages/antigravity/tests/hook.coverage.test.mjs",
    ]);
  });

  test("selects diff-scoped TypeScript and Prolog production targets across all packages", () => {
    const changed = [
      "packages/antigravity/src/hook-runner.ts",
      "packages/vibe/src/guard.ts",
      "packages/plugin-treesitter/src/extractor.ts",
      "packages/core/src/domain_subjects.pl",
      "packages/cli/src/types.d.ts",
      "packages/cli/tests/prolog.test.ts",
      "README.md",
    ];
    expect(selectDiffMutationTargets(changed)).toEqual([
      {
        file: "packages/antigravity/src/hook-runner.ts",
        kind: "typescript",
        packageName: "antigravity",
      },
      {
        file: "packages/vibe/src/guard.ts",
        kind: "typescript",
        packageName: "vibe",
      },
      {
        file: "packages/plugin-treesitter/src/extractor.ts",
        kind: "typescript",
        packageName: "plugin-treesitter",
      },
      {
        file: "packages/core/src/domain_subjects.pl",
        kind: "prolog",
        packageName: "core",
      },
    ]);
  });
});
