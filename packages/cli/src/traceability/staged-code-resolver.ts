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

import { existsSync, realpathSync } from "node:fs";
import { builtinModules } from "node:module";
import os from "node:os";
import path from "node:path";
import { IMPORT_SPECIFIER } from "../operations/proof/code-certificates.js";
import {
  codeLanguage,
  prologLoadSpecs,
} from "../operations/proof/code-languages.js";
import {
  pythonDomainInterpreters,
  spawnSyncThroughFiles,
} from "../operations/proof/code-runner.js";

/** One entry of a directory of the staged tree. */
export type TreeEntry = Readonly<{ mode: string; type: string; oid: string }>;

/** The staged tree as the resolver reads it: one path, one blob at a time. */
export type TreeIndex = Readonly<{
  /** The entry at an exact path ("" is the root), links not followed. */
  entry(file: string): TreeEntry | undefined;
  read(file: string): Buffer;
  /** The names in a directory. */
  names(directory: string): readonly string[];
}>;

/** What loading a domain's file can reach in the staged tree. */
export type StagedLoads = Readonly<{
  /** The staged files loaded, the links followed, and the paths a load that resolves to nothing could have meant. */
  files: readonly string[];
  /** Some load could not be resolved to tracked files: read the whole tree. */
  unbounded: boolean;
}>;

export const SYMLINK_MODE = "120000";
const MAX_LINK_HOPS = 40;
const SCRIPT_EXTENSIONS = [
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".json",
];
const PROLOG_EXTENSIONS = [".pl", ".plt", ".pro", ".prolog"];
const PYTHON_STANDARD_LIBRARY = new Set(
  "abc antigravity argparse array ast asyncio atexit base64 bdb binascii bisect builtins bz2 cProfile calendar cmath cmd code codecs codeop collections colorsys compileall concurrent configparser contextlib contextvars copy copyreg csv ctypes curses dataclasses datetime dbm decimal difflib dis doctest email encodings ensurepip enum errno faulthandler fcntl filecmp fileinput fnmatch fractions ftplib functools gc genericpath getopt getpass gettext glob graphlib grp gzip hashlib heapq hmac html http idlelib imaplib importlib inspect io ipaddress itertools json keyword linecache locale logging lzma mailbox marshal math mimetypes mmap modulefinder msvcrt multiprocessing netrc nt ntpath nturl2path numbers opcode operator optparse os pathlib pdb pickle pickletools pkgutil platform plistlib poplib posix posixpath pprint profile pstats pty pwd py_compile pyclbr pydoc pydoc_data pyexpat queue quopri random re readline reprlib resource rlcompleter runpy sched secrets select selectors shelve shlex shutil signal site smtplib socket socketserver sqlite3 sre_compile sre_constants sre_parse ssl stat statistics string stringprep struct subprocess symtable sys sysconfig syslog tabnanny tarfile tempfile termios textwrap this threading time timeit tkinter token tokenize tomllib trace traceback tracemalloc tty turtle turtledemo types typing unicodedata unittest urllib uuid venv warnings wave weakref webbrowser winreg winsound wsgiref xml xmlrpc zipapp zipfile zipimport zlib zoneinfo".split(
    " ",
  ),
);
const BUILTIN_MODULES = new Set(builtinModules);

const join = (...parts: string[]): string => {
  const joined = path.posix.normalize(parts.filter((p) => p !== "").join("/"));
  return joined === "." ? "" : joined;
};
const parent = (file: string): string => {
  const dir = path.posix.dirname(file);
  return dir === "." ? "" : dir;
};

/** One import statement of a Python source. */
type PythonImport = Readonly<{
  /** Leading dots of a relative import, 0 for an absolute one. */
  level: number;
  /** The dotted module: `a.b` of `from a.b import c`, or of `import a.b`. */
  module: string;
  /** The names of a `from` import. */
  names: readonly string[];
}>;

/** What a Python source imports, and whether it loads a module by a computed name. */
type PythonImports = Readonly<{
  imports: readonly PythonImport[];
  dynamic: boolean;
}>;

// Python's own parser reads the source, so parenthesized and continued
// imports, imports inside functions and try blocks, and string literals that
// look like imports all come out right.
const PARSER = `
import ast, json, sys
tree = ast.parse(sys.stdin.read())
imports, dynamic = [], False
for node in ast.walk(tree):
    if isinstance(node, ast.Import):
        imports.extend({"level": 0, "module": alias.name, "names": []} for alias in node.names)
    elif isinstance(node, ast.ImportFrom):
        imports.append({"level": node.level, "module": node.module or "", "names": [alias.name for alias in node.names]})
    elif isinstance(node, ast.Call):
        callee = node.func.id if isinstance(node.func, ast.Name) else node.func.attr if isinstance(node.func, ast.Attribute) else ""
        if callee in ("import_module", "__import__"):
            first = node.args[0] if node.args else None
            if isinstance(first, ast.Constant) and isinstance(first.value, str) and not first.value.startswith("."):
                imports.append({"level": 0, "module": first.value, "names": []})
            else:
                dynamic = True
print(json.dumps({"imports": imports, "dynamic": dynamic}))
`;

/**
 * The imports of a Python source, parsed by the first interpreter the
 * domain read would use; null when none can parse it.
 */
function pythonImports(
  workspaceRoot: string,
  entry: string,
  source: string,
): PythonImports | null {
  for (const interpreter of pythonDomainInterpreters(workspaceRoot, entry)) {
    // -I keeps the repository's own modules off the parser's path.
    const run = spawnSyncThroughFiles(interpreter, ["-I", "-c", PARSER], {
      cwd: os.tmpdir(),
      input: source,
      timeout: 30_000,
    });
    if (run.error !== undefined || run.status !== 0) continue;
    try {
      return JSON.parse(run.stdout) as PythonImports;
    } catch {
      // Try the next interpreter.
    }
  }
  return null;
}

/** Where a symlink points, inside the tree; null when it leaves it. */
export function linkTarget(index: TreeIndex, link: string): string | null {
  const text = index.read(link).toString("utf8");
  if (path.posix.isAbsolute(text)) return null;
  const target = path.posix.normalize(path.posix.join(parent(link), text));
  return target.startsWith("..") ? null : target === "." ? "" : target;
}

/** Strip comments and trailing commas, then parse; undefined when invalid. */
function parseJsonc(text: string): unknown {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i] as string;
    if (c === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
      out += text.slice(i, j + 1);
      i = j;
    } else if (c === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
    } else if (c === "/" && text[i + 1] === "*") {
      i = text.indexOf("*/", i + 2);
      if (i < 0) return undefined;
      i++;
    } else out += c;
  }
  try {
    return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
  } catch {
    return undefined;
  }
}

/** Every string a package.json target (conditions, arrays, patterns) can name. */
function targetLeaves(target: unknown, star = ""): string[] {
  if (typeof target === "string")
    return target.startsWith("./") ? [target.replace("*", star)] : [];
  if (Array.isArray(target))
    return target.flatMap((t) => targetLeaves(t, star));
  if (typeof target === "object" && target !== null)
    return Object.values(target).flatMap((t) => targetLeaves(t, star));
  return [];
}

/** The value of the longest key of `map` that `name` matches, with its `*` capture. */
function matchKey(
  map: Readonly<Record<string, unknown>>,
  name: string,
): { value: unknown; star: string } | null {
  // A specifier can be any word, `constructor` among them.
  if (Object.hasOwn(map, name) && !name.includes("*"))
    return { value: map[name], star: "" };
  let best: { value: unknown; star: string; length: number } | null = null;
  for (const [key, value] of Object.entries(map)) {
    const at = key.indexOf("*");
    if (at < 0) continue;
    const prefix = key.slice(0, at);
    const suffix = key.slice(at + 1);
    if (
      name.length >= key.length - 1 &&
      name.startsWith(prefix) &&
      name.endsWith(suffix) &&
      (best === null || prefix.length > best.length)
    )
      best = {
        value,
        star: name.slice(prefix.length, name.length - suffix.length),
        length: prefix.length,
      };
  }
  return best;
}

/**
 * What loading `entry` reaches in the staged tree, resolved the way the
 * runtime resolves it: relative specifiers (through symlinked directories),
 * tsconfig `paths` and `baseUrl`, package.json `imports`, workspace packages
 * linked under node_modules, Python modules from the package root and the
 * repository root, and Prolog loads. A load that resolves to no tracked file
 * and to no installed or standard package makes the answer unbounded.
 */
export function resolveStagedLoads(
  index: TreeIndex,
  workspaceRoot: string,
  entry: string,
): StagedLoads {
  const found = new Set<string>();
  let unbounded = false;
  const blob = (file: string): boolean => index.entry(file)?.type === "blob";

  /** The real path of `file` with symlinked components followed (and recorded). */
  const follow = (file: string): string | null => {
    let parts = file === "" ? [] : file.split("/");
    for (let hop = 0; hop <= MAX_LINK_HOPS; hop++) {
      let current = "";
      let redirected = false;
      for (const [i, part] of parts.entries()) {
        const next = join(current, part);
        const staged = index.entry(next);
        if (staged === undefined) return null;
        if (staged.mode === SYMLINK_MODE) {
          found.add(next);
          const target = linkTarget(index, next);
          if (target === null) return null;
          parts = [
            ...(target === "" ? [] : target.split("/")),
            ...parts.slice(i + 1),
          ];
          redirected = true;
          break;
        }
        current = next;
      }
      if (!redirected) return current;
    }
    return null;
  };
  const real = (file: string): string | null => {
    const resolved = follow(file);
    return resolved !== null && blob(resolved) ? resolved : null;
  };

  const nearest = (from: string, name: string): string | null => {
    for (let dir = from; ; dir = parent(dir)) {
      const candidate = join(dir, name);
      const resolved = follow(candidate);
      if (resolved !== null && blob(resolved)) return resolved;
      if (dir === "") return null;
    }
  };
  const json = (file: string): Record<string, unknown> | undefined => {
    found.add(file);
    const value = parseJsonc(index.read(file).toString("utf8"));
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : undefined;
  };

  /** A script file `base` may name: itself, its compiled twin, an extension, an index. */
  const script = (base: string): string | null => {
    const extension = path.posix.extname(base);
    const stem = extension === "" ? base : base.slice(0, -extension.length);
    const resolvedBase = follow(base);
    if (resolvedBase !== null && index.entry(resolvedBase)?.type === "tree") {
      const manifest = real(join(base, "package.json"));
      if (manifest !== null) {
        const main = json(manifest)?.main;
        if (typeof main === "string") {
          const viaMain = script(join(base, main));
          if (viaMain !== null) return viaMain;
        }
      }
    }
    const candidates = [
      base,
      ...(/^\.[cm]?js$/.test(extension)
        ? [".ts", ".tsx", ".mts", ".cts"].map((ending) => stem + ending)
        : []),
      ...SCRIPT_EXTENSIONS.map((ending) => base + ending),
      ...SCRIPT_EXTENSIONS.map((ending) => `${base}/index${ending}`),
    ];
    for (const candidate of candidates) {
      const resolved = real(candidate);
      if (resolved !== null) return resolved;
    }
    // Resolving to nothing, the paths it could have meant matter.
    for (const candidate of candidates) found.add(candidate);
    return null;
  };

  /** The compiler options that map a bare specifier, from the nearest tsconfig. */
  const compilerOptions = (
    file: string,
  ): {
    baseUrl?: string;
    paths?: Record<string, unknown>;
    pathsBase: string;
  } => {
    type Options = {
      baseUrl?: string;
      paths?: Record<string, unknown>;
      pathsDir: string;
    };
    const load = (config: string, depth: number): Options => {
      const document = json(config);
      if (document === undefined) {
        unbounded = true;
        return { pathsDir: parent(config) };
      }
      const options = (document.compilerOptions ?? {}) as Record<
        string,
        unknown
      >;
      const extended = [document.extends]
        .flat()
        .filter((e) => typeof e === "string");
      let inherited: Options = { pathsDir: parent(config) };
      for (const ancestor of extended) {
        if (!ancestor.startsWith(".") || depth > 8) continue;
        const target = join(parent(config), ancestor);
        const resolved = real(
          target.endsWith(".json") ? target : `${target}.json`,
        );
        if (resolved !== null) inherited = load(resolved, depth + 1);
      }
      const baseUrl =
        typeof options.baseUrl === "string"
          ? join(parent(config), options.baseUrl)
          : inherited.baseUrl;
      const own = options.paths;
      const paths =
        typeof own === "object" && own !== null
          ? (own as Record<string, unknown>)
          : inherited.paths;
      return {
        ...(baseUrl === undefined ? {} : { baseUrl }),
        ...(paths === undefined ? {} : { paths }),
        pathsDir:
          typeof own === "object" && own !== null
            ? parent(config)
            : inherited.pathsDir,
      };
    };
    const config = nearest(parent(file), "tsconfig.json");
    if (config === null) return { pathsBase: "" };
    const { pathsDir, ...options } = load(config, 0);
    return { ...options, pathsBase: options.baseUrl ?? pathsDir };
  };

  /** Follow the leaves a package's manifest names under `directory`. */
  const manifestLoads = (directory: string, subpath: string): void => {
    const manifestFile = real(join(directory, "package.json"));
    const manifest = manifestFile === null ? undefined : json(manifestFile);
    const exported = manifest?.exports;
    let leaves: string[] = [];
    if (exported !== undefined) {
      const hasKeys =
        typeof exported === "object" &&
        exported !== null &&
        !Array.isArray(exported) &&
        Object.keys(exported).some((key) => key.startsWith("."));
      const map = hasKeys
        ? (exported as Record<string, unknown>)
        : { ".": exported };
      const matched = matchKey(map, subpath === "" ? "." : `./${subpath}`);
      if (matched !== null) leaves = targetLeaves(matched.value, matched.star);
    }
    if (subpath === "")
      for (const field of ["main", "module", "types"]) {
        const value = manifest?.[field];
        if (typeof value === "string") leaves.push(value);
      }
    if (leaves.length === 0) leaves = [subpath === "" ? "index" : subpath];
    // A leaf that is not tracked is build output: nothing staged loads it.
    for (const leaf of leaves) {
      const loaded = script(join(directory, leaf));
      if (loaded !== null) queue.push(loaded);
    }
  };

  /** The package directory node_modules links `name` to, when it is tracked. */
  const installed = (
    from: string,
    name: string,
  ): "external" | string | null => {
    const root = realpathSync(workspaceRoot);
    for (let dir = from; ; dir = parent(dir)) {
      const link = path.join(workspaceRoot, dir, "node_modules", name);
      if (existsSync(link)) {
        const relative = path.relative(root, realpathSync(link));
        if (
          relative.startsWith("..") ||
          path.isAbsolute(relative) ||
          relative.split(path.sep).includes("node_modules")
        )
          return "external";
        const directory = relative.split(path.sep).join("/");
        return index.entry(directory)?.type === "tree" ? directory : "external";
      }
      if (dir === "") return null;
    }
  };

  const scriptSpecifier = (file: string, specifier: string): void => {
    const here = parent(file);
    if (specifier.startsWith(".")) {
      const target = path.posix.normalize(path.posix.join(here, specifier));
      if (target.startsWith("..")) return;
      const loaded = script(target === "." ? "" : target);
      if (loaded !== null) queue.push(loaded);
      return;
    }
    if (
      specifier.startsWith("node:") ||
      specifier.startsWith("bun:") ||
      BUILTIN_MODULES.has(specifier.split("/")[0] as string) ||
      BUILTIN_MODULES.has(specifier)
    )
      return;
    if (specifier.startsWith("#")) {
      const manifestFile = nearest(here, "package.json");
      const imports =
        manifestFile === null ? undefined : json(manifestFile)?.imports;
      const matched =
        typeof imports === "object" && imports !== null
          ? matchKey(imports as Record<string, unknown>, specifier)
          : null;
      const root = manifestFile === null ? "" : parent(manifestFile);
      const leaves =
        matched === null ? [] : targetLeaves(matched.value, matched.star);
      const loads = leaves.flatMap((leaf) => {
        const loaded = script(join(root, leaf));
        return loaded === null ? [] : [loaded];
      });
      if (loads.length === 0) unbounded = true;
      queue.push(...loads);
      return;
    }
    if (
      path.posix.isAbsolute(specifier) ||
      /^[a-z][a-z0-9+.-]*:/i.test(specifier)
    ) {
      unbounded = true;
      return;
    }
    const options = compilerOptions(file);
    const mapped =
      options.paths === undefined ? null : matchKey(options.paths, specifier);
    if (mapped !== null) {
      const loads = [mapped.value]
        .flat()
        .filter((target) => typeof target === "string")
        .flatMap((target) => {
          const loaded = script(
            join(options.pathsBase, target.replace("*", mapped.star)),
          );
          return loaded === null ? [] : [loaded];
        });
      if (loads.length === 0) unbounded = true;
      queue.push(...loads);
      return;
    }
    if (options.baseUrl !== undefined) {
      const loaded = script(join(options.baseUrl, specifier));
      if (loaded !== null) {
        queue.push(loaded);
        return;
      }
    }
    const segments = specifier.split("/");
    const name = specifier.startsWith("@")
      ? segments.slice(0, 2).join("/")
      : (segments[0] as string);
    const subpath = segments.slice(name.split("/").length).join("/");
    const location = installed(here, name);
    if (location === null) unbounded = true;
    else if (location !== "external") manifestLoads(location, subpath);
  };

  const pythonSpecifiers = (file: string, source: string): void => {
    const roots = new Set<string>([""]);
    // The directory above the topmost package of the file is on sys.path.
    let top = parent(file);
    while (top !== "" && blob(join(top, "__init__.py"))) top = parent(top);
    roots.add(top);
    const module = (base: string, dotted: readonly string[]): boolean => {
      let at = base;
      for (const part of dotted) {
        at = join(at, part);
        const initial = real(join(at, "__init__.py"));
        if (initial !== null) {
          queue.push(initial);
          continue;
        }
        const plain = real(`${at}.py`);
        if (plain !== null) {
          queue.push(plain);
          return true;
        }
        // A directory without __init__.py is a namespace package.
        if (index.entry(at)?.type !== "tree") return false;
      }
      return dotted.length > 0;
    };
    const absolute = (dotted: readonly string[]): void => {
      let hit = false;
      for (const root of roots) hit = module(root, dotted) || hit;
      if (hit) return;
      const head = dotted[0] as string;
      if (!PYTHON_STANDARD_LIBRARY.has(head)) unbounded = true;
    };
    const parsed = pythonImports(workspaceRoot, file, source);
    // A source Python cannot parse, or a module loaded by a computed name,
    // may load anything.
    if (parsed === null || parsed.dynamic) unbounded = true;
    for (const { level, module: name, names: imported } of parsed?.imports ??
      []) {
      const dotted = name.split(".").filter((p) => p !== "");
      const names = imported.filter((n) => /^\w+$/.test(n));
      if (level > 0) {
        let base = parent(file);
        for (let i = 1; i < level; i++) base = parent(base);
        const initial = real(join(base, "__init__.py"));
        if (initial !== null) queue.push(initial);
        module(base, dotted);
        for (const item of names) module(base, [...dotted, item]);
      } else {
        absolute(dotted);
        for (const item of names)
          for (const root of roots) module(root, [...dotted, item]);
      }
    }
  };

  const prologLoads = (file: string, source: string): void => {
    for (const spec of prologLoadSpecs(source)) {
      if ("library" in spec) {
        // A library no ancestor holds is a system library: it is not staged code.
        for (let dir = parent(file); ; dir = parent(dir)) {
          for (const where of ["prolog", "", "lib"])
            for (const extension of PROLOG_EXTENSIONS) {
              const loaded = real(join(dir, where, spec.library + extension));
              if (loaded !== null) queue.push(loaded);
            }
          if (dir === "") break;
        }
        continue;
      }
      const base = join(parent(file), spec.path);
      const candidates = [base, ...PROLOG_EXTENSIONS.map((e) => base + e)];
      const loaded = candidates.find((candidate) => real(candidate) !== null);
      if (loaded === undefined)
        for (const candidate of candidates) found.add(candidate);
      else queue.push(real(loaded) as string);
    }
  };

  const queue: string[] = [];
  const seen = new Set<string>();
  const first = follow(entry);
  found.add(entry);
  if (first !== null && blob(first)) queue.push(first);
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    if (seen.has(next)) continue;
    seen.add(next);
    found.add(next);
    const language = codeLanguage(next);
    if (language === null) continue;
    // Beside the domain's own file, a Python or Prolog neighbour may load by name.
    if (language !== "js" && next === first)
      for (const name of index.names(parent(next)))
        if (codeLanguage(name) === language) {
          const neighbour = real(join(parent(next), name));
          if (neighbour !== null) queue.push(neighbour);
        }
    const source = index.read(next).toString("utf8");
    if (language === "js")
      for (const match of source.matchAll(IMPORT_SPECIFIER))
        scriptSpecifier(next, match[1] as string);
    else if (language === "python") pythonSpecifiers(next, source);
    else prologLoads(next, source);
  }
  return { files: [...found], unbounded };
}
