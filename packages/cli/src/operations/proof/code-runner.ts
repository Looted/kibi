/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import { spawnSync } from "node:child_process";
import {
  closeSync,
  existsSync,
  mkdtempSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { resolveSwipl, swiplChildEnv } from "../../prolog/swipl-resolver.js";
import { utf8LocaleEnv } from "../../prolog/utf8-transport.js";
import {
  type CodeLanguage,
  codeLanguage,
  unsupportedLanguageReason,
} from "./code-languages.js";

/**
 * How Kibi runs a small evaluator script against the workspace's own code:
 * the TypeScript and JavaScript runners (bun, the workspace's tsx, node with
 * type stripping), the Python interpreters a project uses and the SWI-Prolog
 * Kibi's engine runs on. The proof kinds
 * that read a model from the code (exhaustive domains, rule tables, state
 * machines, patterns, data schemas, route tables) all load code this way.
 */

// Node's type stripping resolves only exact specifiers. TypeScript apps
// import relative modules without an extension, or with `.js` for a `.ts`
// file; this resolve hook retries those as the TypeScript files they name.
// As in TypeScript, a file comes before a directory of the same name, and a
// specifier that can only name a directory (`.`, `..`, or a trailing slash)
// resolves to its index, never to a file beside the directory.
export const TS_RESOLVE_HOOKS = `
const FILE_SUFFIXES = [".ts", ".tsx", ".mts", ".cts", ".js", ".mjs"];
const INDEX_SUFFIXES = ["/index.ts", "/index.tsx", "/index.js"];
export async function resolve(specifier, context, next) {
  try {
    return await next(specifier, context);
  } catch (error) {
    if ((error?.code !== "ERR_MODULE_NOT_FOUND" && error?.code !== "ERR_UNSUPPORTED_DIR_IMPORT") || !/^\\.\\.?(\\/|$)/.test(specifier)) throw error;
    const directory = /(\\/|(^|\\/)\\.\\.?)$/.test(specifier);
    const base = directory ? specifier.replace(/\\/+$/, "") : specifier.replace(/\\.[cm]?js$/, "");
    for (const suffix of directory ? INDEX_SUFFIXES : [...FILE_SUFFIXES, ...INDEX_SUFFIXES]) {
      try {
        return await next(base + suffix, context);
      } catch {}
    }
    throw error;
  }
}
`;

export function workspaceBin(workspaceRoot: string, name: string): string | null {
  let dir = path.resolve(workspaceRoot);
  for (;;) {
    const candidate = path.join(dir, "node_modules", ".bin", name);
    if (existsSync(candidate)) return candidate;
    if (path.dirname(dir) === dir) return null;
    dir = path.dirname(dir);
  }
}

/**
 * The Python interpreters a domain loads with, most specific first: the
 * KIBI_PYTHON override, the active virtualenv, a project virtualenv (`.venv`
 * or `venv`) between the domain file and the workspace root, then python3
 * and python on PATH. The system interpreter usually cannot import the
 * project's dependencies, so a project environment comes before it.
 */
export function pythonDomainInterpreters(
  workspaceRoot: string,
  sourceFile: string,
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  const interpreters: string[] = [];
  const add = (candidate: string | undefined) => {
    if (candidate && !interpreters.includes(candidate))
      interpreters.push(candidate);
  };
  add(env.KIBI_PYTHON?.trim() || undefined);
  const venvPython = (venv: string): string | undefined =>
    [
      path.join(venv, "bin", "python"),
      path.join(venv, "Scripts", "python.exe"),
    ].find((candidate) => existsSync(candidate));
  if (env.VIRTUAL_ENV) add(venvPython(env.VIRTUAL_ENV));
  const root = path.resolve(workspaceRoot);
  const dir = path.dirname(path.resolve(root, sourceFile));
  // Walk up to the root, one step per directory below it; a directory
  // outside it (the filesystem root included) is checked alone.
  const below = path.relative(root, dir);
  const steps =
    below === ".." || below.startsWith(`..${path.sep}`)
      ? 0
      : below.split(path.sep).filter(Boolean).length;
  const ancestors = Array.from({ length: steps + 1 }, (_, up) =>
    path.resolve(dir, ...Array<string>(up).fill("..")),
  );
  for (const ancestor of ancestors)
    for (const name of [".venv", "venv"])
      add(venvPython(path.join(ancestor, name)));
  add("python3");
  add("python");
  return interpreters;
}

/**
 * spawnSync with the child's stdin, stdout and stderr in temp files instead
 * of pipes. Bun can miss the readiness event of a child's pipe, which leaves
 * a synchronous spawn waiting until its timeout although the child has long
 * exited; with no pipes the call only waits for the process to exit.
 */
export function spawnSyncThroughFiles(
  command: string,
  args: readonly string[],
  options: Readonly<{
    cwd?: string;
    input?: string;
    timeout: number;
    env?: NodeJS.ProcessEnv | undefined;
  }>,
): { error: Error | undefined; status: number | null; stdout: string; stderr: string } {
  const dir = mkdtempSync(path.join(os.tmpdir(), "kibi-spawn-"));
  try {
    const inPath = path.join(dir, "stdin");
    const outPath = path.join(dir, "stdout");
    const errPath = path.join(dir, "stderr");
    writeFileSync(inPath, options.input ?? "");
    const fds = [openSync(inPath, "r"), openSync(outPath, "w"), openSync(errPath, "w")];
    let run: ReturnType<typeof spawnSync>;
    try {
      run = spawnSync(command, [...args], {
        cwd: options.cwd,
        // An undefined env inherits process.env, as an absent one does.
        env: options.env,
        stdio: fds,
        timeout: options.timeout,
      });
    } finally {
      for (const fd of fds) closeSync(fd);
    }
    return {
      error: run.error,
      status: run.status,
      stdout: readFileSync(outPath, "utf8"),
      stderr: readFileSync(errPath, "utf8"),
    };
  } finally {
    // The directory was created above, so removing it needs no force.
    rmSync(dir, { recursive: true });
  }
}

/** The line of a runner's stderr that names the failure. */
function failureLine(stderr: string, language: CodeLanguage): string {
  // Blank lines, the edges included, are dropped after trimming.
  const lines = stderr
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
  // A Python traceback names the exception on its last line.
  return (language === "python" ? lines.at(-1) : lines[0]) ?? "";
}

type Runner = Readonly<{ command: string; argv: string[]; env?: NodeJS.ProcessEnv }>;

/**
 * Run an evaluator script against the workspace code and return the JSON it
 * prints last. A TypeScript or JavaScript file runs with bun when it is on
 * PATH, else the workspace's tsx, else node's type stripping (which retries
 * extensionless relative imports as TypeScript files); a Python file (`.py`)
 * runs with the first interpreter pythonDomainInterpreters finds; a
 * SWI-Prolog file (`.pl`, `.plt`) runs with the SWI-Prolog Kibi resolves for
 * its engine. A runner whose output `accept` rejects (or that fails to
 * start) yields to the next. A file in a language the caller has no script
 * for refuses.
 */
export function runCodeEvaluator(
  workspaceRoot: string,
  sourceFile: string,
  scripts: Readonly<Partial<Record<CodeLanguage, string>>>,
  args: readonly string[],
  accept: (parsed: unknown) => boolean = () => true,
  options: Readonly<{
    runners?: readonly ("bun" | "tsx" | "node")[];
  }> = {},
):
  | { ok: true; value: unknown; language: CodeLanguage }
  | { ok: false; failure: string; language: CodeLanguage | null } {
  const detected = codeLanguage(sourceFile);
  // An unknown language (null) indexes the "null" key no caller sets, so it
  // has no script either.
  const script = scripts[detected as CodeLanguage];
  if (script === undefined)
    return {
      ok: false,
      failure: unsupportedLanguageReason(
        "this reader",
        (Object.keys(scripts) as CodeLanguage[]).filter((key) => scripts[key] !== undefined),
        [sourceFile],
      ),
      language: detected,
    };
  const language = detected as CodeLanguage;
  const fail = (failure: string) => ({ ok: false, failure, language }) as const;
  let scriptDir: string | null = null;
  let runners: Runner[];
  if (language === "prolog") {
    let swipl: ReturnType<typeof resolveSwipl>;
    try {
      swipl = resolveSwipl();
    } catch (error) {
      // split always yields a first line.
      return fail(
        error instanceof Error ? (error.message.split("\n")[0] as string) : String(error),
      );
    }
    // swipl runs a script from a file, not from an argument.
    scriptDir = mkdtempSync(path.join(os.tmpdir(), "kibi-prolog-"));
    const scriptFile = path.join(scriptDir, "evaluator.pl");
    writeFileSync(scriptFile, script);
    runners = [
      {
        command: swipl.bin,
        argv: [scriptFile, "--"],
        env: {
          ...process.env,
          ...utf8LocaleEnv(),
          ...swiplChildEnv(swipl),
        },
      },
    ];
  } else if (language === "python")
    runners = pythonDomainInterpreters(workspaceRoot, sourceFile).map(
      (interpreter) => ({ command: interpreter, argv: ["-c", script] }),
    );
  else {
    const tsx = workspaceBin(workspaceRoot, "tsx");
    const available: Readonly<Record<"bun" | "tsx" | "node", Runner[]>> = {
      bun: [{ command: "bun", argv: ["-e", script] }],
      tsx: tsx === null ? [] : [{ command: tsx, argv: ["--eval", script, "--"] }],
      node: [
        {
          command: process.execPath,
          argv: [
            "--experimental-strip-types",
            "--no-warnings",
            "--input-type=module",
            "-e",
            script,
          ],
        },
      ],
    };
    runners = (options.runners ?? ["bun", "tsx", "node"]).flatMap(
      (runner) => available[runner],
    );
  }
  let failure = "";
  try {
    for (const { command, argv, env } of runners) {
      const run = spawnSyncThroughFiles(command, [...argv, ...args], {
        cwd: workspaceRoot,
        timeout: 60_000,
        env,
      });
      if (run.error) continue;
      // split always yields a last line.
      const line = run.stdout.trim().split("\n").pop() as string;
      try {
        const parsed = JSON.parse(line) as unknown;
        if (accept(parsed)) return { ok: true, value: parsed, language };
      } catch {
        // Fall through to the next runner.
      }
      failure = failureLine(run.stderr, language);
    }
  } finally {
    if (scriptDir !== null) rmSync(scriptDir, { recursive: true });
  }
  return fail(failure);
}
