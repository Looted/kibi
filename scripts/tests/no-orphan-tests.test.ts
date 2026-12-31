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
    // Proof-only long-running MCP handshake contract test, and the suite that
    // tests the batch runner itself: it starts batches, so their summaries
    // would be counted as its own batch's.
    const explicitNonBunRootExceptions = new Set([
      "test/root-summary.test.ts",
      "packages/vibe/tests/launcher-contract.test.ts",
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

/** A test entity that `kibi prove --all` selects, and its proof steps. */
function contracted(
  id: string,
  steps: readonly (readonly string[])[],
  integration = "steps",
): Record<string, string> {
  return {
    [`.kb/tests/${id}.md`]: `---\nid: ${id}\nproof_contract:\n  integration: ${integration}\n---\n`,
    [`proof/steps/${id}.json`]: JSON.stringify({ test_id: id, steps }),
  };
}

const INTEGRATIONS = {
  ".kb/proof/integrations.json": JSON.stringify({
    integrations: [
      { id: "steps", command: ["node", "scripts/run-proof-producer.mjs"] },
      { id: "cli-steps", command: ["kibi", "proof", "run-steps"] },
      { id: "zcode", command: ["node", "scripts/run-zcode-proof.mjs"] },
    ],
  }),
};

function ownedFiles(root: string): string[] {
  const files = collectRepositoryTestFiles(root);
  const owners = collectAutomaticCiOwnedTests(root, files, {
    unitShards: [{ label: "unit", paths: ["./packages/shard"] }],
  });
  return files.filter((file) => owners.has(file));
}

/**
 * Whether the step behind `condition` owns its test, in a job that has an env,
 * a matrix, a job that runs and one that never does.
 */
function holds(condition: unknown, matrix?: unknown): boolean {
  const workflow = {
    on: "pull_request",
    env: {
      EXECUTE: "${{ needs.reuse.outputs.execute }}",
      MIXED: "${{ github.ref }}",
    },
    jobs: {
      build: { steps: [] },
      off: { if: false, steps: [] },
      a: {
        strategy: {
          matrix: matrix ?? {
            shard: [1, 2],
            node: ["22"],
            include: [{ os: "ubuntu-latest" }, { os: "windows-2025" }],
          },
        },
        steps: [
          {
            run: "bun test ./t/a.test.ts",
            env: { STEP: "true" },
            if: condition,
          },
        ],
      },
    },
  };
  const root = fixtureTree({
    "package.json": "{}",
    "t/a.test.ts": "",
    // JSON is YAML.
    ".github/workflows/ci.yml": JSON.stringify(workflow),
  });
  return ownedFiles(root).length === 1;
}

describe("a step owns its tests only when its `if:` can hold on a pull request", () => {
  // A matrix CI computes has values the audit cannot read.
  test.each([
    { shard: "${{ fromJSON(needs.build.outputs.shards) }}" },
    { shard: [1, "${{ needs.build.outputs.last }}"] },
    { shard: [1], include: "${{ fromJSON(needs.build.outputs.rows) }}" },
    { shard: [1], include: [{ shard: "${{ needs.build.outputs.last }}" }] },
  ])("matrix %j decides no condition", (matrix) => {
    for (const condition of ["matrix.shard == 1", "matrix.shard != 1"])
      expect(holds(condition, matrix)).toBe(false);
  });

  test.each([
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

  test("a matrix comparison needs the job to declare that matrix", () => {
    const root = fixtureTree({
      "package.json": "{}",
      "t/a.test.ts": "",
      ".github/workflows/ci.yml": [
        "on: pull_request",
        "jobs:",
        "  a:",
        "    needs: absent",
        "    steps:",
        "      - run: bun test ./t/a.test.ts",
        "  b:",
        "    steps:",
        "      - run: bun test ./t/a.test.ts",
        "        if: matrix.shard == 1",
      ].join("\n"),
    });
    expect(ownedFiles(root)).toEqual([]);
  });
});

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
      ...INTEGRATIONS,
      ...contracted("TEST-a", [
        ["bun", "test", "./packages/core/tests/orphan.plt"],
      ]),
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
      "packages/equals/f.test.ts": "",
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
      ...INTEGRATIONS,
      ...contracted("TEST-a", [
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
        ["swipl", "-q", "-s", "packages/core/tests/single.plt"],
      ]),
      // Its integration runs its own suite, not the steps.
      ...contracted("TEST-z", [], "zcode"),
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
        "      - run: bun test --cwd=packages/equals",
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

  test("only the proofs `kibi prove --all` selects own their files", () => {
    const tree = (prove: string): string[] =>
      ownedFiles(
        fixtureTree({
          "package.json": "{}",
          "packages/a.test.ts": "",
          "packages/b.test.ts": "",
          "packages/c.test.ts": "",
          "packages/d.test.ts": "",
          "packages/e.test.ts": "",
          "packages/zcode/tests/z.test.ts": "",
          ...INTEGRATIONS,
          ...contracted("TEST-selected", [
            ["bun", "test", "./packages/a.test.ts"],
          ]),
          ...contracted(
            "TEST-cli",
            [["bun", "test", "./packages/e.test.ts"]],
            "cli-steps",
          ),
          // No test entity at all.
          "proof/steps/TEST-absent.json": JSON.stringify({
            steps: [["bun", "test", "./packages/b.test.ts"]],
          }),
          // An entity without a contract, and one naming no integration.
          ".kb/tests/TEST-plain.md": "---\nid: TEST-plain\n---\n",
          ".kb/tests/notes.md": "no frontmatter",
          "proof/steps/TEST-plain.json": JSON.stringify({
            steps: [["bun", "test", "./packages/c.test.ts"]],
          }),
          ...contracted(
            "TEST-undeclared",
            [["bun", "test", "./packages/d.test.ts"]],
            "gone",
          ),
          ".github/workflows/proof.yml": [
            "on: pull_request",
            "jobs:",
            "  proof:",
            "    steps:",
            `      - run: ${prove}`,
          ].join("\n"),
        }),
      );
    // No selected contract uses the zcode integration, so its suite is unowned.
    for (const prove of [
      "kibi prove --all",
      'bun packages/cli/bin/kibi prove --all --shard "$SHARD" | tee log',
    ]) {
      expect(tree(prove)).toEqual(["packages/a.test.ts", "packages/e.test.ts"]);
    }
    for (const prove of [
      "kibi prove",
      "kibi prove --all --list",
      "kibi prove --all --expiring-within 48",
      "kibi prove --all --integration=zcode",
      "kibi prove --test TEST-selected",
    ]) {
      expect(tree(prove)).toEqual([]);
    }
  });

  test("a job or step whose `if:` never holds on a pull request owns nothing", () => {
    const names = [
      "always",
      "after-never",
      "after-never-always",
      "dead-job",
      "dead-step",
      "first-shard",
      "fourth-shard",
      "push-only",
      "needs-ok",
      "needs-dead-success",
      "reuse-or",
      "undecided",
    ];
    const run = (name: string): string =>
      `      - run: bun test ./t/${name}.test.ts`;
    const step = (name: string, condition: string): string[] => [
      run(name),
      `        if: ${condition}`,
    ];
    const root = fixtureTree({
      "package.json": "{}",
      ...Object.fromEntries(names.map((name) => [`t/${name}.test.ts`, ""])),
      ".github/workflows/ci.yml": [
        "on: pull_request",
        "jobs:",
        "  never:",
        "    if: false",
        "    steps:",
        run("dead-job"),
        "  skipped:",
        "    needs: never",
        "    steps:",
        run("after-never"),
        "  reported:",
        "    needs: [never]",
        "    if: ${{ always() }}",
        "    steps:",
        run("after-never-always"),
        ...step("needs-dead-success", "needs.never.result == 'success'"),
        "  shards:",
        "    strategy:",
        "      matrix:",
        "        shard: [1, 2]",
        "    steps:",
        ...step("always", "always()"),
        ...step("first-shard", "${{ matrix.shard == 1 }}"),
        ...step("fourth-shard", "matrix.shard == 4"),
        ...step("dead-step", "false"),
        ...step("push-only", "github.event_name == 'push'"),
        ...step("undecided", "steps.probe.outputs.run == 'true'"),
        "  later:",
        "    needs: shards",
        "    if: ${{ needs.shards.result == 'success' }}",
        "    steps:",
        run("needs-ok"),
        ...step(
          "reuse-or",
          "needs.shards.result == 'skipped' || needs.shards.outputs.execute != 'false'",
        ),
      ].join("\n"),
    });
    expect(ownedFiles(root)).toEqual(
      [
        "after-never-always",
        "always",
        "first-shard",
        "needs-ok",
        "reuse-or",
      ].map((name) => `t/${name}.test.ts`),
    );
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
