/*
 * E2E: the commit-time mutation check, run as a process against a staged
 * change in a throwaway clone of this repository.
 *
 * REQ-staged-mutation-scope, REQ-staged-mutation-blocks: the check mutates
 * only the changed lines of modules a Stryker lane gates, runs only the tests
 * that lane maps to them, and blocks the commit when a mutant survives or the
 * time limit passes. The clone gets this checkout's scripts/staged-mutation.ts
 * and stryker.staged.conf.mjs, the real lane configs and the real Stryker, and
 * each case stages its change there:
 *
 *   1. Nothing staged, then only a document staged: exit 0 at once, no Stryker
 *      run (no report, no sandbox).
 *   2. A new untested branch in packages/cli/src/decision-firmness.ts: exit 1,
 *      the surviving mutants are listed with file and line, and only the
 *      changed line is mutated.
 *   3. The same change with a 1 second time limit: exit 1, "timed out", the
 *      module named, and no Stryker process or sandbox left behind.
 *   4. A change to the module's own test file: the whole module is mutated
 *      with its mapped test and every mutant is killed, exit 0.
 *   5. KIBI_STAGED_MUTATION=0 skips a change that would otherwise fail.
 *   6. A merge in progress whose merged branch added the untested branch: the
 *      check skips what the merged branch brought in unchanged (exit 0, no
 *      Stryker run), and a new untested line written while merging is the
 *      only line it mutates (exit 1).
 *   7. A merge where one side moved a gated module and the other side added
 *      lines to it at its old path: nothing differs from every parent once
 *      the rename is followed, so exit 0 with no Stryker run, whichever side
 *      did the move.
 *   8. The branch check (`--base <ref>`, the CI backstop): commits the hook
 *      never saw. A branch that added the untested branch fails (exit 1) and
 *      lists only its own changed line, also once the base moved on with its
 *      own untested code and was merged into the branch (the pull request's
 *      merge commit); a branch that only merged the base, and one that
 *      changed only a document, pass with nothing to mutate and start no
 *      Stryker; KIBI_STAGED_MUTATION=0 does not skip it.
 *
 * Run via `bun run documentation/tests/e2e/staged-mutation.e2e.ts`. It takes
 * about half a minute and removes its clone when it finishes.
 */
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const REPO_ROOT = process.cwd();
const MODULE = "packages/cli/src/decision-firmness.ts";
const MODULE_TEST = "packages/cli/tests/decision-firmness.test.ts";
const SCRIPT_FILES = ["scripts/staged-mutation.ts", "stryker.staged.conf.mjs"];

function assert(condition: unknown, message: string): void {
  if (!condition) {
    console.error(`E2E FAILURE: ${message}`);
    process.exitCode = 1;
    throw new Error(message);
  }
}

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert(result.status === 0, `git ${args.join(" ")} failed: ${result.stderr}`);
  return result.stdout;
}

const clone = mkdtempSync(join(tmpdir(), "kibi-staged-mutation-e2e-"));
try {
  git(REPO_ROOT, "clone", "-q", "--shared", "--no-checkout", REPO_ROOT, clone);
  git(clone, "checkout", "-q", "HEAD");
  // Dependencies are not tracked: link them from this checkout.
  for (const dir of [
    ".",
    ...readdirSync(join(REPO_ROOT, "packages")).map((p) => `packages/${p}`),
  ]) {
    if (existsSync(join(REPO_ROOT, dir, "node_modules"))) {
      symlinkSync(
        join(REPO_ROOT, dir, "node_modules"),
        join(clone, dir, "node_modules"),
      );
    }
  }
  for (const file of SCRIPT_FILES)
    copyFileSync(join(REPO_ROOT, file), join(clone, file));

  const run = (env: Record<string, string> = {}, args: string[] = []) => {
    const started = Date.now();
    const result = spawnSync("bun", ["scripts/staged-mutation.ts", ...args], {
      cwd: clone,
      encoding: "utf8",
      env: { ...process.env, KIBI_TELEMETRY: "0", ...env },
    });
    return {
      code: result.status,
      out: `${result.stdout}${result.stderr}`,
      seconds: (Date.now() - started) / 1000,
    };
  };
  const reset = () => {
    git(clone, "reset", "-q");
    git(clone, "checkout", "-q", "--", ".");
    git(clone, "clean", "-qfd", "reports");
    // The checkout above restores the committed scripts: put this checkout's back.
    for (const file of SCRIPT_FILES)
      copyFileSync(join(REPO_ROOT, file), join(clone, file));
  };
  const sandboxes = () =>
    readdirSync(clone).filter((name) => name.startsWith(".stryker-tmp"));
  const strykerRan = () =>
    existsSync(join(clone, "reports/mutation/staged/mutation.json"));
  const stage = (file: string, edit: (text: string) => string) => {
    const path = join(clone, file);
    writeFileSync(path, edit(readFileSync(path, "utf8")));
    git(clone, "add", file);
  };
  const untestedBranch = (text: string) =>
    text.replace(
      "export function isFirmness(value: unknown): value is Firmness {\n",
      'export function isFirmness(value: unknown): value is Firmness {\n  if (value === "__untested") return true;\n',
    );
  assert(
    untestedBranch(readFileSync(join(clone, MODULE), "utf8")).includes(
      "__untested",
    ),
    "the planted branch did not apply",
  );

  // 1. Nothing in scope.
  let result = run();
  assert(
    result.code === 0 && result.out.trim() === "",
    `nothing staged: exit ${result.code}, output ${result.out}`,
  );
  assert(result.seconds < 2, `nothing staged took ${result.seconds}s`);
  stage("README.md", (text) => `${text}\n`);
  result = run();
  assert(
    result.code === 0 && !strykerRan() && sandboxes().length === 0,
    "a document alone must not start Stryker",
  );
  assert(result.seconds < 2, `a document alone took ${result.seconds}s`);
  reset();

  // 2. A new untested branch survives.
  stage(MODULE, untestedBranch);
  result = run();
  assert(
    result.code === 1,
    `untested branch: exit ${result.code}\n${result.out}`,
  );
  assert(
    /survived in the changed lines/.test(result.out),
    `no survivor header:\n${result.out}`,
  );
  const listed = [
    ...result.out.matchAll(
      /packages\/cli\/src\/decision-firmness\.ts:(\d+)\s+(\w+)/g,
    ),
  ];
  assert(
    listed.length > 0,
    `survivors not listed with file and line:\n${result.out}`,
  );
  const branchLine =
    readFileSync(join(clone, MODULE), "utf8")
      .split("\n")
      .findIndex((l) => l.includes("__untested")) + 1;
  assert(
    listed.every((m) => Number(m[1]) === branchLine),
    `a mutant outside the changed line ${branchLine}:\n${result.out}`,
  );
  assert(
    /1 module\(s\)/.test(result.out),
    `scope line missing:\n${result.out}`,
  );
  assert(sandboxes().length === 0, `sandbox left behind: ${sandboxes()}`);

  // 3. The time limit fails closed and cleans up.
  result = run({ KIBI_STAGED_MUTATION_TIMEOUT: "1" });
  assert(
    result.code === 1 &&
      /timed out after 1s/.test(result.out) &&
      result.out.includes(MODULE),
    `timeout: exit ${result.code}\n${result.out}`,
  );
  assert(
    sandboxes().length === 0,
    `sandbox left behind after timeout: ${sandboxes()}`,
  );
  const stray = spawnSync("pgrep", ["-f", clone], {
    encoding: "utf8",
  }).stdout.trim();
  assert(stray === "", `processes left running:\n${stray}`);

  // 5. The opt-out skips it.
  result = run({ KIBI_STAGED_MUTATION: "0" });
  assert(
    result.code === 0 && /skipped/.test(result.out),
    `opt-out: exit ${result.code}\n${result.out}`,
  );
  reset();

  // 4. A change to the module's own test mutates the whole module; all killed.
  stage(MODULE_TEST, (text) => `${text}\n// staged\n`);
  result = run();
  assert(result.code === 0, `test change: exit ${result.code}\n${result.out}`);
  assert(/all killed/.test(result.out), `no success summary:\n${result.out}`);
  const mutants = Number(/(\d+) mutant\(s\)/.exec(result.out)?.[1] ?? 0);
  assert(mutants > 20, `the whole module was not mutated: ${mutants} mutants`);
  reset();

  // 6. A merge checks only what differs from every parent.
  const commit = (message: string) =>
    git(
      clone,
      "-c",
      "user.name=e2e",
      "-c",
      "user.email=e2e@example.invalid",
      "commit",
      "-q",
      "--no-verify",
      "-m",
      message,
    );
  const base = git(clone, "rev-parse", "HEAD").trim();
  git(clone, "checkout", "-q", "-b", "e2e-merged", base);
  stage(MODULE, untestedBranch);
  commit("merged side");
  git(clone, "checkout", "-q", "-B", "e2e-target", base);
  stage("README.md", (text) => `${text}\n`);
  commit("target side");
  git(
    clone,
    "-c",
    "user.name=e2e",
    "-c",
    "user.email=e2e@example.invalid",
    "merge",
    "-q",
    "--no-ff",
    "--no-commit",
    "e2e-merged",
  );
  // The report of an earlier case is ignored by git, so clean leaves it.
  rmSync(join(clone, "reports/mutation/staged/mutation.json"), { force: true });
  result = run();
  assert(
    result.code === 0 && /merge commit/.test(result.out) && !strykerRan(),
    `merge of a checked branch: exit ${result.code}\n${result.out}`,
  );
  stage(MODULE, (text) =>
    text.replace(
      "export function carriesFirmness(type: unknown): boolean {\n",
      'export function carriesFirmness(type: unknown): boolean {\n  if (type === "__merge") return true;\n',
    ),
  );
  result = run();
  const mergeLine =
    readFileSync(join(clone, MODULE), "utf8")
      .split("\n")
      .findIndex((l) => l.includes("__merge")) + 1;
  const mergeListed = [
    ...result.out.matchAll(
      /packages\/cli\/src\/decision-firmness\.ts:(\d+)\s+(\w+)/g,
    ),
  ];
  assert(
    result.code === 1 &&
      mergeListed.length > 0 &&
      mergeListed.every((m) => Number(m[1]) === mergeLine),
    `a line written while merging (line ${mergeLine}) must be the only one mutated: exit ${result.code}\n${result.out}`,
  );
  git(clone, "merge", "--abort");

  // 7. A rename on either side is followed to the file's path in each parent.
  const MOVED_FROM = "packages/plugin-search-hints/src/model.ts";
  const MOVED_TO = "packages/plugin-search-hints/src/model-moved.ts";
  const addLines = (text: string) =>
    `${text}export function e2eSideOnly(x: number): number {\n  return x > 1 ? 1 : 0;\n}\n`;
  for (const moverIsTarget of [true, false]) {
    git(clone, "checkout", "-q", "-B", "e2e-edit", base);
    stage(MOVED_FROM, addLines);
    commit("edit at the old path");
    git(clone, "checkout", "-q", "-B", "e2e-move", base);
    git(clone, "mv", MOVED_FROM, MOVED_TO);
    commit("move");
    const [target, merging] = moverIsTarget
      ? ["e2e-move", "e2e-edit"]
      : ["e2e-edit", "e2e-move"];
    git(clone, "checkout", "-q", target);
    git(
      clone,
      "-c",
      "user.name=e2e",
      "-c",
      "user.email=e2e@example.invalid",
      "merge",
      "-q",
      "--no-ff",
      "--no-commit",
      merging,
    );
    rmSync(join(clone, "reports/mutation/staged/mutation.json"), {
      force: true,
    });
    result = run({ KIBI_STAGED_MUTATION_TIMEOUT: "60" });
    assert(
      result.code === 0 && /merge commit/.test(result.out) && !strykerRan(),
      `merge across a rename (${moverIsTarget ? "target" : "merged side"} moved the file): exit ${result.code}\n${result.out}`,
    );
    git(clone, "merge", "--abort");
  }

  // 8. The branch check judges the branch's own changes against its merge base.
  const mergeBranch = (message: string, into: string) =>
    git(
      clone,
      "-c",
      "user.name=e2e",
      "-c",
      "user.email=e2e@example.invalid",
      "merge",
      "-q",
      "--no-edit",
      "-m",
      message,
      into,
    );
  git(clone, "checkout", "-q", "-B", "e2e-pr", base);
  stage(MODULE, untestedBranch);
  commit("pull request commit that skipped the hook");
  git(clone, "checkout", "-q", "-B", "e2e-develop", base);
  stage(MODULE, (text) =>
    text.replace(
      "export function effectiveFirmness(",
      'export function developOnly(value: unknown): boolean {\n  return value === "__develop";\n}\n\nexport function effectiveFirmness(',
    ),
  );
  commit("develop moves on with its own untested code");
  git(clone, "checkout", "-q", "-B", "e2e-pr-merge", "e2e-pr");
  mergeBranch("test merge of the pull request", "e2e-develop");
  const prLine =
    readFileSync(join(clone, MODULE), "utf8")
      .split("\n")
      .findIndex((l) => l.includes("__untested")) + 1;
  for (const branch of ["e2e-pr", "e2e-pr-merge"]) {
    git(clone, "checkout", "-q", branch);
    rmSync(join(clone, "reports/mutation/staged/mutation.json"), {
      force: true,
    });
    result = run({ KIBI_STAGED_MUTATION: "0" }, ["--base", "e2e-develop"]);
    const prListed = [
      ...result.out.matchAll(
        /packages\/cli\/src\/decision-firmness\.ts:(\d+)\s+(\w+)/g,
      ),
    ];
    assert(
      result.code === 1 &&
        /survived in the changed lines/.test(result.out) &&
        prListed.length > 0 &&
        prListed.every((m) => Number(m[1]) === prLine),
      `branch ${branch}: only line ${prLine} may be mutated: exit ${result.code}\n${result.out}`,
    );
    assert(sandboxes().length === 0, `sandbox left behind: ${sandboxes()}`);
  }
  git(clone, "checkout", "-q", "-B", "e2e-only-merge", base);
  mergeBranch("merge of the base", "e2e-develop");
  rmSync(join(clone, "reports/mutation/staged/mutation.json"), { force: true });
  result = run({}, ["--base", "e2e-develop"]);
  assert(
    result.code === 0 && /no changed file to mutate/.test(result.out),
    `a branch that only merged its base: exit ${result.code}\n${result.out}`,
  );
  assert(!strykerRan(), "a branch that only merged its base started Stryker");
  git(clone, "checkout", "-q", "-B", "e2e-docs", base);
  stage("README.md", (text) => `${text}\n`);
  commit("document only");
  mergeBranch("merge of the base", "e2e-develop");
  result = run({}, ["--base", "e2e-develop"]);
  assert(
    result.code === 0 &&
      /no changed line in a module a lane gates/.test(result.out) &&
      !strykerRan(),
    `a branch that changed only a document: exit ${result.code}\n${result.out}`,
  );
  console.log("staged-mutation e2e: ok");
} finally {
  rmSync(clone, { recursive: true, force: true });
}
