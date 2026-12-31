#!/usr/bin/env bun
/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

/**
 * Commit-time mutation check (`bun run test:mutation:staged`, the
 * `kibi-staged-mutation` pre-commit hook).
 *
 * The Stryker lanes gate their modules at 100% but run only when dispatched.
 * This check mutates just the lines a commit adds or changes in modules a
 * lane gates, runs only the tests that lane maps to those modules, and fails
 * when a mutant survives or no test covers it. On a merge commit it checks
 * only what differs from every parent: lines a merge brings in unchanged from
 * one side were checked when that side committed them. See
 * docs/mutation-testing.md.
 *
 * `--base <ref>` runs the same check over a branch instead of the index (the
 * CI backstop in .github/workflows/ci.yml): the lines `HEAD` changes relative
 * to its merge base with `<ref>`, so a commit that skipped the hook, or was
 * made before it existed, is checked when its pull request is.
 *
 * Environment: KIBI_STAGED_MUTATION=0 skips the commit-time check (not the
 * `--base` check); KIBI_STAGED_MUTATION_TIMEOUT sets the time cap in seconds
 * (default 900); KIBI_STAGED_MUTATION_CONCURRENCY sets Stryker's worker count.
 */

import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

export const DEFAULT_TIMEOUT_SECONDS = 900;
/**
 * The most lines of one whole-file module the sharded plan hands to one
 * shard; a longer module is split into parts (see `splitModule`).
 */
export const SPLIT_PART_LINES = 900;
export const REPORT_PATH = "reports/mutation/staged/mutation.json";
const DEFAULT_KILL_GRACE_MS = 2000;

export type LaneName = "main" | "mcp" | "editors" | "treesitter";

export interface LineRange {
  start: number;
  end: number;
}

/** A module a lane maps to explicit tests. */
export interface LaneModule {
  /** Test files whose change mutates the whole module. */
  ownerTests: string[];
  /** Test files run against the module's mutants. */
  runTests: string[];
}

export interface Lane {
  name: LaneName;
  /** The lane config's `mutate` globs, with `!` exclusions. */
  mutate: string[];
  /** Tests run against files the lane gates without an explicit mapping. */
  defaultTests: string[];
  /** Modules with explicit test mappings, by repo-relative path. */
  modules: Record<string, LaneModule>;
  /** The order the lane's dispatched run gives its tests, when it sets one. */
  orderTests?: (tests: string[]) => string[];
}

export interface LaneScope {
  lane: LaneName;
  /** Stryker mutate specs: `path` or `path:start-end`. */
  mutate: string[];
  /** Repo-relative test files to run. */
  tests: string[];
  /** The files in scope. */
  modules: string[];
}

export interface Shard {
  /** 1-based shard number. */
  index: number;
  /** Total number of shards. */
  total: number;
}

export interface Scope {
  lanes: LaneScope[];
  notes: string[];
}

export interface MutantReport {
  file: string;
  line: number;
  mutator: string;
  replacement: string;
  status: string;
}

export interface ReportSummary {
  total: number;
  survivors: MutantReport[];
}

/** Changed line ranges (new side) of a `git diff -U0` text. */
export function parseDiffHunks(diff: string): LineRange[] {
  const ranges: LineRange[] = [];
  for (const match of diff.matchAll(
    /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm,
  )) {
    const start = Number(match[1]);
    const count = match[2] === undefined ? 1 : Number(match[2]);
    // A hunk that only deletes lines has nothing to mutate.
    if (count > 0) ranges.push({ start, end: start + count - 1 });
  }
  return ranges;
}

/** Sorted ranges with overlapping and touching ones joined. */
export function mergeRanges(ranges: LineRange[]): LineRange[] {
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  const merged: LineRange[] = [];
  for (const range of sorted) {
    const last = merged[merged.length - 1];
    if (last && range.start <= last.end + 1) {
      last.end = Math.max(last.end, range.end);
    } else {
      merged.push({ ...range });
    }
  }
  return merged;
}

/**
 * The lines inside a range of every list: on a merge, the lines that differ
 * from each parent.
 */
export function intersectRanges(lists: LineRange[][]): LineRange[] {
  const [first = [], ...rest] = lists;
  let common = mergeRanges(first);
  for (const list of rest) {
    const next: LineRange[] = [];
    for (const a of common) {
      for (const b of mergeRanges(list)) {
        const start = Math.max(a.start, b.start);
        const end = Math.min(a.end, b.end);
        if (start <= end) next.push({ start, end });
      }
    }
    common = mergeRanges(next);
  }
  return common;
}

/** The commit ids of a `MERGE_HEAD` file (one per merged branch). */
export function parseMergeHeads(text: string | undefined): string[] {
  return (text ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /^[0-9a-f]{40,64}$/.test(line));
}

/** Stryker line-range mutate specs for one file. */
export function mutateSpecs(file: string, ranges: LineRange[]): string[] {
  return mergeRanges(ranges).map(
    (range) => `${file}:${range.start}-${range.end}`,
  );
}

/** Whether a lane's `mutate` globs (with `!` exclusions) select the file. */
export function laneMutates(lane: Lane, file: string): boolean {
  let included = false;
  for (const pattern of lane.mutate) {
    if (pattern.startsWith("!")) {
      if (new Bun.Glob(pattern.slice(1)).match(file)) return false;
    } else if (new Bun.Glob(pattern).match(file)) {
      included = true;
    }
  }
  return included;
}

/**
 * The lines before which a file may be cut: the first line of each top-level
 * statement, and of each member of a top-level class, that follows a
 * statement or member ending on an earlier line. Stryker keeps a mutant only
 * when its whole node lies inside a `path:start-end` range, and no node it
 * mutates crosses such a line, so ranges cut there lose no mutant.
 */
export function cutLines(file: string, source: string): number[] {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const lineOf = (position: number) =>
    tree.getLineAndCharacterOfPosition(position).line + 1;
  const cuts: number[] = [];
  const between = (nodes: ts.NodeArray<ts.Node>) => {
    nodes.forEach((node, at) => {
      const previous = nodes[at - 1];
      if (previous === undefined) return;
      const line = lineOf(previous.end) + 1;
      if (lineOf(node.getStart(tree)) >= line) cuts.push(line);
    });
  };
  between(tree.statements);
  for (const statement of tree.statements) {
    if (ts.isClassDeclaration(statement)) between(statement.members);
  }
  return cuts.sort((a, b) => a - b);
}

/** The number of lines of a text; a final newline starts no new line. */
export function lineCount(source: string): number {
  return source.split("\n").length - (source.endsWith("\n") ? 1 : 0);
}

/**
 * A file's lines as at most `parts` consecutive ranges, cut only at `cuts`,
 * with the longest range as short as those cuts allow.
 */
export function splitRanges(
  lines: number,
  cuts: number[],
  parts: number,
): LineRange[] {
  const ends = [...cuts.map((line) => line - 1), lines];
  // Fill each range up to `longest` lines; a single stretch between two cuts
  // that is longer than that stays whole.
  const fill = (longest: number) => {
    const ranges: LineRange[] = [];
    let start = 1;
    let end = 0;
    for (const next of ends) {
      if (end >= start && next - start + 1 > longest) {
        ranges.push({ start, end });
        start = end + 1;
      }
      end = next;
    }
    ranges.push({ start, end });
    return ranges;
  };
  let low = 1;
  let high = lines;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (fill(middle).length > parts) low = middle + 1;
    else high = middle;
  }
  return fill(low);
}

/** The ranges a whole-file module is mutated in, one per part. */
export function splitModule(
  file: string,
  source: string,
  shards: number,
): LineRange[] {
  const lines = lineCount(source);
  const parts = Math.min(shards, Math.ceil(lines / SPLIT_PART_LINES));
  if (parts < 2) return [{ start: 1, end: lines }];
  // A part of a few lines, such as the export after one long function, costs
  // another shard the module's whole test run for next to no mutant, so it
  // joins its neighbour.
  const short = ({ start, end }: LineRange) =>
    end - start + 1 < SPLIT_PART_LINES / 10;
  const joined: LineRange[] = [];
  for (const range of splitRanges(lines, cutLines(file, source), parts)) {
    const previous = joined.at(-1);
    if (previous !== undefined && (short(previous) || short(range))) {
      previous.end = range.end;
    } else joined.push(range);
  }
  return joined;
}

interface ModuleWork {
  lane: LaneName;
  file: string;
  specs: string[];
  runTests: string[];
  /** Lines to mutate, which the sharded plan balances. */
  size: number;
}

/**
 * The work of one shard: long whole-file modules split into parts, then the
 * largest work first, each onto the shard with the fewest lines so far among
 * those that hold no other part of its module. Parts of one module run the
 * same tests, so they cost about the same per mutant and are spread out.
 */
function shardWork(
  work: (ModuleWork & { whole: boolean })[],
  shard: Shard,
  sourceOf: (file: string) => string,
): ModuleWork[] {
  const units = work.flatMap((entry): ModuleWork[] => {
    if (!entry.whole) return [entry];
    const ranges = splitModule(entry.file, sourceOf(entry.file), shard.total);
    return ranges.map(({ start, end }) => ({
      ...entry,
      specs:
        ranges.length === 1 ? entry.specs : [`${entry.file}:${start}-${end}`],
      size: end - start + 1,
    }));
  });
  const loads = Array.from({ length: shard.total }, () => 0);
  const selected: ModuleWork[] = [];
  units.sort(
    (a, b) =>
      b.size - a.size ||
      a.lane.localeCompare(b.lane) ||
      a.file.localeCompare(b.file),
  );
  // A module has at most one part per shard, so a shard free of it is left.
  const holds = loads.map(() => new Set<string>());
  for (const unit of units) {
    const open = loads.map((load, shardAt) =>
      holds[shardAt]?.has(unit.file) ? Number.POSITIVE_INFINITY : load,
    );
    const at = open.indexOf(Math.min(...open));
    holds[at]?.add(unit.file);
    loads[at] = (loads[at] as number) + unit.size;
    if (at === shard.index - 1) selected.push(unit);
  }
  return selected;
}

function sorted(values: Iterable<string>): string[] {
  return [...new Set(values)].sort();
}

/**
 * Which files each lane mutates, in which lines, and with which tests.
 * `rangesOf` returns the changed lines of a file in the working tree.
 */
export function resolveScope(
  staged: string[],
  lanes: Lane[],
  rangesOf: (file: string) => LineRange[],
  sharding?: { shard: Shard; sourceOf: (file: string) => string },
): Scope {
  const notes: string[] = [];
  const work: (ModuleWork & { whole: boolean })[] = [];
  for (const lane of lanes) {
    const whole = new Set<string>();
    for (const file of staged) {
      const owned = Object.entries(lane.modules).filter(([, module]) =>
        module.ownerTests.includes(file),
      );
      for (const [path] of owned) whole.add(path);
      if (owned.length === 0 && lane.defaultTests.includes(file)) {
        notes.push(
          `${file}: a ${lane.name}-lane test runs against every module of its package, so a change to it is not expanded to the whole package`,
        );
      }
    }
    const sources = staged.filter((file) => laneMutates(lane, file));
    for (const file of sorted([...sources, ...whole])) {
      const isWhole = whole.has(file);
      const ranges = isWhole ? [] : mergeRanges(rangesOf(file));
      if (!isWhole && ranges.length === 0) continue;
      work.push({
        lane: lane.name,
        file,
        whole: isWhole,
        specs: isWhole ? [file] : mutateSpecs(file, ranges),
        runTests: lane.modules[file]?.runTests ?? lane.defaultTests,
        size: ranges.reduce((sum, { start, end }) => sum + end - start + 1, 0),
      });
    }
  }
  const selected =
    sharding === undefined
      ? work
      : shardWork(work, sharding.shard, sharding.sourceOf);
  const lanesScope: LaneScope[] = [];
  for (const lane of lanes) {
    const laneWork = selected
      .filter((entry) => entry.lane === lane.name)
      .sort((a, b) => a.file.localeCompare(b.file));
    if (laneWork.length === 0) continue;
    const mutate: string[] = [];
    const tests = new Set<string>();
    const modules: string[] = [];
    for (const entry of laneWork) {
      mutate.push(...entry.specs);
      if (!modules.includes(entry.file)) modules.push(entry.file);
      for (const test of entry.runTests) tests.add(test);
    }
    lanesScope.push({
      lane: lane.name,
      mutate,
      // The dispatched lane's order: its first test file decides when a module's
      // constants are built, and so whether their mutants can be killed.
      tests: lane.orderTests?.([...tests]) ?? [...tests],
      modules,
    });
  }
  return { lanes: lanesScope, notes: sorted(notes) };
}

/** The time cap in seconds from KIBI_STAGED_MUTATION_TIMEOUT. */
export function timeoutSeconds(env: Record<string, string | undefined>) {
  const value = Number(env.KIBI_STAGED_MUTATION_TIMEOUT);
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_TIMEOUT_SECONDS;
}

/**
 * Environment for the Stryker child: the scope, in the config's variables.
 *
 * Every `GIT_*` variable is dropped. Git sets `GIT_INDEX_FILE`, `GIT_DIR` and
 * the like for a hook, and tests that run git in a temporary fixture would
 * otherwise act on the real repository (and commit to its branch).
 */
export function strykerEnv(
  base: Record<string, string | undefined>,
  scope: LaneScope,
  tempDir: string,
): Record<string, string | undefined> {
  const inherited = Object.fromEntries(
    Object.entries(base).filter(([name]) => !name.startsWith("GIT_")),
  );
  return {
    ...inherited,
    // A shard selection would narrow the lane config's own `mutate`.
    MUTATION_SHARD: undefined,
    MCP_MUTATION_SHARD: undefined,
    KIBI_STAGED_MUTATION_LANE: scope.lane,
    KIBI_STAGED_MUTATION_MUTATE: JSON.stringify(scope.mutate),
    KIBI_STAGED_MUTATION_TESTS: JSON.stringify(scope.tests),
    KIBI_STAGED_MUTATION_TEMP_DIR: tempDir,
  };
}

/** Survivors and the mutant count of a Stryker mutation-testing JSON report. */
export function parseReport(json: string): ReportSummary {
  const report = JSON.parse(json) as {
    files?: Record<
      string,
      {
        mutants: {
          mutatorName: string;
          replacement?: string;
          status: string;
          location: { start: { line: number } };
        }[];
      }
    >;
  };
  let total = 0;
  const survivors: MutantReport[] = [];
  for (const [file, entry] of Object.entries(report.files ?? {})) {
    for (const mutant of entry.mutants) {
      total += 1;
      if (mutant.status === "Survived" || mutant.status === "NoCoverage") {
        survivors.push({
          file,
          line: mutant.location.start.line,
          mutator: mutant.mutatorName,
          replacement: mutant.replacement ?? "",
          status: mutant.status,
        });
      }
    }
  }
  survivors.sort(
    (a, b) =>
      a.file.localeCompare(b.file) ||
      a.line - b.line ||
      a.mutator.localeCompare(b.mutator),
  );
  return { total, survivors };
}

function shorten(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > 100 ? `${flat.slice(0, 97)}...` : flat;
}

/** The lines that report surviving and uncovered mutants. */
export function formatSurvivors(survivors: MutantReport[]): string[] {
  return [
    ...survivors.map(
      (mutant) =>
        `  ${mutant.file}:${mutant.line}  ${mutant.mutator}  ${
          mutant.status === "NoCoverage" ? "(no test covers it) " : ""
        }-> ${shorten(mutant.replacement)}`,
    ),
    "A surviving mutant means no test asserts the behaviour of that line: add or strengthen a test that fails when the line changes. Equivalent mutants are suppressed in source (see docs/mutation-testing.md).",
  ];
}

export interface RunResult {
  code: number | null;
  timedOut: boolean;
  output: string;
}

export interface RunOptions {
  command: string;
  args: string[];
  env: Record<string, string | undefined>;
  cwd: string;
  timeoutMs: number;
  /** How long a group may take to end after SIGTERM before SIGKILL. */
  killGraceMs?: number;
  /** Signals a process group; `process.kill` unless a test replaces it. */
  kill?: (pid: number, signal: NodeJS.Signals) => void;
}

/**
 * Runs a command in its own process group and kills the whole group when the
 * time cap passes.
 */
export function runProcess(options: RunOptions): Promise<RunResult> {
  return new Promise((done) => {
    const child = spawn(options.command, options.args, {
      cwd: options.cwd,
      env: options.env as NodeJS.ProcessEnv,
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    let timedOut = false;
    const collect = (chunk: Buffer) => {
      output += chunk.toString();
    };
    child.stdout?.on("data", collect);
    child.stderr?.on("data", collect);
    const killGroup = (signal: NodeJS.Signals) => {
      try {
        (options.kill ?? process.kill)(-(child.pid as number), signal);
      } catch {
        // The group is already gone.
      }
    };
    const timer = setTimeout(() => {
      timedOut = true;
      killGroup("SIGTERM");
      setTimeout(
        () => killGroup("SIGKILL"),
        options.killGraceMs ?? DEFAULT_KILL_GRACE_MS,
      ).unref();
    }, options.timeoutMs);
    child.on("error", (error) => {
      clearTimeout(timer);
      done({ code: null, timedOut, output: String(error) });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      done({ code, timedOut, output });
    });
  });
}

export interface Deps {
  env: Record<string, string | undefined>;
  root: string;
  /** Runs git in the repository and returns stdout. */
  git: (args: string[]) => string;
  /** The text of a file in the working tree. */
  readSource: (file: string) => string;
  loadLanes: () => Promise<Lane[]>;
  run: (options: RunOptions) => Promise<RunResult>;
  readReport: () => string | undefined;
  /** The commits being merged into `HEAD` (empty unless a merge is in progress). */
  mergeHeads: () => string[];
  /** Removes a leftover sandbox directory and the previous report. */
  clean: (tempDir: string) => void;
  /** Removes the sandbox directory of a finished run. */
  removeSandbox: (tempDir: string) => void;
  now: () => number;
  log: (line: string) => void;
}

/** What a commit changes, as the check scopes it. */
export interface CommitChange {
  /** Staged files (added, copied, modified, renamed) in scope. */
  files: string[];
  /** The changed lines of a file in the working tree. */
  rangesOf: (file: string) => LineRange[];
  /** Whether the commit is a merge. */
  merge: boolean;
  /** The merge base a branch check compared with (set by `rangeChange`). */
  mergeBase?: string;
}

/**
 * The staged files and changed lines of a commit: against `HEAD`, or on a
 * merge against every parent. A merge stages everything the merged branch
 * changed, and what each side brings in unchanged was checked when that side
 * committed it, so only what differs from every parent is new: conflict
 * resolutions and edits made while merging.
 */
export function commitChange(
  git: (args: string[]) => string,
  mergeHeads: string[],
): CommitChange {
  const changedFiles = (base: string) =>
    git(["diff", "--cached", "--name-only", "-z", "--diff-filter=ACMR", base])
      .split("\0")
      .filter(Boolean);
  const changedLines = (base: string, paths: string[], renames: boolean) =>
    parseDiffHunks(
      git([
        "diff",
        "-U0",
        "--no-color",
        "--no-ext-diff",
        ...(renames ? ["-M"] : []),
        base,
        "--",
        ...paths,
      ]),
    );
  let files = changedFiles("HEAD");
  if (mergeHeads.length === 0) {
    return {
      files,
      merge: false,
      rangesOf: (file) => changedLines("HEAD", [file], false),
    };
  }
  // On a merge a file may sit at another path in one parent (a side renamed
  // it). Each parent is compared with the file at its own path there, so a
  // rename does not turn the other side's lines into new ones.
  const parents = ["HEAD", ...mergeHeads];
  const previous = new Map<string, Map<string, string>>();
  for (const parent of parents) {
    if (files.length === 0) break;
    const entries = parseNameStatus(
      git([
        "diff",
        "--cached",
        "--name-status",
        "-z",
        "-M",
        "--diff-filter=ACMR",
        parent,
      ]),
    );
    previous.set(
      parent,
      new Map(
        entries.flatMap((entry) =>
          entry.from === undefined ? [] : [[entry.path, entry.from] as const],
        ),
      ),
    );
    // A rename with the content unchanged (similarity 100) does not differ
    // from that parent: the file is the parent's own, at a new path.
    const differs = new Set(
      entries.filter((entry) => !entry.same).map((entry) => entry.path),
    );
    files = files.filter((file) => differs.has(file));
  }
  return {
    files,
    merge: true,
    rangesOf: (file) =>
      intersectRanges(
        parents.map((parent) => {
          const from = previous.get(parent)?.get(file);
          return changedLines(
            parent,
            from === undefined ? [file] : [from, file],
            true,
          );
        }),
      ),
  };
}

/**
 * What a branch changes against its merge base with `base`: the files `HEAD`
 * adds or modifies since the merge base and the lines it changes there. The
 * merge base, not the tip of `base`, keeps what `base` gained since the
 * branch left it out of the comparison; a merge of `base` into the branch
 * brings in nothing the merge base lacks. The working tree is the checkout of
 * `HEAD`, which is what Stryker reads.
 */
export function rangeChange(
  git: (args: string[]) => string,
  base: string,
): CommitChange & { mergeBase: string } {
  const mergeBase = git(["merge-base", base, "HEAD"]).trim();
  if (mergeBase === "") {
    throw new Error(`git merge-base ${base} HEAD printed nothing`);
  }
  const files = git([
    "diff",
    "--name-only",
    "-z",
    "--diff-filter=ACMR",
    mergeBase,
    "HEAD",
  ])
    .split("\0")
    .filter(Boolean);
  return {
    files,
    merge: false,
    mergeBase,
    rangesOf: (file) =>
      parseDiffHunks(
        git([
          "diff",
          "-U0",
          "--no-color",
          "--no-ext-diff",
          mergeBase,
          "HEAD",
          "--",
          file,
        ]),
      ),
  };
}

/** A staged path and, for a rename, its path in the commit compared. */
export interface NameStatus {
  path: string;
  from?: string;
  /** A rename whose content matches the compared commit (`R100`). */
  same?: boolean;
}

/**
 * The entries of `git diff --name-status -z`: a status, then one path, or
 * the old and the new path of a rename or copy. A copy leaves its source in
 * place, so only a rename carries its old path; a rename that left the
 * content as it was is marked `same`.
 */
export function parseNameStatus(text: string): NameStatus[] {
  const fields = text.split("\0");
  const entries: NameStatus[] = [];
  for (let at = 0; at < fields.length; ) {
    const status = fields[at] ?? "";
    if (status === "") break;
    if (status.startsWith("R") || status.startsWith("C")) {
      const from = fields[at + 1] as string;
      const path = fields[at + 2] as string;
      entries.push(
        status.startsWith("R")
          ? { path, from, ...(status === "R100" ? { same: true } : {}) }
          : { path },
      );
      at += 3;
    } else {
      entries.push({ path: fields[at + 1] as string });
      at += 2;
    }
  }
  return entries;
}

export interface CheckOptions {
  /** Check `HEAD` against its merge base with this ref, not the index. */
  base?: string;
  /** Run only one shard of the scoped modules (for parallel CI runs). */
  shard?: Shard;
}

/**
 * The check: 0 when it passes or is skipped, 1 when it blocks the commit (or,
 * with `base`, fails the branch). The branch check ignores KIBI_STAGED_MUTATION=0:
 * it is the backstop for commits that skipped the hook.
 */
export async function stagedMutation(
  deps: Deps,
  options: CheckOptions = {},
): Promise<number> {
  const { env, log } = deps;
  if (options.base === undefined && env.KIBI_STAGED_MUTATION === "0") {
    log("staged mutation check skipped (KIBI_STAGED_MUTATION=0)");
    return 0;
  }
  const change =
    options.base === undefined
      ? commitChange(deps.git, deps.mergeHeads())
      : rangeChange(deps.git, options.base);
  if (change.mergeBase !== undefined) {
    log(
      `staged mutation: checking the lines changed since ${change.mergeBase.slice(0, 12)}, the merge base with ${options.base} (${change.files.length} file(s))`,
    );
  }
  if (change.merge) {
    log(
      `staged mutation: merge commit, checking only what differs from every parent (${change.files.length} file(s))`,
    );
  }
  if (change.files.length === 0) {
    if (options.base !== undefined) {
      log("staged mutation: no changed file to mutate");
    }
    return 0;
  }
  const lanes = await deps.loadLanes();
  const scope = resolveScope(
    change.files,
    lanes,
    change.rangesOf,
    options.shard && { shard: options.shard, sourceOf: deps.readSource },
  );
  for (const note of scope.notes) log(`staged mutation: ${note}`);
  if (scope.lanes.length === 0) {
    if (options.shard !== undefined) {
      log(
        `staged mutation: shard ${options.shard.index}/${options.shard.total} has nothing to mutate`,
      );
    } else if (options.base !== undefined) {
      log("staged mutation: no changed line in a module a lane gates");
    }
    return 0;
  }

  const started = deps.now();
  const deadline = started + timeoutSeconds(env) * 1000;
  const allModules = scope.lanes.flatMap((lane) => lane.modules);
  let mutants = 0;
  let failed = false;
  for (const laneScope of scope.lanes) {
    const remaining = deadline - deps.now();
    const tempDir = `.stryker-tmp-staged-${laneScope.lane}-${process.pid}-${deps.now()}`;
    deps.clean(tempDir);
    log(
      `staged mutation: ${laneScope.lane} lane, ${laneScope.modules.length} module(s), ${laneScope.tests.length} test file(s)`,
    );
    // An earlier lane may have used the whole budget already.
    const result: RunResult =
      remaining <= 0
        ? { code: null, timedOut: true, output: "" }
        : await deps.run({
            command: join(deps.root, "node_modules", ".bin", "stryker"),
            args: ["run", "stryker.staged.conf.mjs"],
            env: strykerEnv(env, laneScope, tempDir),
            cwd: deps.root,
            timeoutMs: remaining,
          });
    deps.removeSandbox(tempDir);
    if (result.timedOut) {
      log(
        `staged mutation check timed out after ${timeoutSeconds(env)}s (KIBI_STAGED_MUTATION_TIMEOUT); modules in scope:`,
      );
      for (const module of allModules) log(`  ${module}`);
      log("Set KIBI_STAGED_MUTATION=0 to skip the check for this commit.");
      return 1;
    }
    const report = deps.readReport();
    if (report === undefined) {
      log(
        `staged mutation: Stryker failed without a report (exit ${result.code}):`,
      );
      log(result.output.trim().split("\n").slice(-40).join("\n"));
      return 1;
    }
    const summary = parseReport(report);
    mutants += summary.total;
    if (summary.survivors.length > 0) {
      failed = true;
      log(
        `staged mutation: ${summary.survivors.length} mutant(s) survived in the changed lines (${laneScope.lane} lane):`,
      );
      for (const line of formatSurvivors(summary.survivors)) log(line);
    } else if (result.code !== 0) {
      failed = true;
      log(
        `staged mutation: Stryker exited ${result.code} with no surviving mutant:`,
      );
      log(result.output.trim().split("\n").slice(-40).join("\n"));
    }
  }
  const seconds = ((deps.now() - started) / 1000).toFixed(1);
  if (failed) return 1;
  log(
    `staged mutation: ${allModules.length} module(s), ${mutants} mutant(s), all killed (${seconds}s)`,
  );
  return 0;
}

/** The four lanes, read from their Stryker configs. */
export async function loadLanes(root: string): Promise<Lane[]> {
  const at = (file: string) => import(join(root, file));
  const [main, mcp, editors, treesitter] = await Promise.all([
    at("stryker.conf.mjs"),
    at("stryker.mcp.conf.mjs"),
    at("stryker.editors.conf.mjs"),
    at("stryker.treesitter.conf.mjs"),
  ]);
  const explicit: Record<string, string[]> = {
    ...main.CLI_MUTATION_MODULES,
    ...main.PLUGIN_MUTATION_MODULES,
  };
  const treesitterTests: string[] = treesitter.TREESITTER_MUTATION_TESTS;
  const treesitterOwner = (module: string) => {
    const name = /references-(\w+)\.ts$/.exec(module)?.[1];
    return treesitterTests.filter((test) =>
      name
        ? test.endsWith(`/mutation-${name}.test.ts`)
        : test.endsWith(
            `/${module.split("/").pop()?.replace(/\.ts$/, "")}.test.ts`,
          ),
    );
  };
  return [
    {
      name: "main",
      mutate: main.default.mutate,
      defaultTests: main.packageTestFiles(),
      orderTests: main.orderTestFiles,
      modules: Object.fromEntries(
        Object.entries(explicit).map(([module, tests]) => [
          module,
          { ownerTests: tests, runTests: tests },
        ]),
      ),
    },
    {
      name: "mcp",
      mutate: mcp.default.mutate,
      defaultTests: mcp.mcpTestFiles(),
      modules: {},
    },
    {
      name: "editors",
      mutate: editors.default.mutate,
      defaultTests: editors.editorTestFiles(),
      modules: {},
    },
    {
      name: "treesitter",
      mutate: treesitter.default.mutate,
      defaultTests: treesitterTests,
      modules: Object.fromEntries(
        (treesitter.TREESITTER_MUTATION_MODULES as string[]).map((module) => [
          module,
          { ownerTests: treesitterOwner(module), runTests: treesitterTests },
        ]),
      ),
    },
  ];
}

/** Dependencies wired to git, the filesystem and the Stryker binary. */
export function realDeps(root: string): Deps {
  return {
    env: process.env,
    root,
    git: (args) => {
      const result = spawnSync("git", args, {
        cwd: root,
        encoding: "utf8",
        maxBuffer: 256 * 1024 * 1024,
      });
      if (result.status !== 0) {
        throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
      }
      return result.stdout;
    },
    loadLanes: () => loadLanes(root),
    readSource: (file) => readFileSync(join(root, file), "utf8"),
    run: runProcess,
    mergeHeads: () => {
      const result = spawnSync(
        "git",
        ["rev-parse", "--git-path", "MERGE_HEAD"],
        { cwd: root, encoding: "utf8" },
      );
      const path = result.stdout.trim();
      if (result.status !== 0 || path === "") return [];
      try {
        return parseMergeHeads(readFileSync(resolve(root, path), "utf8"));
      } catch {
        return [];
      }
    },
    readReport: () => {
      try {
        return readFileSync(join(root, REPORT_PATH), "utf8");
      } catch {
        return undefined;
      }
    },
    removeSandbox: (tempDir) =>
      rmSync(join(root, tempDir), { recursive: true, force: true }),
    clean: (tempDir) => {
      rmSync(join(root, tempDir), { recursive: true, force: true });
      rmSync(join(root, REPORT_PATH), { force: true });
      mkdirSync(join(root, "reports/mutation/staged"), { recursive: true });
    },
    now: Date.now,
    log: (line) => console.log(line),
  };
}

/** The options of the command line: `--base <ref>` and/or `--shard <index>/<total>`. */
export function parseArgs(argv: string[]): CheckOptions {
  const usage =
    "usage: staged-mutation.ts [--base <ref>] [--shard <index>/<total>]";
  const options: CheckOptions = {};
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i];
    const value = argv[i + 1];
    if (value === undefined || value === "") throw new Error(usage);
    if (flag === "--base") {
      if (options.base !== undefined) throw new Error(usage);
      options.base = value;
    } else if (flag === "--shard") {
      if (options.shard !== undefined) throw new Error(usage);
      const match = /^(\d+)\/(\d+)$/.exec(value);
      if (match === null) throw new Error(usage);
      const index = Number(match[1]);
      const total = Number(match[2]);
      if (total < 1 || index < 1 || index > total) throw new Error(usage);
      options.shard = { index, total };
    } else {
      throw new Error(usage);
    }
  }
  return options;
}

export async function main(
  root = resolve(fileURLToPath(new URL("..", import.meta.url))),
  deps: Deps = realDeps(root),
  argv: string[] = [],
): Promise<number> {
  try {
    return await stagedMutation(deps, parseArgs(argv));
  } catch (error) {
    // Fail closed: a check that cannot run must not wave the commit through.
    deps.log(`staged mutation check failed to run: ${String(error)}`);
    return 1;
  }
}

// biome-ignore format: one line, so the entry point is a covered line.
if (import.meta.main) process.exitCode = await main(resolve(fileURLToPath(new URL("..", import.meta.url))), undefined, process.argv.slice(2));
