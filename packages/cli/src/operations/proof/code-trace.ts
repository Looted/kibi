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

import { readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { type CodeLanguage, codeLanguage } from "./code-languages.js";

/**
 * What reading a domain actually loaded, observed while the code ran: the
 * files it opened or imported, the directories it listed, and whether it did
 * something the observation cannot account for (a child process, the
 * network, a glob, or a runtime that cannot be observed). Paths are
 * workspace-relative with forward slashes.
 */
export type CodeTrace = Readonly<{
  files: readonly string[];
  directories: readonly string[];
  opaque: boolean;
}>;

/** The trace as the evaluator prints it: absolute paths. */
export type RawCodeTrace = Readonly<{
  files: readonly string[];
  directories: readonly string[];
  opaque: boolean;
}>;

/**
 * Observation for a TypeScript or JavaScript evaluator, run before the
 * domain is imported. Node and Bun hand out their builtin modules without an
 * import (`process.getBuiltinModule`), so the file system functions are
 * wrapped before the domain's own `import { readFileSync } from "node:fs"`
 * binds them. Node's synchronous module hooks report every module loaded;
 * Bun lists them in its require cache once the import is done. A runtime
 * with neither is reported opaque.
 */
export const JS_TRACE_PRELUDE = String.raw`
const __kibiTraceFinish = (() => {
  const files = new Set();
  const directories = new Set();
  let opaque = false;
  const getBuiltin = process.getBuiltinModule;
  if (typeof getBuiltin !== "function") return () => ({ files: [], directories: [], opaque: true });
  const fs = getBuiltin("node:fs");
  const path = getBuiltin("node:path");
  const url = getBuiltin("node:url");
  const mod = getBuiltin("node:module");
  const childProcess = getBuiltin("node:child_process");
  const realpath = fs.realpathSync;
  const named = (target) => {
    try {
      if (target instanceof URL) target = url.fileURLToPath(target);
      else if (typeof target === "string" && target.startsWith("file:")) target = url.fileURLToPath(target);
      else if (target instanceof Uint8Array) target = Buffer.from(target).toString();
    } catch {
      return null;
    }
    return typeof target === "string" ? path.resolve(target) : null;
  };
  const record = (into, target) => {
    const resolved = named(target);
    if (resolved === null) return;
    into.add(resolved);
    try { into.add(realpath(resolved)); } catch {}
  };
  const wrap = (target, name, before) => {
    const original = target?.[name];
    if (typeof original !== "function") return;
    const wrapped = function (...args) { before(args); return original.apply(this, args); };
    target[name] = Object.assign(wrapped, original);
  };
  const unaccounted = () => { opaque = true; };
  for (const target of [fs, fs.promises]) {
    for (const name of ["readFile", "readFileSync", "open", "openSync", "stat", "statSync", "lstat", "lstatSync", "access", "accessSync", "existsSync", "readlink", "readlinkSync", "realpath", "realpathSync", "createReadStream", "copyFile", "copyFileSync", "cp", "cpSync"])
      wrap(target, name, (args) => record(files, args[0]));
    for (const name of ["readdir", "readdirSync", "opendir", "opendirSync"])
      wrap(target, name, (args) => record(directories, args[0]));
    for (const name of ["glob", "globSync", "watch", "watchFile"]) wrap(target, name, unaccounted);
  }
  for (const name of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"])
    wrap(childProcess, name, unaccounted);
  wrap(globalThis, "fetch", unaccounted);
  const bun = globalThis.Bun;
  if (bun !== undefined) {
    wrap(bun, "file", (args) => record(files, args[0]));
    for (const name of ["spawn", "spawnSync", "$"]) wrap(bun, name, unaccounted);
    for (const name of ["scan", "scanSync"]) wrap(bun.Glob?.prototype, name, unaccounted);
  } else if (typeof mod.registerHooks === "function")
    mod.registerHooks({
      load(specifier, context, nextLoad) {
        if (typeof specifier === "string" && specifier.startsWith("file:")) record(files, specifier);
        return nextLoad(specifier, context);
      },
    });
  else opaque = true;
  mod.syncBuiltinESMExports();
  return () => {
    if (bun !== undefined)
      try {
        for (const file of Object.keys(mod.createRequire(path.join(process.cwd(), "kibi-trace.js")).cache)) record(files, file);
      } catch {
        opaque = true;
      }
    return { files: [...files], directories: [...directories], opaque };
  };
})();
`;

/**
 * Observation for a Python evaluator: an audit hook sees every `open` (the
 * import system opens each module's source) and directory listing, a child
 * process or a socket makes the read opaque, and the files of the modules
 * left in sys.modules are added at the end (a cached bytecode file is opened
 * instead of its source).
 */
export const PYTHON_TRACE_PRELUDE = String.raw`
import os as _kibi_os, sys as _kibi_sys
_kibi_files, _kibi_directories, _kibi_opaque = set(), set(), [False]
_KIBI_OPAQUE_EVENTS = {
    "subprocess.Popen", "os.system", "os.exec", "os.posix_spawn", "os.spawn", "os.fork", "os.forkpty",
    "socket.connect", "socket.getaddrinfo", "socket.gethostbyname", "ctypes.dlopen", "urllib.Request",
}
def _kibi_record(into, target):
    into.add(_kibi_os.path.abspath(_kibi_os.fsdecode(target)))
    into.add(_kibi_os.path.realpath(_kibi_os.fsdecode(target)))
def _kibi_audit(event, args):
    try:
        if event == "open":
            if isinstance(args[0], (str, bytes, _kibi_os.PathLike)):
                _kibi_record(_kibi_files, args[0])
        elif event in ("os.listdir", "os.scandir"):
            target = "." if args[0] is None else args[0]
            if isinstance(target, (str, bytes, _kibi_os.PathLike)):
                _kibi_record(_kibi_directories, target)
            else:
                _kibi_opaque[0] = True
        elif event in _KIBI_OPAQUE_EVENTS:
            _kibi_opaque[0] = True
    except Exception:
        _kibi_opaque[0] = True
_kibi_sys.addaudithook(_kibi_audit)
def _kibi_trace_finish():
    files, directories = set(_kibi_files), set(_kibi_directories)
    for module in list(_kibi_sys.modules.values()):
        try:
            origin = getattr(module, "__dict__", {}).get("__file__")
            if isinstance(origin, str):
                _kibi_record(files, origin)
            for entry in list(getattr(module, "__dict__", {}).get("__path__", None) or []):
                _kibi_record(directories, entry)
        except Exception:
            _kibi_opaque[0] = True
    return {"files": sorted(files), "directories": sorted(directories), "opaque": _kibi_opaque[0]}
`;

/** Read a trace an evaluator printed; undefined when it printed none. */
function parseRawTrace(value: unknown): RawCodeTrace | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { files, directories, opaque } = value as Record<string, unknown>;
  const strings = (list: unknown): list is string[] =>
    Array.isArray(list) && list.every((entry) => typeof entry === "string");
  if (!strings(files) || !strings(directories) || typeof opaque !== "boolean")
    return undefined;
  return { files, directories, opaque };
}

/** What a SWI-Prolog file can read at load time without a load directive. */
const PROLOG_READS =
  /\b(?:open|see|read_term|read_file_to_\w+|csv_read_file\w*|json_read\w*|http_open|directory_files|exists_file|exists_directory|expand_file_name|absolute_file_name|process_create|shell|tmp_file\w*)\s*\(/;

/**
 * The Prolog evaluator lists the source files it loaded; a file of the workspace that opens
 * other files while loading is something that list cannot account for.
 */
function prologTrace(
  raw: RawCodeTrace,
  workspaceRoot: string,
): RawCodeTrace {
  if (raw.opaque) return raw;
  // The libraries SWI-Prolog ships open files for their own use.
  const own = relativeTrace(raw, [workspaceRoot]).files.map((file) =>
    path.resolve(workspaceRoot, file),
  );
  const opaque = own.some((file) => {
    try {
      return PROLOG_READS.test(readFileSync(file, "utf8"));
    } catch {
      return false;
    }
  });
  return { ...raw, opaque };
}

/**
 * The trace an evaluator printed, read for `language`; undefined when it
 * printed none.
 */
export function readTrace(
  value: unknown,
  language: CodeLanguage,
  workspaceRoot: string,
): RawCodeTrace | undefined {
  const raw = parseRawTrace(value);
  return raw !== undefined && language === "prolog"
    ? prologTrace(raw, workspaceRoot)
    : raw;
}

function insideOf(root: string, absolute: string): string | null {
  const relative = path.relative(root, absolute);
  if (relative === ".." || relative.startsWith(`..${path.sep}`))
    return null;
  if (path.isAbsolute(relative)) return null;
  return relative.split(path.sep).join("/");
}

/**
 * The trace with its paths made relative to the workspace. `roots` are the
 * directories the code was read from (the scratch copy and the workspace it
 * stands for); a path outside all of them names nothing tracked.
 */
export function relativeTrace(
  raw: RawCodeTrace,
  roots: readonly string[],
): CodeTrace {
  const bases = roots.flatMap((root) => {
    try {
      return [path.resolve(root), realpathSync(root)];
    } catch {
      return [path.resolve(root)];
    }
  });
  const relative = (list: readonly string[]): string[] => {
    const found = new Set<string>();
    for (const absolute of list)
      for (const base of bases) {
        const inside = insideOf(base, absolute);
        if (inside !== null) found.add(inside);
      }
    return [...found];
  };
  return {
    files: relative(raw.files),
    directories: relative(raw.directories),
    opaque: raw.opaque,
  };
}

const LOADABLE_DATA = /\.(?:json|ya?ml|toml|csv|tsv|txt|ini|xml)$/i;

/**
 * Whether a staged path is code or the data code reads: what an opaque or
 * unobserved read can depend on.
 */
function isLoadablePath(file: string): boolean {
  return codeLanguage(file) !== null || LOADABLE_DATA.test(file);
}

/**
 * Whether a commit that stages `staged` can change what the read loaded. A
 * read with no trace, or an opaque one, may depend on any staged code or
 * data file.
 */
export function traceTouches(
  trace: CodeTrace | undefined,
  staged: ReadonlySet<string>,
): boolean {
  if (trace === undefined || trace.opaque)
    return [...staged].some(isLoadablePath);
  const files = new Set(trace.files);
  const directories = new Set(trace.directories);
  for (const file of staged) {
    if (files.has(file)) return true;
    const at = path.posix.dirname(file);
    if (directories.has(at === "." ? "" : at)) return true;
  }
  return false;
}
