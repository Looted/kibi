import { afterAll, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { listCuratedUnitBatches } from "../../test/root.test";
import {
  collectAutomaticCiOwnedTests,
  collectRepositoryTestFiles,
  findOrphanTests,
} from "../ci-test-ownership";
import { COVERAGE_SHARDS } from "../run-unit-coverage";

const REPO_ROOT = path.resolve(import.meta.dir, "..", "..");

/**
 * Suites that pull requests deliberately do not run: each needs something only
 * the release pipeline has, and release-smoke.yml must still name it.
 */
const RELEASE_ONLY_SUITES: Readonly<Record<string, string>> = {
  // Needs a machine without any SWI-Prolog and the platform tarballs.
  "documentation/tests/e2e/packed/bundled-swipl-runtime.test.ts":
    "bundled-swipl-runtime.test.js",
};

function expandTargetIntoTestFiles(
  rootDir: string,
  target: string,
  allTestFiles: ReadonlySet<string>,
): string[] {
  const clean = target.replace(/^\.\//, "").replace(/\/+$/, "");
  if (allTestFiles.has(clean)) return [clean];
  const full = path.join(rootDir, clean);
  if (!existsSync(full) || !statSync(full).isDirectory()) return [];
  return [...allTestFiles].filter((file) => file.startsWith(`${clean}/`));
}

function collectRootSuiteOwnedTests(
  rootDir = REPO_ROOT,
  allFiles: readonly string[] = collectRepositoryTestFiles(rootDir),
): Set<string> {
  const fileSet = new Set(allFiles);
  const covered = new Set<string>();
  for (const batch of listCuratedUnitBatches()) {
    for (const arg of batch.args) {
      if (arg === "test" || arg.startsWith("-")) continue;
      for (const file of expandTargetIntoTestFiles(rootDir, arg, fileSet)) {
        covered.add(file);
      }
    }
  }
  return covered;
}

describe("repository zero-orphan-test contract", () => {
  const allTestFiles = collectRepositoryTestFiles(REPO_ROOT);
  const owners = collectAutomaticCiOwnedTests(REPO_ROOT, allTestFiles, {
    unitShards: COVERAGE_SHARDS,
  });

  test("discovers all unit, E2E, and Prolog test suites without fixture false positives", () => {
    expect(allTestFiles.length).toBeGreaterThan(2200);
    expect(
      allTestFiles.filter((file) => file.endsWith(".plt")).length,
    ).toBeGreaterThanOrEqual(26);
    expect(allTestFiles).not.toContain("test/root.test.ts");
    expect(allTestFiles.some((file) => file.includes("/tests/fixtures/"))).toBe(
      false,
    );
  });

  test("every *.test.*, *.spec.*, *.e2e.*, and *.plt file is run by pull-request CI", () => {
    const orphans = findOrphanTests(allTestFiles, owners);
    expect(orphans).toEqual(Object.keys(RELEASE_ONLY_SUITES));
  });

  test("every release-only suite is run by the release smoke workflow", () => {
    const workflow = readFileSync(
      path.join(REPO_ROOT, ".github/workflows/release-smoke.yml"),
      "utf8",
    );
    for (const compiled of Object.values(RELEASE_ONLY_SUITES)) {
      expect(workflow).toContain(`kibi-e2e-packed-compiled/${compiled}`);
    }
  });

  test("every non-Prolog, non-E2E unit suite is wired into test/root.test.ts (or documented proof-only)", () => {
    const rootCovered = collectRootSuiteOwnedTests(REPO_ROOT, allTestFiles);
    // Proof-only long-running MCP handshake & Node-only parser JS contract tests,
    // and the suite that tests the batch runner itself: it starts batches, so
    // their summaries would be counted as its own batch's.
    const explicitNonBunRootExceptions = new Set([
      "test/root-summary.test.ts",
      "packages/vibe/tests/launcher-contract.test.mjs",
      "packages/plugin-treesitter/tests/extractor.test.js",
      "packages/plugin-treesitter/tests/grammar-packs.test.js",
    ]);
    const missingFromRoot = allTestFiles.filter(
      (file) =>
        !file.endsWith(".plt") &&
        !file.startsWith("documentation/tests/e2e/") &&
        !explicitNonBunRootExceptions.has(file) &&
        !rootCovered.has(file),
    );
    expect(missingFromRoot).toEqual([]);
  });
});

const temporary: string[] = [];
afterAll(() => {
  for (const dir of temporary) rmSync(dir, { recursive: true, force: true });
});

function fixtureTree(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(path.join(tmpdir(), "kibi-ci-ownership-"));
  temporary.push(root);
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  }
  return root;
}

function ownedFiles(root: string): string[] {
  const files = collectRepositoryTestFiles(root);
  const owners = collectAutomaticCiOwnedTests(root, files, {
    unitShards: [{ label: "unit", paths: ["./packages/shard"] }],
  });
  return files.filter((file) => owners.has(file));
}

describe("test ownership is read from what pull-request CI runs", () => {
  test("a comment, a working directory, an unrelated mention or a release workflow owns nothing", () => {
    const root = fixtureTree({
      "package.json": "{}",
      "packages/cli/tests/wired.test.ts": "",
      "packages/cli/tests/zz-orphan.test.ts": "",
      "packages/cli/tests/commented.test.ts": "",
      "packages/cli/tests/echoed.test.ts": "",
      "packages/cli/tests/released.test.ts": "",
      "packages/cli/tests/filtered.test.ts": "",
      "packages/core/tests/orphan.plt": "",
      "proof/steps/TEST-a.json": JSON.stringify({
        steps: [["bun", "test", "./packages/core/tests/orphan.plt"]],
      }),
      ".github/workflows/ci.yml": [
        "on:",
        "  pull_request:",
        "    branches: [develop]",
        "jobs:",
        "  suites:",
        "    runs-on: ubuntu-latest",
        "    steps:",
        "      # bun test packages/cli/tests/commented.test.ts",
        "      - working-directory: packages/cli",
        "        run: |",
        "          # bun test tests/commented.test.ts",
        "          echo packages/cli/tests/echoed.test.ts",
        "          bun test --timeout 5000 ./tests/wired.test.ts",
      ].join("\n"),
      ".github/workflows/release-smoke.yml": [
        "on:",
        "  workflow_call:",
        "jobs:",
        "  smoke:",
        "    steps:",
        "      - run: bun test packages/cli/tests/released.test.ts",
      ].join("\n"),
      ".github/workflows/paths.yml": [
        "on:",
        "  pull_request:",
        "    paths: [docs/**]",
        "jobs:",
        "  docs:",
        "    steps:",
        "      - run: bun test packages/cli/tests/filtered.test.ts",
      ].join("\n"),
    });
    // No workflow runs `kibi prove`, so the proof step owns nothing either.
    expect(ownedFiles(root)).toEqual(["packages/cli/tests/wired.test.ts"]);
    const files = collectRepositoryTestFiles(root);
    expect(
      findOrphanTests(files, collectAutomaticCiOwnedTests(root, files)),
    ).toContain("packages/cli/tests/zz-orphan.test.ts");
  });

  test("package scripts, coverage shards, Prolog directories, packed runners and proof steps own their files", () => {
    const root = fixtureTree({
      "package.json": JSON.stringify({
        scripts: {
          "test:unit-coverage": "bun run scripts/run-unit-coverage.ts",
          prolog:
            "swipl -q -s run.pl -- --test-dir packages/core/tests --fail-under 1",
          loop: "bun run loop",
        },
      }),
      "packages/pack/package.json": JSON.stringify({
        scripts: {
          test: "bun run build && bun test src && node --test t/*.mjs",
        },
      }),
      "packages/pack/src/a.test.ts": "",
      "packages/pack/src/a.e2e.ts": "",
      "packages/pack/t/b.test.mjs": "",
      "packages/core/tests/kb.plt": "",
      "packages/core/tests/single.plt": "",
      "packages/shard/c.test.ts": "",
      "documentation/tests/e2e/packed/d.test.ts": "",
      "documentation/tests/e2e/local.test.ts": "",
      "documentation/tests/e2e/packed/proved.test.ts": "",
      "test/engine.test.ts": "",
      "test/direct.e2e.ts": "",
      "packages/zcode/tests/z.test.ts": "",
      "proof/steps/TEST-a.json": JSON.stringify({
        steps: [
          [
            "node",
            "scripts/run-proof-packed-e2e.mjs",
            "documentation/tests/e2e/packed/proved.test.ts",
          ],
          [
            "node",
            "scripts/run-owned-engine-tests.mjs",
            "--",
            "bun",
            "test",
            "test/engine.test.ts",
          ],
          ["bun", "run", "test/direct.e2e.ts"],
          ["node", "scripts/run-zcode-proof.mjs"],
          ["swipl", "-q", "-s", "packages/core/tests/single.plt"],
        ],
      }),
      ".github/workflows/ci.yml": [
        "on: [push, pull_request]",
        "jobs:",
        "  all:",
        "    defaults:",
        "      run:",
        "        working-directory: .",
        "    steps:",
        "      - run: bun run test:unit-coverage --partition=1/4",
        "      - run: bun run prolog && bun run loop",
        "      - run: bun run --cwd packages/pack test",
        "      - run: |",
        '          node scripts/run-packed-e2e.mjs "$T/kibi-e2e-packed-compiled" \\',
        '            "$T/kibi-e2e-packed-compiled/d.test.js"',
        "          NODE_OPTIONS='--enable-source-maps' node --test \\",
        '            "$T/kibi-e2e-local-compiled/local.test.js"',
        "  proof:",
        "    steps:",
        "      - run: bun packages/cli/bin/kibi prove --all",
      ].join("\n"),
    });
    const files = collectRepositoryTestFiles(root);
    // `bun test src` does not pick up *.e2e.ts by itself.
    expect(ownedFiles(root)).toEqual(
      files.filter((file) => file !== "packages/pack/src/a.e2e.ts"),
    );
  });

  test("a merge-only coverage run owns nothing", () => {
    const root = fixtureTree({
      "package.json": "{}",
      "packages/shard/c.test.ts": "",
      ".github/workflows/ci.yml": [
        "on: pull_request",
        "jobs:",
        "  merge:",
        "    steps:",
        "      - run: bun run scripts/run-unit-coverage.ts --merge=parts",
      ].join("\n"),
    });
    expect(ownedFiles(root)).toEqual([]);
  });

  test("trigger forms and shell quoting are read the way CI reads them", () => {
    const step = (trigger: string): string =>
      [
        trigger,
        "jobs:",
        "  a:",
        "    steps:",
        "      - run: |",
        "          echo 'x # bun test ./packages/a.test.ts' \"\" # bun test ./packages/b.test.ts",
        '          bun test "./packages/c.test.ts" | tee log',
      ].join("\n");
    const owned = (trigger: string): string[] =>
      ownedFiles(
        fixtureTree({
          "package.json": "{}",
          "packages/a.test.ts": "",
          "packages/b.test.ts": "",
          "packages/c.test.ts": "",
          ".github/workflows/ci.yml": step(trigger),
        }),
      );
    for (const trigger of [
      "on: pull_request",
      "on: [pull_request]",
      "on:\n  pull_request:",
    ]) {
      expect(owned(trigger)).toEqual(["packages/c.test.ts"]);
    }
    for (const trigger of [
      "on: [push]",
      "on:\n  pull_request_target: {}",
      "name: untriggered",
    ]) {
      expect(owned(trigger)).toEqual([]);
    }
  });
});
