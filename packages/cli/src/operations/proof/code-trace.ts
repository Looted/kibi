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
  /** Directories listed recursively: everything under them was looked at. */
  trees?: readonly string[];
  opaque: boolean;
}>;

/** The trace as the evaluator prints it: absolute paths. */
export type RawCodeTrace = Readonly<{
  files: readonly string[];
  directories: readonly string[];
  /** Directories listed recursively: everything under them was looked at. */
  trees?: readonly string[];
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
  const trees = new Set();
  let opaque = false;
  const getBuiltin = process.getBuiltinModule;
  if (typeof getBuiltin !== "function") return () => ({ files: [], directories: [], trees: [], opaque: true });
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
    for (const name of ["readFile", "readFileSync", "open", "openSync", "stat", "statSync", "lstat", "lstatSync", "access", "accessSync", "existsSync", "exists", "statfs", "statfsSync", "readlink", "readlinkSync", "realpath", "realpathSync", "createReadStream", "copyFile", "copyFileSync", "cp", "cpSync"])
      wrap(target, name, (args) => record(files, args[0]));
    for (const name of ["readdir", "readdirSync", "opendir", "opendirSync"])
      wrap(target, name, (args) => {
        record(directories, args[0]);
        if (args[1] !== null && typeof args[1] === "object" && args[1].recursive === true) record(trees, args[0]);
      });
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
    return { files: [...files], directories: [...directories], trees: [...trees], opaque };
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
_kibi_abspath, _kibi_fsdecode, _kibi_PathLike = _kibi_os.path.abspath, _kibi_os.fsdecode, _kibi_os.PathLike
def _kibi_record(into, target):
    into.add(_kibi_abspath(_kibi_fsdecode(target)))
def _kibi_audit(event, args):
    try:
        if event == "open":
            if isinstance(args[0], (str, bytes, _kibi_PathLike)):
                _kibi_record(_kibi_files, args[0])
        elif event in ("os.listdir", "os.scandir"):
            # The import system lists the directories it searches; what it finds is the module graph.
            if _kibi_sys._getframe(1).f_globals.get("__name__", "").startswith(("importlib", "zipimport")):
                return
            target = "." if args[0] is None else args[0]
            if isinstance(target, (str, bytes, _kibi_PathLike)):
                _kibi_record(_kibi_directories, target)
            else:
                _kibi_opaque[0] = True
        elif event in _KIBI_OPAQUE_EVENTS:
            _kibi_opaque[0] = True
    except Exception:
        _kibi_opaque[0] = True
_kibi_sys.addaudithook(_kibi_audit)
# Probing a path (exists, isfile, isdir, access) opens nothing, so it is wrapped here.
# os.path functions call os.stat and os.lstat, but ntpath (Windows, 3.12 and later) binds
# C versions of exists, isfile and isdir that do not, so those are wrapped as well. The
# import system keeps its own references and is not seen.
_kibi_originals = []
def _kibi_probe(owner, name):
    original = getattr(owner, name, None)
    if original is None:
        return
    _kibi_originals.append((owner, name, original))
    def probe(path, *args, **kwargs):
        try:
            if isinstance(path, (str, bytes, _kibi_PathLike)):
                _kibi_record(_kibi_files, path)
        except Exception:
            _kibi_opaque[0] = True
        return original(path, *args, **kwargs)
    setattr(owner, name, probe)
for _kibi_name in ("stat", "lstat", "access"):
    _kibi_probe(_kibi_os, _kibi_name)
for _kibi_owner in {id(m): m for m in (_kibi_os.path, _kibi_sys.modules.get("ntpath"), _kibi_sys.modules.get("posixpath"), _kibi_sys.modules.get("genericpath")) if m is not None}.values():
    for _kibi_name in ("exists", "isfile", "isdir", "lexists"):
        _kibi_probe(_kibi_owner, _kibi_name)
def _kibi_trace_finish():
    for owner, name, original in reversed(_kibi_originals):
        setattr(owner, name, original)
    files, directories = set(_kibi_files), set(_kibi_directories)
    for module in list(_kibi_sys.modules.values()):
        try:
            origin = getattr(module, "__dict__", {}).get("__file__")
            if isinstance(origin, str):
                _kibi_record(files, origin)
        except Exception:
            _kibi_opaque[0] = True
    for into in (files, directories):
        for name in list(into):
            try:
                into.add(_kibi_os.path.realpath(name))
            except Exception:
                _kibi_opaque[0] = True
    return {"files": sorted(files), "directories": sorted(directories), "opaque": _kibi_opaque[0]}
`;

/** Read a trace an evaluator printed; undefined when it printed none. */
function parseRawTrace(value: unknown): RawCodeTrace | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { files, directories, opaque, trees = [] } = value as Record<
    string,
    unknown
  >;
  const strings = (list: unknown): list is string[] =>
    Array.isArray(list) && list.every((entry) => typeof entry === "string");
  if (
    !strings(files) ||
    !strings(directories) ||
    !strings(trees) ||
    typeof opaque !== "boolean"
  )
    return undefined;
  return { files, directories, trees, opaque };
}

/** Libraries whose predicates compute and read nothing outside the program. */
const PROLOG_PURE_LIBRARIES = new Set([
  "lists",
  "apply",
  "aggregate",
  "pairs",
  "error",
  "option",
  "ordsets",
  "assoc",
  "dcg/basics",
  "yall",
  "apply_macros",
  "strings",
  "solution_sequences",
]);

/** Libraries the evaluator itself, or the pure ones above, load in turn. */
const PROLOG_SUPPORT_LIBRARIES = new Set([
  "http/json",
  "memfile",
  "predicate_options",
  "quasi_quotations",
  "record",
  "shlib",
  "dialect/swi/syspred_options",
]);

/** Built-ins that read or probe files, processes and the network. */
const PROLOG_READS =
  /(?:^|\n)\s*:-\s*include\(|\b(?:open|see|seeing|read|read_term\w*|read_line_to_\w+|read_file_to_\w+|get_char|get_code|get_byte|peek_\w+|consult|load_files|phrase_from_file|load_\w+|exists_file|exists_directory|access_file|size_file|time_file|directory_files|directory_file_path|absolute_file_name|expand_file_name|file_search_path|tmp_file\w*|process_create|shell|http_\w+|use_foreign_library)\s*\(/;
const PROLOG_LIBRARY = /\blibrary\(\s*([\w/]+)\s*\)/g;

/** The library a SWI-Prolog system file belongs to, or null when it is not one. */
function prologLibrary(file: string): string | null {
  const at = file.lastIndexOf("/library/");
  return at < 0 ? null : file.slice(at + "/library/".length).replace(/\.pl$/, "");
}

/**
 * A SWI-Prolog read lists the files it loaded (source_file/1, after the
 * query, so autoloaded libraries are in it), which cannot show what a loaded
 * file reads at run time. The read is opaque unless every system library
 * loaded is pure (or one the evaluator needs), and every workspace file
 * loaded names only such libraries and none of the built-ins that read
 * files, processes or the network.
 */
function prologTrace(
  raw: RawCodeTrace,
  workspaceRoot: string,
): RawCodeTrace {
  if (raw.opaque) return raw;
  const own = new Set(
    relativeTrace(raw, [workspaceRoot]).files.map((file) =>
      path.resolve(workspaceRoot, file),
    ),
  );
  const pure = (name: string) =>
    PROLOG_PURE_LIBRARIES.has(name) || PROLOG_SUPPORT_LIBRARIES.has(name);
  const opaque = raw.files.some((file) => {
    if (!own.has(path.resolve(file))) {
      const library = prologLibrary(file);
      return library === null || !pure(library);
    }
    let source: string;
    try {
      source = readFileSync(file, "utf8");
    } catch {
      // A file that cannot be read cannot be shown to read nothing.
      return true;
    }
    return (
      PROLOG_READS.test(source) ||
      [...source.matchAll(PROLOG_LIBRARY)].some(
        (match) => !PROLOG_PURE_LIBRARIES.has(match[1] as string),
      )
    );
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
    trees: relative(raw.trees ?? []),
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
 * data file. Otherwise a staged path counts when it is a path the read
 * probed or opened, or lies under one it listed or probed (a directory, at
 * any depth), existing or not.
 */
export function traceTouches(
  trace: CodeTrace | undefined,
  staged: ReadonlySet<string>,
): boolean {
  if (trace === undefined || trace.opaque)
    return [...staged].some(isLoadablePath);
  const observed = [...trace.files, ...trace.directories];
  return [...staged].some((file) =>
    observed.some(
      (seen) => seen === "" || file === seen || file.startsWith(`${seen}/`),
    ),
  );
}
