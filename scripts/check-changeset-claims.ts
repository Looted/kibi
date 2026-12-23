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
 * Checks the claims of every pending changeset (see changeset-claims.ts).
 *
 *   bun run scripts/check-changeset-claims.ts             # the working tree
 *   bun run scripts/check-changeset-claims.ts --staged    # the Git index
 *
 * `--staged` is the pre-commit entry: it reads the changesets and the test
 * files they link from the index, so it judges what the commit would record.
 * Each link is also run: the linked test is run alone with `KIBI_ROUTE_TRACE`
 * set, and must pass and enter a public route (CLI, MCP tool or host hook).
 * The gate runs the links of the changesets the commit touches; the
 * working-tree form (CI) runs every link; `--static` runs none.
 */

import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  DONE_FILE,
  INVERTED_FILE,
  ROUTE_TRACE_ENV,
  RUNNERS_FILE,
  readRouteTrace,
} from "../packages/agent-core/src/route-trace";
import {
  type ClaimRepo,
  type LinkOptions,
  type RouteRun,
  type RouteRunner,
  checkChangesetClaims,
} from "./changeset-claims";

/** Reads files and lists `.changeset` as the Git index holds them. */
export function indexRepo(cwd: string): ClaimRepo {
  const git = (args: string[]) =>
    spawnSync("git", args, { cwd, encoding: "utf8", maxBuffer: 64 << 20 });
  return {
    read: (path) => {
      const shown = git(["show", `:${path}`]);
      return shown.status === 0 ? shown.stdout : undefined;
    },
    list: (dir) => {
      const listed = git(["ls-files", "-z", "--", dir]);
      if (listed.status !== 0) return [];
      return listed.stdout
        .split("\0")
        .filter((line) => line.startsWith(`${dir}/`))
        .map((line) => line.slice(dir.length + 1))
        .filter((name) => name !== "" && !name.includes("/"));
    },
  };
}

export function worktreeRepo(cwd: string): ClaimRepo {
  return {
    read: (path) => {
      const file = join(cwd, path);
      return existsSync(file) ? readFileSync(file, "utf8") : undefined;
    },
    list: (dir) =>
      existsSync(join(cwd, dir)) ? readdirSync(join(cwd, dir)) : [],
  };
}

/** What `bun test` printed for one run: tests passed and failed. */
export function parseBunCounts(output: string): { pass: number; fail: number } {
  const count = (word: string) =>
    Number(new RegExp(`^\\s*(\\d+) ${word}\\b`, "m").exec(output)?.[1] ?? 0);
  return { pass: count("pass"), fail: count("fail") };
}

/**
 * The environment a linked test runs in: the caller's, without the variables
 * that make a sandboxed CLI attach to this checkout's branch or paths (the
 * tests' own `isolatedCliSandboxEnv` removes the same ones), plus the trace.
 */
export function routeRunnerEnv(
  base: NodeJS.ProcessEnv,
  trace: string,
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...base };
  for (const key of Object.keys(env)) {
    if (
      key.startsWith("GIT_") ||
      key === "KIBI_BRANCH" ||
      key === "KIBI_WORKSPACE" ||
      key === "KIBI_PROJECT_ROOT" ||
      key === "KIBI_ROOT" ||
      key === "KB_PATH" ||
      key.startsWith("KIBI_PROOF_") ||
      /^KIBI_.+_PATH$/.test(key)
    ) {
      Reflect.deleteProperty(env, key);
    }
  }
  env[ROUTE_TRACE_ENV] = trace;
  return env;
}

/** The packed end-to-end suites run on Node against built tarballs. */
const PACKED_E2E = "documentation/tests/e2e/packed/";

/**
 * Whether a TypeScript suite runs on `node:test`: it imports `node:test`, and
 * the `test` script of its package starts `node --test`. A `node:test` import
 * alone is not enough, since `bun test` runs such a file too.
 */
function isNodeTypeScriptTest(cwd: string, relativePath: string): boolean {
  if (!relativePath.endsWith(".test.ts")) return false;
  const root = /^packages\/[^/]+\//.exec(relativePath)?.[0];
  if (root === undefined) return false;
  const manifest = join(cwd, root, "package.json");
  const file = join(cwd, relativePath);
  if (!existsSync(manifest) || !existsSync(file)) return false;
  const script = (
    JSON.parse(readFileSync(manifest, "utf8")) as {
      scripts?: { test?: string };
    }
  ).scripts?.test;
  return (
    /\bnode\b[^&|;]*\s--test\s/.test(script ?? "") &&
    /^import\b[^;]*?from\s*["']node:test["']/m.test(readFileSync(file, "utf8"))
  );
}

/**
 * Whether a non-packed linked test file runs on `node:test` instead of
 * `bun:test`. JS test modules (`*.test.mjs` / `*.test.cjs`) run directly under
 * `node --test`, TypeScript suites as `isNodeTypeScriptTest` says; other `.ts`
 * files run under `bun test` (except packed E2E suites under `PACKED_E2E`,
 * which run via `run-proof-packed-e2e.mjs`).
 */
function isNodeTestFile(cwd: string, relativePath: string): boolean {
  return (
    relativePath.endsWith(".test.mjs") ||
    relativePath.endsWith(".test.cjs") ||
    isNodeTypeScriptTest(cwd, relativePath)
  );
}

/** What the TAP summary of a Node test run printed: tests passed and failed. */
export function parseNodeCounts(output: string): {
  pass: number;
  fail: number;
} {
  const count = (word: string) =>
    Number(new RegExp(`^# ${word} (\\d+)\\s*$`, "m").exec(output)?.[1] ?? 0);
  return { pass: count("pass"), fail: count("fail") + count("cancelled") };
}

/** Marks the running test in the trace directory (see route-trace-node-preload.mjs). */
const NODE_PRELOAD = fileURLToPath(
  new URL("./route-trace-node-preload.mjs", import.meta.url),
);

/** Marks the running test in the trace directory (see route-trace-preload.ts). */
const PRELOAD = fileURLToPath(
  new URL("./route-trace-preload.ts", import.meta.url),
);

/**
 * Runs one linked test alone with `KIBI_ROUTE_TRACE` pointing at a fresh
 * directory, and reads the routes the CLI, MCP server and hooks it started
 * wrote there. A bun test is selected with `-t`; a `node:test` suite runs on
 * Node with `--import` and `--test-name-pattern`; a packed end-to-end test
 * runs on Node through the proof runner. Both patterns are anchored to the
 * test's own title, and a preload names the running test.
 */
export function testRouteRunner(
  cwd: string,
  timeoutMs = 900_000,
  spawn: typeof spawnSync = spawnSync,
): RouteRunner {
  return (link) => {
    const packed = link.path.startsWith(PACKED_E2E);
    const nodeTest = !packed && isNodeTestFile(cwd, link.path);
    const trace = mkdtempSync(join(tmpdir(), "kibi-route-trace-"));
    try {
      // The full name is "<describe> <test>": match the test's own title at
      // the end, so a longer title that contains it does not run too.
      const pattern = `(?:^| )${link.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`;
      const [command, args] = packed
        ? ["node", ["scripts/run-proof-packed-e2e.mjs", link.path]]
        : nodeTest
          ? [
              "node",
              [
                ...(link.path.endsWith(".ts")
                  ? [
                      "--experimental-strip-types",
                      "--disable-warning=ExperimentalWarning",
                    ]
                  : []),
                "--import",
                NODE_PRELOAD,
                "--test",
                "--test-reporter=tap",
                `--test-name-pattern=${pattern}`,
                link.path,
              ],
            ]
          : [
              "bun",
              ["test", "--preload", PRELOAD, `./${link.path}`, "-t", pattern],
            ];
      const run = spawn(command as string, args as string[], {
        cwd,
        encoding: "utf8",
        timeout: timeoutMs,
        maxBuffer: 64 << 20,
        env: {
          ...routeRunnerEnv(process.env, trace),
          ...(packed
            ? {
                KIBI_PACKED_TEST_NAME_PATTERN: pattern,
                KIBI_PACKED_IMPORT: NODE_PRELOAD,
              }
            : {}),
        },
      });
      const output = `${run.stdout ?? ""}\n${run.stderr ?? ""}`;
      const tail = output.trim().split("\n").slice(-15).join("\n");
      const counts =
        packed || nodeTest ? parseNodeCounts(output) : parseBunCounts(output);
      if (run.error) {
        const code = (run.error as NodeJS.ErrnoException).code;
        const detail =
          code === "ETIMEDOUT"
            ? `running it alone timed out after ${timeoutMs}ms`
            : `running it alone failed to start (${code ?? run.error.message})`;
        return {
          ran: false,
          passed: false,
          routes: [],
          refused: tail ? `${detail}:\n${tail}` : detail,
          output: tail,
        };
      }
      if (run.signal) {
        const detail = `running it alone was terminated by signal ${run.signal}`;
        return {
          ran: counts.pass + counts.fail > 0,
          passed: false,
          routes: [],
          refused: tail ? `${detail}:\n${tail}` : detail,
          output: tail,
        };
      }
      // The test runner's own processes: a route entered inside them was not
      // entered by a Kibi process the test started, so it is no evidence.
      const runners = new Set<number>([run.pid ?? -1]);
      for (const pid of readLines(join(trace, RUNNERS_FILE))) {
        runners.add(Number(pid));
      }
      const done = readLines(join(trace, DONE_FILE));
      const result: RouteRun = {
        ran: counts.pass + counts.fail > 0,
        // A plain pass: the runner says so, and the preload saw the body of the
        // linked test return without throwing (a `failing` test passes when its
        // body throws, which proves nothing).
        passed:
          run.status === 0 &&
          counts.fail === 0 &&
          counts.pass > 0 &&
          done.includes(link.name) &&
          !existsSync(join(trace, INVERTED_FILE)),
        inverted: existsSync(join(trace, INVERTED_FILE)),
        // Only entries made while the linked test itself ran count: the
        // preload names the running test, so setup and other tests do not.
        routes: readRouteTrace(trace).filter(
          (entry) => entry.test === link.name && !runners.has(entry.pid),
        ),
        matched: counts.pass + counts.fail,
        output: tail,
      };
      return result;
    } finally {
      rmSync(trace, { recursive: true, force: true });
    }
  };
}

function readLines(file: string): string[] {
  return existsSync(file)
    ? readFileSync(file, "utf8")
        .split("\n")
        .filter((line) => line !== "")
    : [];
}

/** The changesets the index adds or changes, as `<name>.md` file names. */
export function stagedChangesets(cwd: string): Set<string> {
  const listed = spawnSync(
    "git",
    [
      "diff",
      "--cached",
      "--name-only",
      "--diff-filter=ACMR",
      "-z",
      "--",
      ".changeset",
    ],
    { cwd, encoding: "utf8" },
  );
  return new Set(
    (listed.stdout ?? "")
      .split("\0")
      .filter((name) => name.startsWith(".changeset/"))
      .map((name) => name.slice(".changeset/".length)),
  );
}

/** The files with changes that are not staged, as repository paths. */
export function unstagedFiles(cwd: string): Set<string> {
  const listed = spawnSync("git", ["diff", "--name-only", "-z"], {
    cwd,
    encoding: "utf8",
    maxBuffer: 64 << 20,
  });
  return new Set((listed.stdout ?? "").split("\0").filter((n) => n !== ""));
}

/** Runs the check; returns the process exit code. */
export function main(
  argv: readonly string[],
  cwd: string = process.cwd(),
  out: { log: (line: string) => void; error: (line: string) => void } = console,
  run: RouteRunner | null = testRouteRunner(cwd),
): number {
  const staged = argv.includes("--staged");
  // `--static` skips running the links (the proof of this script runs it).
  let runner = argv.includes("--static") ? null : run;
  if (staged && runner) {
    // The run uses the working tree; the claim is judged on the index.
    const unstaged = unstagedFiles(cwd);
    const inner = runner;
    runner = (link) =>
      unstaged.has(link.path)
        ? {
            ran: false,
            passed: false,
            routes: [],
            refused: `${link.path} has unstaged changes, and the ledger would run the working tree instead of what is staged; stage or discard them`,
          }
        : inner(link);
  }
  const repo = staged ? indexRepo(cwd) : worktreeRepo(cwd);
  // The gate runs the links of the changesets the commit touches; CI runs all.
  const changed = staged ? stagedChangesets(cwd) : undefined;
  const options: LinkOptions = {
    run: runner ?? undefined,
    runFor: changed ? (file) => changed.has(file) : undefined,
  };
  const report = checkChangesetClaims(repo, options);
  for (const note of report.notes) out.log(`note: ${note}`);
  if (report.problems.length === 0) {
    out.log(
      `Changeset claims: ${report.claims.length} claim(s), each linked to a test.`,
    );
    return 0;
  }
  for (const problem of report.problems) out.error(`✗ ${problem}`);
  out.error(
    "Link a claim to its test with `<!-- test: path/to/file.test.ts::test name -->` after the sentence (see CONTRIBUTING.md, 'Changeset claims'), or reword the sentence.",
  );
  return 1;
}

if (import.meta.main) process.exitCode = main(process.argv.slice(2));
