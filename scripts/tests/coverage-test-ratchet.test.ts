// executable_for TEST-coverage-only-test-ratchet
import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  findForbiddenCoverageTests,
  listAddedFiles,
  main,
  parseArguments,
} from "../check-no-new-coverage-tests.js";

const ROOT = path.resolve(import.meta.dir, "..", "..");
const SCRIPT = path.join(ROOT, "scripts", "check-no-new-coverage-tests.ts");

// A Git hook running these tests exports GIT_DIR and GIT_INDEX_FILE, which
// would point the temporary repositories back at this checkout.
const gitVariables = Object.keys(process.env).filter((key) =>
  key.startsWith("GIT_"),
);
for (const key of gitVariables) delete process.env[key];

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

function git(cwd: string, ...args: string[]): void {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr);
}

function write(cwd: string, file: string, body = `// ${file}\n`): void {
  mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
  writeFileSync(path.join(cwd, file), body);
}

function commit(cwd: string, message: string): void {
  git(cwd, "add", "-A");
  git(cwd, "commit", "-qm", message);
}

function repository(files: readonly string[]): string {
  const cwd = mkdtempSync(path.join(tmpdir(), "coverage-ratchet-"));
  roots.push(cwd);
  git(cwd, "init", "-q", "-b", "main");
  git(cwd, "config", "user.email", "test@example.com");
  git(cwd, "config", "user.name", "Test");
  git(cwd, "config", "commit.gpgsign", "false");
  for (const file of files) write(cwd, file);
  commit(cwd, "initial");
  return cwd;
}

/** Run `main` in process and capture what it prints. */
function run(argv: string[], cwd: string) {
  const out: string[] = [];
  const log = spyOn(console, "log").mockImplementation((line) => {
    out.push(String(line));
  });
  const error = spyOn(console, "error").mockImplementation((line) => {
    out.push(String(line));
  });
  try {
    return { status: main(argv, cwd), output: out.join("\n") };
  } finally {
    log.mockRestore();
    error.mockRestore();
  }
}

describe("coverage-only test ratchet", () => {
  test("refuses both coverage-only names and exempts coverage isolates", () => {
    expect(
      findForbiddenCoverageTests(
        [
          "t/derive.test.ts",
          "t/a.coverage.test.ts",
          "t/b-coverage.test.ts",
          "t/c.coverage.test.mjs",
          "scripts/x/coverage-isolates/d.coverage.test.ts",
          "coverage-isolates/e-coverage.test.ts",
          "t/coverage.test.ts",
          "t/test_obligations.plt",
        ].map((file) => ({ path: file })),
      ),
    ).toEqual([
      "t/a.coverage.test.ts",
      "t/b-coverage.test.ts",
      "t/c.coverage.test.mjs",
    ]);
  });

  test("--staged refuses added and renamed coverage-only tests", () => {
    const cwd = repository(["t/foo.test.ts"]);
    git(cwd, "mv", "t/foo.test.ts", "t/foo.coverage.test.ts");
    write(cwd, "t/bar-coverage.test.ts");
    git(cwd, "add", "-A");

    const result = run(["--staged"], cwd);

    expect(result.status).toBe(1);
    expect(result.output).toContain("t/foo.coverage.test.ts");
    expect(result.output).toContain("t/bar-coverage.test.ts");
  });

  test("moving or editing an existing coverage-only test passes", () => {
    const cwd = repository([
      "t/old.coverage.test.ts",
      "t/keep-coverage.test.ts",
    ]);
    git(cwd, "mv", "t/old.coverage.test.ts", "t/moved.coverage.test.ts");
    write(cwd, "t/keep-coverage.test.ts", "// edited\n");
    git(cwd, "add", "-A");

    expect(listAddedFiles({ staged: true, cwd })).toEqual([
      {
        path: "t/moved.coverage.test.ts",
        renamedFrom: "t/old.coverage.test.ts",
      },
    ]);
    expect(run(["--staged"], cwd).status).toBe(0);
  });

  test("a moved test rewritten beyond Git's rename detection is still moved", () => {
    const cwd = repository(["t/old/limit.coverage.test.ts"]);
    git(cwd, "checkout", "-qb", "feature");
    git(cwd, "rm", "-q", "t/old/limit.coverage.test.ts");
    write(cwd, "t/new/limit.coverage.test.ts", "export const other = 1;\n");
    git(cwd, "add", "-A");

    expect(listAddedFiles({ staged: true, cwd })).toEqual([
      {
        path: "t/new/limit.coverage.test.ts",
        renamedFrom: "t/old/limit.coverage.test.ts",
      },
    ]);
    expect(run(["--staged"], cwd).status).toBe(0);
    commit(cwd, "move and rewrite");
    expect(run(["--base", "main"], cwd).status).toBe(0);
  });

  test("one removed test accounts for one added test of its name", () => {
    const cwd = repository([
      "t/old/limit.coverage.test.ts",
      "t/gone.coverage.test.ts",
      "t/plain.test.ts",
    ]);
    git(cwd, "rm", "-q", "t/old/limit.coverage.test.ts");
    git(cwd, "rm", "-q", "t/plain.test.ts");
    write(cwd, "a/limit.coverage.test.ts", "export const first = 1;\n");
    write(cwd, "b/limit.coverage.test.ts", "export const second = 2;\n");
    write(cwd, "t/other.coverage.test.ts", "export const third = 3;\n");
    git(cwd, "add", "-A");

    const result = run(["--staged"], cwd);

    expect(result.status).toBe(1);
    expect(result.output).not.toContain("a/limit.coverage.test.ts");
    expect(result.output).toContain("b/limit.coverage.test.ts");
    expect(result.output).toContain("t/other.coverage.test.ts");
  });

  test("--base judges what the branch adds since it left the base", () => {
    const cwd = repository(["t/foo.test.ts"]);
    git(cwd, "checkout", "-qb", "feature");
    write(cwd, "t/ok.test.ts");
    commit(cwd, "ok");
    expect(run(["--base", "main"], cwd)).toEqual({
      status: 0,
      output:
        "OK: no new coverage-only test files (1 added or renamed file(s) checked).",
    });

    git(cwd, "mv", "t/foo.test.ts", "t/foo-coverage.test.ts");
    commit(cwd, "rename");
    expect(run(["--base", "main"], cwd).status).toBe(1);
    // Without a flag the base is the previous commit.
    expect(run([], cwd).status).toBe(1);
  });

  test("a merge commit is not refused for files the merged branch has", () => {
    const cwd = repository(["t/foo.test.ts"]);
    git(cwd, "checkout", "-qb", "other");
    write(cwd, "t/theirs.coverage.test.ts");
    commit(cwd, "theirs");
    git(cwd, "checkout", "-q", "main");
    write(cwd, "t/ours.test.ts");
    commit(cwd, "ours");
    git(cwd, "merge", "-q", "--no-ff", "--no-commit", "other");

    expect(run(["--staged"], cwd).status).toBe(0);

    write(cwd, "t/new.coverage.test.ts");
    git(cwd, "add", "-A");
    const result = run(["--staged"], cwd);
    expect(result.status).toBe(1);
    expect(result.output).toContain("t/new.coverage.test.ts");
    expect(result.output).not.toContain("t/theirs.coverage.test.ts");
  });

  test("bad arguments and an unknown ref fail the check", () => {
    const cwd = repository(["t/foo.test.ts"]);
    expect(() => parseArguments(["--base"])).toThrow("--base needs a Git ref");
    expect(() => parseArguments(["--base", "--staged"])).toThrow(
      "--base needs a Git ref",
    );
    expect(() => parseArguments(["--audit"])).toThrow("unknown argument");
    expect(() => parseArguments(["--staged", "--base", "main"])).toThrow(
      "cannot be combined",
    );
    const result = run(["--base", "missing-ref"], cwd);
    expect(result.status).toBe(1);
    expect(result.output).toContain("coverage-test check failed to run");
  });

  test("the command line exits 1 on a staged coverage-only test", () => {
    const cwd = repository(["t/foo.test.ts"]);
    write(cwd, "t/new.coverage.test.ts");
    git(cwd, "add", "-A");

    const result = spawnSync("bun", [SCRIPT, "--staged"], {
      cwd,
      encoding: "utf8",
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("t/new.coverage.test.ts");
  });

  test("the pre-commit hook and a job ci-required needs run the check", () => {
    const read = (file: string) => readFileSync(path.join(ROOT, file), "utf8");
    expect(read(".pre-commit-config.yaml")).toContain(
      "entry: bun scripts/check-no-new-coverage-tests.ts --staged",
    );
    const ci = Bun.YAML.parse(read(".github/workflows/ci.yml")) as {
      jobs: Record<string, { needs?: string[]; steps?: { run?: string }[] }>;
    };
    expect(ci.jobs["ci-required"]?.needs).toContain("ci-change-gate");
    expect(
      ci.jobs["ci-change-gate"]?.steps?.map((step) => step.run).join("\n"),
    ).toContain("bun scripts/check-no-new-coverage-tests.ts --base");
  });
});
