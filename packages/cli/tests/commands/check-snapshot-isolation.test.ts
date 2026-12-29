import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
// executable_for TEST-source-analysis-v2-contract
import {
  SYMBOLS_MANIFEST_COMMENT_BLOCK,
  keepCanonicalManifest,
} from "../../src/utils/symbols-manifest-canonical.js";

const kibiCli = resolve(import.meta.dir, "../../src/cli.ts");
const roots: string[] = [];

function git(root: string, ...args: string[]): void {
  execFileSync("git", args, { cwd: root, stdio: "pipe" });
}

function write(root: string, relativePath: string, content: string): void {
  const target = join(root, relativePath);
  mkdirSync(dirname(target), { recursive: true });
  // The gate refuses a manifest out of its canonical layout.
  writeFileSync(
    target,
    relativePath === ".kb/symbols.yaml"
      ? keepCanonicalManifest(undefined, content)
      : content,
  );
}

function kibi(root: string, ...args: string[]) {
  const result = spawnSync("bun", [kibiCli, ...args], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, KB_PATH: ".kb/branches/main" },
  });
  return {
    exitCode: result.status,
    output: `${result.stdout ?? ""}\n${result.stderr ?? ""}`,
  };
}

// The helper's requirement link and its test coverage, from the manifest.
const MANIFEST =
  `${SYMBOLS_MANIFEST_COMMENT_BLOCK}` +
  "symbols:\n  - id: SYM-snapshot\n    title: owned\n    sourceFile: src/owned.test.ts\n    status: active\n    relationships:\n      - type: implements\n        target: REQ-snapshot\n      - type: covered_by\n        target: TEST-snapshot\n";
const TEST =
  "---\nid: TEST-snapshot\ntitle: Snapshot test\nstatus: passing\nlinks:\n  - type: validates\n    target: REQ-snapshot\n---\n\nFixture test: it checks that the owned helper returns its value, so the manifest link has qualifying coverage.\n";

function fixture(): string {
  const root = mkdtempSync(join(tmpdir(), "kibi-check-snapshot-"));
  roots.push(root);
  git(root, "init", "-b", "main");
  git(root, "config", "user.name", "Snapshot Test");
  git(root, "config", "user.email", "snapshot@example.test");
  expect(kibi(root, "init").exitCode).toBe(0);
  write(
    root,
    ".kb/requirements/REQ-snapshot.md",
    "---\nid: REQ-snapshot\ntitle: Snapshot ownership\nstatus: open\nfirmness: default\n---\n\nThe test helper has an owner.\n",
  );
  write(root, "src/owned.test.ts", "export function owned() { return 1; }\n");
  write(root, ".kb/symbols.yaml", MANIFEST);
  write(root, ".kb/tests/TEST-snapshot.md", TEST);
  git(
    root,
    "add",
    ".kb/tests/TEST-snapshot.md",
    ".kb/requirements/REQ-snapshot.md",
    ".kb/symbols.yaml",
    "src/owned.test.ts",
  );
  git(root, "commit", "-m", "baseline", "--no-verify");
  write(root, "src/owned.test.ts", "export function owned() { return 2; }\n");
  git(root, "add", "src/owned.test.ts");
  return root;
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("public staged check uses one captured code and knowledge tree", () => {
  test("invalid working knowledge cannot break a valid index", () => {
    const root = fixture();
    const baseline = kibi(root, "check", "--staged", "--format", "json");
    expect(baseline.exitCode).toBe(0);

    write(
      root,
      ".kb/requirements/REQ-snapshot.md",
      "invalid working markdown\n",
    );
    const withBadWorktree = kibi(root, "check", "--staged", "--format", "json");
    expect(withBadWorktree.exitCode).toBe(0);
    expect(withBadWorktree.output).not.toContain("invalid working markdown");
  }, 30_000);

  test("valid working knowledge cannot repair a missing index endpoint", () => {
    const root = fixture();
    git(root, "rm", "--cached", ".kb/requirements/REQ-snapshot.md");
    const missingIndexRequirement = kibi(
      root,
      "check",
      "--staged",
      "--format",
      "json",
    );
    expect(missingIndexRequirement).toMatchObject({ exitCode: 1 });
    expect(missingIndexRequirement.output).toContain(
      "SYM-snapshot implements REQ-snapshot, but the staged knowledge does not hold both.",
    );

    git(root, "add", ".kb/requirements/REQ-snapshot.md");
    const repairedIndex = kibi(root, "check", "--staged", "--format", "json");
    expect(repairedIndex.exitCode).toBe(0);
  }, 30_000);

  test("a staged typed relationship cannot borrow an endpoint from the worktree", () => {
    const root = fixture();
    git(root, "restore", "--staged", "src/owned.test.ts");
    git(root, "rm", "--cached", ".kb/requirements/REQ-snapshot.md");
    write(
      root,
      ".kb/symbols.yaml",
      "symbols:\n  - id: SYM-snapshot\n    title: owned\n    sourceFile: src/owned.test.ts\n    status: active\n    relationships:\n      - type: implements\n        target: REQ-snapshot\n",
    );
    git(root, "add", ".kb/symbols.yaml");

    const missingEndpoint = kibi(root, "check", "--staged", "--format", "json");
    expect(missingEndpoint.exitCode).toBe(1);
    expect(missingEndpoint.output).toContain(
      "SYM-snapshot implements REQ-snapshot, but the staged knowledge does not hold both.",
    );
  }, 30_000);

  test("manifest-only granularity uses captured source when the worktree differs", () => {
    const root = mkdtempSync(join(tmpdir(), "kibi-check-source-snapshot-"));
    roots.push(root);
    git(root, "init", "-b", "main");
    git(root, "config", "user.name", "Snapshot Test");
    git(root, "config", "user.email", "snapshot@example.test");
    expect(kibi(root, "init").exitCode).toBe(0);
    write(
      root,
      ".kb/requirements/REQ-snapshot.md",
      "---\nid: REQ-snapshot\ntitle: Snapshot ownership\nstatus: open\n---\n\nThe helper has an owner.\n",
    );
    write(root, "src/owned.ts", "export function owned() { return 1; }\n");
    git(root, "add", ".kb/requirements/REQ-snapshot.md", "src/owned.ts");
    git(root, "commit", "-m", "baseline", "--no-verify");
    write(
      root,
      ".kb/symbols.yaml",
      "symbols:\n  - id: SYM-coarse\n    title: owned.ts\n    sourceFile: src/owned.ts\n    links:\n      - REQ-snapshot\n    status: active\n",
    );
    git(root, "add", ".kb/symbols.yaml");

    const baseline = kibi(root, "check", "--staged", "--format", "json");
    expect(baseline.exitCode).toBe(1);
    expect(baseline.output).toContain("symbol_granularity_violation");

    write(root, "src/owned.ts", "export interface Idle { value: string }\n");
    const withChangedWorktree = kibi(
      root,
      "check",
      "--staged",
      "--format",
      "json",
    );
    expect(withChangedWorktree.exitCode).toBe(1);
    expect(withChangedWorktree.output).toContain(
      "symbol_granularity_violation",
    );
  }, 30_000);

  test("symbol coverage judges the captured scenario graph, not the worktree", () => {
    const root = mkdtempSync(join(tmpdir(), "kibi-check-coverage-snapshot-"));
    roots.push(root);
    git(root, "init", "-b", "main");
    git(root, "config", "user.name", "Snapshot Test");
    git(root, "config", "user.email", "snapshot@example.test");
    expect(kibi(root, "init").exitCode).toBe(0);
    write(
      root,
      ".kb/requirements/REQ-snapshot.md",
      "---\nid: REQ-snapshot\ntitle: Snapshot ownership\nstatus: open\nlinks:\n  - type: specified_by\n    target: SCEN-snapshot\n---\n\nThe helper has an owner.\n",
    );
    write(
      root,
      ".kb/scenarios/SCEN-snapshot.md",
      "---\nid: SCEN-snapshot\ntitle: Snapshot scenario\nstatus: active\n---\n\nThe helper runs.\n",
    );
    const directTest =
      "---\nid: TEST-snapshot\ntitle: Snapshot test\nstatus: active\nlinks:\n  - type: validates\n    target: REQ-snapshot\n---\n\nChecks the helper.\n";
    write(root, ".kb/tests/TEST-snapshot.md", directTest);
    write(root, "src/owned.ts", "export function owned() { return 1; }\n");
    write(
      root,
      ".kb/symbols.yaml",
      "symbols:\n  - id: SYM-owned\n    title: owned\n    sourceFile: src/owned.ts\n    status: active\n    links:\n      - REQ-snapshot\n",
    );
    git(root, "add", ".");
    git(root, "commit", "-m", "baseline", "--no-verify");

    // Coverage through a test that verifies the requirement directly does
    // not count while the requirement has a scenario.
    write(
      root,
      ".kb/symbols.yaml",
      "symbols:\n  - id: SYM-owned\n    title: owned\n    sourceFile: src/owned.ts\n    status: active\n    links:\n      - REQ-snapshot\n      - type: covered_by\n        target: TEST-snapshot\n",
    );
    git(root, "add", ".kb/symbols.yaml");
    const direct = kibi(root, "check", "--staged");
    expect(direct.exitCode).toBe(1);
    expect(direct.output).toContain("[symbol-coverage] SYM-owned");

    // A scenario-backed test in the worktree cannot repair the index.
    write(
      root,
      ".kb/tests/TEST-snapshot.md",
      directTest.replace("target: REQ-snapshot", "target: SCEN-snapshot"),
    );
    const worktreeOnly = kibi(root, "check", "--staged");
    expect(worktreeOnly.exitCode).toBe(1);
    expect(worktreeOnly.output).toContain("[symbol-coverage] SYM-owned");

    git(root, "add", ".kb/tests/TEST-snapshot.md");
    const staged = kibi(root, "check", "--staged");
    expect(staged.output).not.toContain("symbol-coverage");
    expect(staged.exitCode).toBe(0);
  }, 30_000);

  test("an unborn repository checks the staged tree against an empty base", () => {
    const root = mkdtempSync(join(tmpdir(), "kibi-check-unborn-"));
    roots.push(root);
    git(root, "init", "-b", "main");
    git(root, "config", "user.name", "Snapshot Test");
    git(root, "config", "user.email", "snapshot@example.test");
    expect(kibi(root, "init").exitCode).toBe(0);
    write(
      root,
      ".kb/requirements/REQ-snapshot.md",
      "---\nid: REQ-snapshot\ntitle: Snapshot ownership\nstatus: open\n---\n\nThe test helper has an owner.\n\n## Context\n\nFixture requirement: the first commit of an unborn repository is checked against an empty base tree.\n",
    );
    write(root, "src/owned.test.ts", "export function owned() { return 1; }\n");
    write(root, ".kb/symbols.yaml", MANIFEST);
    write(root, ".kb/tests/TEST-snapshot.md", TEST);
    git(
      root,
      "add",
      ".kb/tests/TEST-snapshot.md",
      ".kb/requirements/REQ-snapshot.md",
      ".kb/symbols.yaml",
      "src/owned.test.ts",
    );

    const result = kibi(root, "check", "--staged", "--format", "json");
    expect(result).toMatchObject({ exitCode: 0 });
    expect(result.output).toContain("src/owned.test.ts");
  }, 30_000);
});
