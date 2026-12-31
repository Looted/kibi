#!/usr/bin/env bun
/*
 * Which test files does pull-request CI actually run?
 *
 * Ownership is read from the commands CI executes, never from a mention of a
 * path: the `run:` scripts of every workflow triggered by `pull_request`
 * (with their working directories and the package scripts they call) and the
 * proofs `kibi prove --all` selects, when such a workflow runs it. A path in
 * a comment, a `working-directory`, a workflow that pull requests never
 * trigger, or a job or step whose `if:` never holds on a pull request owns
 * nothing.
 */

import {
  existsSync,
  readFileSync,
  readdirSync,
  realpathSync,
  statSync,
} from "node:fs";
import path from "node:path";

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
/** What `bun test <directory>` and `node --test` pick up by themselves. */
const DISCOVERABLE_RE = /[._](?:test|spec)\.[cm]?[jt]sx?$/;
/** Flags whose next argument is a value, not a test target. */
const VALUE_FLAGS = new Set([
  "--config",
  "--coverage-dir",
  "--coverage-reporter",
  "--max-concurrency",
  "--preload",
  "--reporter",
  "--reporter-outfile",
  "--shard",
  "--test-name-pattern",
  "--test-reporter",
  "--timeout",
  "-t",
]);

/** `kibi prove` options that run nothing or only part of `--all`. */
const NARROWS_PROVE =
  /^--(?:list|test|requirement|integration|integration-except|stale|expiring-within)(?:=|$)/;

export type CoverageShard = Readonly<{
  label: string;
  paths: readonly string[];
}>;

export type OwnershipOptions = Readonly<{
  /** Shards of scripts/run-unit-coverage.ts, run when CI calls that script. */
  unitShards?: readonly CoverageShard[];
}>;

function posix(filePath: string): string {
  return filePath.replaceAll("\\", "/").replace(/^\.\//, "");
}

/** Every test file in the repository, fixtures and generated trees excluded. */
export function collectRepositoryTestFiles(rootDir: string): string[] {
  const discovered: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (IGNORED_DIRECTORIES.has(entry.name)) continue;
      const fullPath = path.join(dir, entry.name);
      const relPath = posix(path.relative(rootDir, fullPath));
      if (/(?:^|\/)tests?\/fixtures(?:\/|$)/.test(relPath)) continue;
      if (entry.isDirectory()) walk(fullPath);
      // test/root.test.ts orchestrates the unit batches; it is not a suite.
      else if (
        entry.isFile() &&
        TEST_FILE_RE.test(entry.name) &&
        relPath !== "test/root.test.ts"
      )
        discovered.push(relPath);
    }
  };
  walk(rootDir);
  return discovered.sort();
}

/**
 * Split a shell script into commands, each a list of words. Comments are
 * dropped, backslash continuations joined and quotes removed. This covers the
 * plain command lines workflows use; it does not expand variables.
 */
function shellCommands(script: string): string[][] {
  const commands: string[][] = [];
  let words: string[] = [];
  let word = "";
  let quoted = false;
  let quote = "";
  const endWord = (): void => {
    if (word !== "" || quoted) words.push(word);
    word = "";
    quoted = false;
  };
  const endCommand = (): void => {
    endWord();
    if (words.length > 0) commands.push(words);
    words = [];
  };
  const text = script.replaceAll(/\\\r?\n/g, " ");
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index] ?? "";
    if (quote !== "") {
      if (char === quote) quote = "";
      else word += char;
    } else if (char === '"' || char === "'") {
      quote = char;
      quoted = true;
    } else if (char === "#" && word === "" && !quoted) {
      while (index + 1 < text.length && text[index + 1] !== "\n") index += 1;
    } else if (/[\n;|&()]/.test(char)) {
      endCommand();
    } else if (/\s/.test(char)) {
      endWord();
    } else {
      word += char;
    }
  }
  endCommand();
  return commands;
}

type Context = Readonly<{
  rootDir: string;
  files: ReadonlySet<string>;
  unitShards: readonly CoverageShard[];
  record: (file: string) => void;
  onProve: () => void;
  /** Package scripts already expanded, so a recursive script terminates. */
  seenScripts: Set<string>;
}>;

/** Record the test files a path or glob argument selects from `cwd`. */
function recordTarget(
  context: Context,
  cwd: string,
  argument: string,
  discover: RegExp = DISCOVERABLE_RE,
): void {
  const compiled =
    /kibi-e2e-(packed|local)-compiled\/([A-Za-z0-9._-]+\.test)\.js$/.exec(
      argument,
    );
  if (compiled) {
    const folder = compiled[1] === "packed" ? "packed/" : "";
    context.record(`documentation/tests/e2e/${folder}${compiled[2]}.ts`);
    return;
  }
  const relative = posix(path.posix.join(cwd, posix(argument)));
  if (context.files.has(relative)) {
    context.record(relative);
    return;
  }
  if (relative.includes("*")) {
    const glob = new Bun.Glob(relative);
    for (const file of context.files)
      if (glob.match(file)) context.record(file);
    return;
  }
  const full = path.join(context.rootDir, relative);
  if (!existsSync(full) || !statSync(full).isDirectory()) return;
  const prefix = relative === "." ? "" : `${relative.replace(/\/+$/, "")}/`;
  for (const file of context.files) {
    if (file.startsWith(prefix) && discover.test(file)) context.record(file);
  }
}

function positionals(args: readonly string[]): string[] {
  const found: string[] = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? "";
    if (VALUE_FLAGS.has(arg)) index += 1;
    else if (!arg.startsWith("-")) found.push(arg);
  }
  return found;
}

/** `--cwd <dir>` / `--cwd=<dir>` moves the directory a bun command runs in. */
function takeCwd(
  cwd: string,
  args: readonly string[],
): { cwd: string; args: string[] } {
  const rest: string[] = [];
  let next = cwd;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? "";
    if (arg === "--cwd")
      next = path.posix.join(cwd, posix(args[++index] ?? "."));
    else if (arg.startsWith("--cwd="))
      next = path.posix.join(cwd, posix(arg.slice(6)));
    else rest.push(arg);
  }
  return { cwd: next, args: rest };
}

function packageScript(
  context: Context,
  cwd: string,
  name: string,
): string | undefined {
  const manifest = path.join(context.rootDir, cwd, "package.json");
  if (!existsSync(manifest)) return undefined;
  const parsed = JSON.parse(readFileSync(manifest, "utf8")) as {
    scripts?: Record<string, string>;
  };
  return parsed.scripts?.[name];
}

/** Record what one command runs. */
function runCommand(
  context: Context,
  cwd: string,
  command: readonly string[],
): void {
  let words = [...command];
  // Leading `VAR=value`, shell keywords and wrappers do not change the program.
  while (
    words.length > 0 &&
    /^(?:[A-Za-z_][A-Za-z0-9_]*=.*|if|then|else|do|!|exec|time|env)$/.test(
      words[0] ?? "",
    )
  )
    words = words.slice(1);
  const [program = "", ...rest] = words;

  if (
    words.includes("prove") &&
    words.some((word) => /(?:^|\/|\$)(?:kibi|KIBI_CLI)$/.test(word))
  ) {
    // `--list` runs nothing and a selector leaves tests out.
    if (
      words.includes("--all") &&
      !words.some((word) => NARROWS_PROVE.test(word))
    )
      context.onProve();
    return;
  }

  if (program === "swipl") {
    for (let index = 0; index < rest.length; index += 1) {
      const arg = rest[index] ?? "";
      if (arg === "--test-dir") {
        const dir = posix(path.posix.join(cwd, posix(rest[++index] ?? "")));
        for (const file of context.files) {
          if (file.startsWith(`${dir}/`) && file.endsWith(".plt"))
            context.record(file);
        }
      } else if (arg.endsWith(".plt")) recordTarget(context, cwd, arg);
    }
    return;
  }

  if (program !== "bun" && program !== "node") return;
  const moved = takeCwd(cwd, rest);
  let args = moved.args;
  if (args[0] === "test" && program === "bun") {
    const targets = positionals(args.slice(1));
    if (targets.length === 0) recordTarget(context, moved.cwd, ".");
    for (const target of targets) recordTarget(context, moved.cwd, target);
    return;
  }
  if (program === "node" && args.includes("--test")) {
    for (const target of positionals(args))
      recordTarget(context, moved.cwd, target);
    return;
  }
  if (args[0] === "run" && program === "bun") args = args.slice(1);
  const scriptAt = args.findIndex((arg) => !arg.startsWith("-"));
  if (scriptAt < 0) return;
  const script = args[scriptAt] ?? "";
  const scriptArgs = args.slice(scriptAt + 1);

  const body = packageScript(context, moved.cwd, script);
  if (body !== undefined) {
    const key = `${moved.cwd}:${script}:${scriptArgs.join(" ")}`;
    if (context.seenScripts.has(key)) return;
    context.seenScripts.add(key);
    const commands = shellCommands(body);
    // Arguments given to `bun run` are appended to the last command.
    const last = commands.length - 1;
    for (const [index, inner] of commands.entries()) {
      runCommand(
        context,
        moved.cwd,
        index === last ? [...inner, ...scriptArgs] : inner,
      );
    }
    return;
  }

  const name = path.posix.basename(posix(script));
  if (name === "run-unit-coverage.ts") {
    // `--merge` only combines the reports the partitions already produced.
    if (scriptArgs.some((arg) => arg.startsWith("--merge"))) return;
    for (const shard of context.unitShards) {
      for (const target of shard.paths)
        recordTarget(context, moved.cwd, target);
    }
  } else if (name === "run-packed-e2e.mjs") {
    for (const target of positionals(scriptArgs).slice(1))
      recordTarget(context, moved.cwd, target);
  } else if (name === "run-proof-packed-e2e.mjs") {
    for (const target of positionals(scriptArgs))
      recordTarget(context, moved.cwd, target);
  } else if (name === "run-owned-engine-tests.mjs") {
    runCommand(
      context,
      moved.cwd,
      scriptArgs.slice(scriptArgs.indexOf("--") + 1),
    );
  } else if (name === "run-zcode-proof.mjs") {
    recordTarget(context, moved.cwd, "packages/zcode/tests");
  } else if (TEST_FILE_RE.test(name)) {
    recordTarget(context, moved.cwd, script);
  }
}

/*
 * Can a workflow `if:` hold on a pull request? Only the forms handled here are
 * decided. A condition that depends on anything else is treated as never
 * holding, so a step behind it owns no test until the form is added.
 */

/** `maybe` differs between pull requests; `unknown` cannot be decided. */
type Truth = "yes" | "no" | "maybe" | "unknown";

type ConditionScope = Readonly<{
  /** `env:` blocks, the closest first. */
  env?: ReadonlyArray<Readonly<Record<string, unknown>> | undefined>;
  matrix?: Readonly<Record<string, unknown>> | undefined;
  /** Whether a job this one needs can run on a pull request. */
  jobRuns?: (job: string) => boolean;
}>;

type Operand =
  | Readonly<{ kind: "literal"; value: string | number | boolean | null }>
  | Readonly<{ kind: "context"; name: string }>;

const TOKEN_RE =
  /\s*(?:(&&|\|\||==|!=|!|\(|\)|,)|'((?:[^']|'')*)'|(-?\d+(?:\.\d+)?)|([A-Za-z_][\w.*-]*))/y;

type Token = Readonly<{
  kind: "operator" | "string" | "number" | "name";
  text: string;
}>;

function tokenize(source: string): Token[] | undefined {
  const tokens: Token[] = [];
  const text = source.trim();
  TOKEN_RE.lastIndex = 0;
  while (TOKEN_RE.lastIndex < text.length) {
    const match = TOKEN_RE.exec(text);
    if (match === null) return undefined;
    const [, operator, string, number, name] = match;
    if (operator !== undefined)
      tokens.push({ kind: "operator", text: operator });
    else if (string !== undefined)
      tokens.push({ kind: "string", text: string.replaceAll("''", "'") });
    else if (number !== undefined)
      tokens.push({ kind: "number", text: number });
    else tokens.push({ kind: "name", text: name ?? "" });
  }
  return tokens;
}

function not(value: Truth): Truth {
  if (value === "yes") return "no";
  return value === "no" ? "yes" : value;
}

function and(left: Truth, right: Truth): Truth {
  if (left === "no" || right === "no") return "no";
  if (left === "unknown" || right === "unknown") return "unknown";
  return left === "yes" && right === "yes" ? "yes" : "maybe";
}

function or(left: Truth, right: Truth): Truth {
  return not(and(not(left), not(right)));
}

const STATUS_FUNCTIONS: Readonly<Record<string, Truth>> = {
  always: "yes",
  success: "yes",
  cancelled: "no",
  failure: "no",
};

function known(value: boolean): Truth {
  return value ? "yes" : "no";
}

/** `context == literal` on a pull request. */
function equals(scope: ConditionScope, name: string, literal: string): Truth {
  if (name === "github.event_name") return known(literal === "pull_request");
  if (name === "github.ref")
    return literal.startsWith("refs/heads/") ? "no" : "unknown";
  if (name === "github.actor")
    return literal === "nektos/act" ? "no" : "unknown";
  if (name === "github.base_ref" || name === "github.head_ref") return "maybe";
  if (name === "runner.os")
    return ["Linux", "Windows", "macOS"].includes(literal) ? "maybe" : "no";

  const need = /^needs\.([\w-]+)\.(result|outputs\.[\w-]+)$/.exec(name);
  if (need) {
    if (need[2] !== "result") return "maybe";
    if (literal === "failure" || literal === "cancelled") return "no";
    if (literal === "success" && scope.jobRuns?.(need[1] ?? "") === false)
      return "no";
    return "maybe";
  }

  if (name.startsWith("matrix.")) {
    const key = name.slice("matrix.".length);
    const include = scope.matrix?.include;
    const values = [
      ...[scope.matrix?.[key] ?? []].flat(),
      ...(Array.isArray(include) ? include : [include ?? []])
        .flat()
        .flatMap((row) =>
          typeof row === "string"
            ? [row]
            : row?.[key] === undefined
              ? []
              : [row[key]],
        ),
    ].map(String);
    // A value or a row written as an expression is known only when CI runs.
    if (values.length === 0 || values.some((value) => value.includes("${{")))
      return "unknown";
    if (!values.includes(literal)) return "no";
    return values.every((value) => value === literal) ? "yes" : "maybe";
  }

  if (name.startsWith("env.")) {
    const key = name.slice("env.".length);
    const value = scope.env?.find((block) => block?.[key] !== undefined)?.[key];
    if (value === undefined) return "unknown";
    const text = String(value);
    if (!text.includes("${{")) return known(text === literal);
    return /^\$\{\{\s*needs\.[\w-]+\.outputs\.[\w-]+\s*\}\}$/.test(text)
      ? "maybe"
      : "unknown";
  }
  return "unknown";
}

function compare(scope: ConditionScope, left: Operand, right: Operand): Truth {
  if (left.kind === "context" && right.kind === "literal")
    return equals(scope, left.name, String(right.value));
  // A branch of this repository and a fork differ only in the head repository.
  if (
    left.kind === "context" &&
    right.kind === "context" &&
    left.name === "github.event.pull_request.head.repo.full_name" &&
    right.name === "github.repository"
  )
    return "maybe";
  return "unknown";
}

function truthOf(operand: Operand): Truth {
  if (operand.kind === "literal") return known(Boolean(operand.value));
  // A pull_request event passes no inputs.
  return operand.name.startsWith("inputs.") ? "no" : "unknown";
}

function evaluate(tokens: readonly Token[], scope: ConditionScope): Truth {
  let at = 0;
  let broken = false;
  const eat = (operator: string): boolean => {
    const token = tokens[at];
    if (token?.kind !== "operator" || token.text !== operator) return false;
    at += 1;
    return true;
  };
  const asTruth = (value: Operand | Truth): Truth =>
    typeof value === "string" ? value : truthOf(value);
  const call = (name: string): Truth => {
    const start = at;
    while (!broken && !eat(")")) {
      disjunction();
      eat(",");
      if (at > tokens.length) broken = true;
    }
    const status = STATUS_FUNCTIONS[name];
    if (status !== undefined) return status;
    // A pull request may or may not come from a given head branch.
    return name === "startsWith" && tokens[start]?.text === "github.head_ref"
      ? "maybe"
      : "unknown";
  };
  const unary = (): Operand | Truth => {
    if (eat("!")) return not(asTruth(unary()));
    if (eat("(")) {
      const inner = disjunction();
      if (!eat(")")) broken = true;
      return inner;
    }
    const token = tokens[at];
    at += 1;
    if (token?.kind === "string") return { kind: "literal", value: token.text };
    if (token?.kind === "number")
      return { kind: "literal", value: Number(token.text) };
    if (token?.kind !== "name") {
      broken = true;
      return "unknown";
    }
    if (eat("(")) return call(token.text);
    if (token.text === "true" || token.text === "false")
      return { kind: "literal", value: token.text === "true" };
    if (token.text === "null") return { kind: "literal", value: null };
    return { kind: "context", name: token.text };
  };
  const comparison = (): Truth => {
    const left = unary();
    const equal = eat("==");
    if (!equal && !eat("!=")) return asTruth(left);
    const right = unary();
    // `!a == b` negates `a` first, which this does not decide.
    if (typeof left === "string" || typeof right === "string") return "unknown";
    const result = compare(scope, left, right);
    return equal ? result : not(result);
  };
  const conjunction = (): Truth => {
    let value = comparison();
    while (eat("&&")) value = and(value, comparison());
    return value;
  };
  const disjunction = (): Truth => {
    let value = conjunction();
    while (eat("||")) value = or(value, conjunction());
    return value;
  };
  const result = disjunction();
  return broken || at !== tokens.length ? "unknown" : result;
}

/** True when a job or step with this `if:` can run on some pull request. */
function canHoldOnPullRequest(
  condition: unknown,
  scope: ConditionScope = {},
): boolean {
  if (condition === undefined || condition === null) return true;
  const text = String(condition).trim();
  const wrapped = /^\$\{\{([\s\S]*)\}\}$/.exec(text)?.[1] ?? text;
  const tokens = tokenize(wrapped);
  if (tokens === undefined) return false;
  const result = evaluate(tokens, scope);
  return result === "yes" || result === "maybe";
}

type Job = {
  if?: unknown;
  needs?: string | string[];
  env?: Record<string, unknown>;
  strategy?: { matrix?: Record<string, unknown> };
  defaults?: { run?: { "working-directory"?: string } };
  steps?: Array<{
    if?: unknown;
    env?: Record<string, unknown>;
    run?: string;
    "working-directory"?: string;
  }>;
};

type Workflow = {
  on?: unknown;
  env?: Record<string, unknown>;
  defaults?: { run?: { "working-directory"?: string } };
  jobs?: Record<string, Job>;
};

/**
 * Which jobs of a workflow can run on a pull request. A job is skipped when its
 * `if:` cannot hold, or, without a status function, when a job it needs is.
 */
function runnableJobs(workflow: Workflow): (name: string) => boolean {
  const known = new Map<string, boolean>();
  const runs = (name: string): boolean => {
    const cached = known.get(name);
    if (cached !== undefined) return cached;
    known.set(name, false);
    const job = workflow.jobs?.[name];
    if (job === undefined) return false;
    const needs = [job.needs ?? []].flat();
    const ignoresSkips = /\b(?:always|cancelled)\(\)/.test(String(job.if));
    const result =
      (ignoresSkips || needs.every(runs)) &&
      canHoldOnPullRequest(job.if, {
        env: [job.env, workflow.env],
        matrix: job.strategy?.matrix,
        jobRuns: runs,
      });
    known.set(name, result);
    return result;
  };
  return runs;
}

/**
 * The integration of every test `kibi prove --all` selects: each test entity
 * that has a proof contract.
 */
function contractedTests(rootDir: string): Map<string, string> {
  const selected = new Map<string, string>();
  const testsDir = path.join(rootDir, ".kb", "tests");
  if (!existsSync(testsDir)) return selected;
  for (const entry of readdirSync(testsDir)) {
    if (!entry.endsWith(".md")) continue;
    const text = readFileSync(path.join(testsDir, entry), "utf8");
    const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1];
    if (frontmatter === undefined) continue;
    const test = Bun.YAML.parse(frontmatter) as {
      id?: string;
      proof_contract?: { integration?: string } | null;
    };
    const contract = test.proof_contract;
    if (typeof contract !== "object" || contract === null) continue;
    selected.set(test.id ?? entry.slice(0, -3), contract.integration ?? "");
  }
  return selected;
}

function integrationCommands(rootDir: string): Map<string, string[]> {
  const file = path.join(rootDir, ".kb", "proof", "integrations.json");
  if (!existsSync(file)) return new Map();
  const { integrations } = JSON.parse(readFileSync(file, "utf8")) as {
    integrations: Array<{ id: string; command: string[] }>;
  };
  return new Map(integrations.map(({ id, command }) => [id, command]));
}

/** True when an integration runs the per-test steps of `proof/steps`. */
function runsProofSteps(command: readonly string[]): boolean {
  return (
    command.some((word) => /(?:^|\/)run-proof-producer\.mjs$/.test(word)) ||
    command.join(" ").includes("proof run-steps")
  );
}

/** True for a `pull_request` trigger that no path filter narrows. */
function runsOnPullRequests(trigger: unknown): boolean {
  if (typeof trigger === "string") return trigger === "pull_request";
  if (Array.isArray(trigger)) return trigger.includes("pull_request");
  if (trigger === null || typeof trigger !== "object") return false;
  if (!("pull_request" in trigger)) return false;
  const filters = (trigger as Record<string, unknown>).pull_request;
  return !(
    filters !== null &&
    typeof filters === "object" &&
    ("paths" in filters || "paths-ignore" in filters)
  );
}

/** Test file -> the pull-request CI jobs and proof steps that run it. */
export function collectAutomaticCiOwnedTests(
  rootDir: string,
  allFiles: readonly string[] = collectRepositoryTestFiles(rootDir),
  options: OwnershipOptions = {},
): Map<string, Set<string>> {
  const files = new Set(allFiles);
  const owners = new Map<string, Set<string>>();
  let provesAll = false;
  const contextFor = (owner: string): Context => ({
    rootDir: realpathSync(rootDir),
    files,
    unitShards: options.unitShards ?? [],
    record: (file) => {
      if (!files.has(file)) return;
      const set = owners.get(file) ?? new Set<string>();
      set.add(owner);
      owners.set(file, set);
    },
    onProve: () => {
      provesAll = true;
    },
    seenScripts: new Set(),
  });

  const workflowDir = path.join(rootDir, ".github", "workflows");
  const workflowNames = existsSync(workflowDir) ? readdirSync(workflowDir) : [];
  for (const name of workflowNames.filter((file) => /\.ya?ml$/.test(file))) {
    const workflow = Bun.YAML.parse(
      readFileSync(path.join(workflowDir, name), "utf8"),
    ) as Workflow;
    if (!runsOnPullRequests(workflow.on)) continue;
    const runs = runnableJobs(workflow);
    for (const [jobName, job] of Object.entries(workflow.jobs ?? {})) {
      if (!runs(jobName)) continue;
      const context = contextFor(`${name}:${jobName}`);
      for (const step of job.steps ?? []) {
        if (typeof step.run !== "string") continue;
        const scope = {
          env: [step.env, job.env, workflow.env],
          matrix: job.strategy?.matrix,
          jobRuns: runs,
        };
        if (!canHoldOnPullRequest(step.if, scope)) continue;
        const cwd = posix(
          step["working-directory"] ??
            job.defaults?.run?.["working-directory"] ??
            workflow.defaults?.run?.["working-directory"] ??
            ".",
        );
        for (const command of shellCommands(step.run)) {
          // `seenScripts` is per command: the same script may run from
          // several steps.
          context.seenScripts.clear();
          runCommand(context, cwd, command);
        }
      }
    }
  }

  if (!provesAll) return owners;
  const commands = integrationCommands(rootDir);
  for (const [testId, integration] of contractedTests(rootDir)) {
    const command = commands.get(integration);
    if (command === undefined) continue;
    const context = contextFor(`proof:${testId}`);
    if (!runsProofSteps(command)) {
      runCommand(context, ".", command);
      continue;
    }
    const file = path.join(rootDir, "proof", "steps", `${testId}.json`);
    if (!existsSync(file)) continue;
    const manifest = JSON.parse(readFileSync(file, "utf8")) as {
      steps?: string[][];
    };
    for (const argv of manifest.steps ?? []) {
      context.seenScripts.clear();
      runCommand(context, ".", argv);
    }
  }
  return owners;
}

export function findOrphanTests(
  allFiles: readonly string[],
  owners: ReadonlyMap<string, ReadonlySet<string>>,
): string[] {
  return allFiles.filter((file) => (owners.get(file)?.size ?? 0) === 0);
}
