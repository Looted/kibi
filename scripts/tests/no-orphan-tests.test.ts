import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { listCuratedUnitBatches } from "../../test/root.test";
import { COVERAGE_SHARDS } from "../run-unit-coverage";

const REPO_ROOT = path.resolve(import.meta.dir, "..", "..");

const IGNORED_DIRECTORIES = new Set([
  ".git",
  ".kb",
  ".compiled",
  ".opencode",
  ".worktrees",
  ".lake",
  "coverage",
  "dist",
  "node_modules",
]);

const TEST_FILE_RE = /(?:\.(?:test|spec|e2e)\.[cm]?[jt]sx?$|\.plt$)/;

const AUTOMATIC_CI_WORKFLOWS = [
  ".github/workflows/ci.yml",
  ".github/workflows/proof.yml",
  ".github/workflows/release-smoke.yml",
] as const;

function normalizeRel(filePath: string): string {
  return filePath.replaceAll("\\", "/").replace(/^\.\//, "");
}

function isFixturePath(relPath: string): boolean {
  const segments = relPath.split("/");
  for (let index = 0; index < segments.length - 1; index += 1) {
    if (
      (segments[index] === "tests" || segments[index] === "test") &&
      segments[index + 1] === "fixtures"
    ) {
      return true;
    }
  }
  return false;
}

function collectRepositoryTestFiles(rootDir = REPO_ROOT): string[] {
  const discovered: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (IGNORED_DIRECTORIES.has(entry.name)) continue;
      const fullPath = path.join(dir, entry.name);
      const relPath = normalizeRel(path.relative(rootDir, fullPath));
      if (entry.isDirectory()) {
        if (isFixturePath(`${relPath}/placeholder`)) continue;
        walk(fullPath);
      } else if (entry.isFile() && TEST_FILE_RE.test(entry.name)) {
        // test/root.test.ts is the curated batch orchestrator entrypoint, not a leaf test file.
        if (relPath === "test/root.test.ts") continue;
        if (isFixturePath(relPath)) continue;
        discovered.push(relPath);
      }
    }
  };
  walk(rootDir);
  return discovered.sort();
}

function expandTargetIntoTestFiles(
  rootDir: string,
  rawTarget: string,
  allTestFiles: ReadonlySet<string>,
): string[] {
  const clean = normalizeRel(rawTarget);
  if (allTestFiles.has(clean)) {
    return [clean];
  }
  const full = path.join(rootDir, clean);
  if (!existsSync(full)) return [];
  const stat = statSync(full);
  if (!stat.isDirectory()) return [];
  const prefix = `${clean.replace(/\/+$/, "")}/`;
  const matched: string[] = [];
  for (const candidate of allTestFiles) {
    if (candidate.startsWith(prefix)) {
      matched.push(candidate);
    }
  }
  return matched;
}

function collectAutomaticCiOwnedTests(
  rootDir = REPO_ROOT,
  allFiles: readonly string[] = collectRepositoryTestFiles(rootDir),
): Map<string, Set<string>> {
  const fileSet = new Set(allFiles);
  const owners = new Map<string, Set<string>>();
  const recordOwner = (file: string, owner: string): void => {
    if (!fileSet.has(file)) return;
    let set = owners.get(file);
    if (!set) {
      set = new Set<string>();
      owners.set(file, set);
    }
    set.add(owner);
  };

  // 1. Unit coverage shards (executed by ci-unit-coverage in ci.yml)
  for (const shard of COVERAGE_SHARDS) {
    for (const shardPath of shard.paths) {
      for (const file of expandTargetIntoTestFiles(
        rootDir,
        shardPath,
        fileSet,
      )) {
        recordOwner(file, `coverage:${shard.label}`);
      }
    }
  }

  // 2. Prolog coverage runner (executed by prolog-unit-coverage in ci.yml)
  const rootPkg = JSON.parse(
    readFileSync(path.join(rootDir, "package.json"), "utf8"),
  ) as { scripts?: Record<string, string> };
  const prologScript = rootPkg.scripts?.["test:coverage:prolog"] ?? "";
  const testDirMatch = /--test-dir\s+([^\s"']+)/.exec(prologScript);
  if (testDirMatch?.[1]) {
    const prologDirPrefix = `${normalizeRel(testDirMatch[1]).replace(/\/+$/, "")}/`;
    for (const file of fileSet) {
      if (file.endsWith(".plt") && file.startsWith(prologDirPrefix)) {
        recordOwner(file, "ci:prolog-unit-coverage");
      }
    }
  }
  for (const testFlagMatch of prologScript.matchAll(/--test\s+([^\s"']+)/g)) {
    if (testFlagMatch[1]) {
      recordOwner(normalizeRel(testFlagMatch[1]), "ci:prolog-unit-coverage");
    }
  }

  // 3. Proof step manifests (executed by proof.yml on every PR and develop push)
  const proofStepsDir = path.join(rootDir, "proof", "steps");
  if (existsSync(proofStepsDir)) {
    for (const entry of readdirSync(proofStepsDir)) {
      if (!entry.endsWith(".json")) continue;
      const stepId = entry.replace(/\.json$/, "");
      const raw = readFileSync(path.join(proofStepsDir, entry), "utf8");
      for (const file of fileSet) {
        if (raw.includes(file)) {
          recordOwner(file, `proof:${stepId}`);
        }
      }
    }
  }

  // 4. Automatic GitHub Actions workflows (ci.yml, proof.yml, release-smoke.yml)
  // Manual-only workflow_dispatch files (such as mutation*.yml) are intentionally
  // excluded so a manual workflow can never mask an un-run PR test.
  for (const workflowRel of AUTOMATIC_CI_WORKFLOWS) {
    const workflowPath = path.join(rootDir, workflowRel);
    if (!existsSync(workflowPath)) continue;
    const content = readFileSync(workflowPath, "utf8");

    for (const file of fileSet) {
      if (content.includes(file)) {
        recordOwner(file, `workflow:${workflowRel}`);
      }
    }

    // Compiled packed E2E references: `$RUNNER_TEMP/kibi-e2e-packed-compiled/<name>.test.js`
    for (const match of content.matchAll(
      /kibi-e2e-(?:packed|local)-compiled\/([A-Za-z0-9._-]+\.test)\.js/g,
    )) {
      const stem = match[1];
      if (!stem) continue;
      for (const candidate of [
        `documentation/tests/e2e/packed/${stem}.ts`,
        `documentation/tests/e2e/${stem}.ts`,
      ]) {
        recordOwner(candidate, `workflow:${workflowRel}`);
      }
    }

    // `working-directory: packages/cli` + `tests/consumer tests/convergence tests/env`
    for (const subDir of ["consumer", "convergence", "env"]) {
      if (content.includes(`tests/${subDir}`)) {
        for (const file of expandTargetIntoTestFiles(
          rootDir,
          `packages/cli/tests/${subDir}`,
          fileSet,
        )) {
          recordOwner(file, `workflow:${workflowRel}`);
        }
      }
    }

    // Directory targets explicitly passed in ci.yml (e.g. `./test/host-matrix`, `./packages/plugin-sdk/tests`)
    for (const dirMatch of content.matchAll(
      /(?:^|\s)\.?\/?((?:packages|test|scripts)\/[A-Za-z0-9._/-]+)(?=\s|$|")/gm,
    )) {
      const target = dirMatch[1];
      if (!target) continue;
      for (const file of expandTargetIntoTestFiles(rootDir, target, fileSet)) {
        recordOwner(file, `workflow:${workflowRel}`);
      }
    }

    // `bun run --cwd packages/<pkg> test`
    for (const cwdMatch of content.matchAll(
      /bun run --cwd (packages\/[A-Za-z0-9._-]+) test/g,
    )) {
      const pkgDir = cwdMatch[1];
      if (!pkgDir) continue;
      for (const file of expandTargetIntoTestFiles(
        rootDir,
        `${pkgDir}/tests`,
        fileSet,
      )) {
        recordOwner(file, `workflow:${workflowRel}`);
      }
    }
  }

  return owners;
}

function findOrphanTests(
  allFiles: readonly string[],
  owners: ReadonlyMap<string, ReadonlySet<string>>,
): string[] {
  return allFiles.filter((file) => (owners.get(file)?.size ?? 0) === 0);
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
  const allTestFiles = collectRepositoryTestFiles();
  const owners = collectAutomaticCiOwnedTests(REPO_ROOT, allTestFiles);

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

  test("every *.test.*, *.spec.*, *.e2e.*, and *.plt file has an automatic PR/push CI owner", () => {
    const orphans = findOrphanTests(allTestFiles, owners);
    expect(orphans).toEqual([]);
  });

  test("every non-Prolog, non-E2E unit suite is wired into test/root.test.ts (or documented proof-only)", () => {
    const rootCovered = collectRootSuiteOwnedTests(REPO_ROOT, allTestFiles);
    // Proof-only long-running MCP handshake & Node-only parser JS contract tests:
    const explicitNonBunRootExceptions = new Set([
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

  test("findOrphanTests reports synthetic un-wired TS and Prolog test files", () => {
    const withSynthetics = [
      ...allTestFiles,
      "packages/cli/tests/forgotten-orphan.test.ts",
      "packages/core/tests/forgotten-orphan.plt",
    ];
    expect(findOrphanTests(withSynthetics, owners)).toEqual([
      "packages/cli/tests/forgotten-orphan.test.ts",
      "packages/core/tests/forgotten-orphan.plt",
    ]);
  });
});
