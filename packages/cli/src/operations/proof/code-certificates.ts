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

import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { loadEntities } from "../../public/operations/discovery-entities.js";
import {
  runOperationJsonQuery,
  toPrologAtom,
} from "../../public/operations/prolog-json.js";
import type {
  OperationContext,
  PrologPort,
} from "../../public/operations/runtime-types.js";
import {
  canonicalCertificateJson,
  certificateDigest,
} from "../../public/proof-certificates.js";
import {
  CODE_CERTIFICATE_VERSION,
  type ProofContract,
  type ProofKind,
  isCertificateProofKind,
} from "../../public/proof-protocol.js";
import {
  describeSource,
  normalizeSourceSpec,
  readSource,
} from "../../public/proof-sources.js";
import {
  pythonDomainInterpreters,
  runCodeEvaluator,
  spawnSyncThroughFiles,
  TS_RESOLVE_HOOKS,
} from "./code-runner.js";
import {
  CODE_LANGUAGE_NAMES,
  codeLanguage,
  prologLoadSpecs,
  stripPrologExtension,
  unsupportedLanguageReason,
} from "./code-languages.js";
import {
  JS_TRACE_PRELUDE,
  PYTHON_TRACE_PRELUDE,
  type RawCodeTrace,
  readTrace,
} from "./code-trace.js";
import { PROLOG_EVALUATOR } from "./prolog-evaluator.js";
import { evaluateSourceCode } from "./source-code-readers.js";
import {
  machineCertificateProblem,
  patternCertificateProblem,
  ruleCertificateProblem,
} from "./code-models.js";

/**
 * What a receipt records about its contract's kind: the evidence level it
 * supports and, for a certificate kind, the certificate and its re-check.
 */
export type CertificateVerdict = Readonly<{
  kind: ProofKind;
  evidence_level: "proved" | "tested";
  certificate?: Readonly<Record<string, unknown>>;
  certificate_digest?: string;
  certificate_rejection?: string;
}>;

export type SymbolRow = Readonly<{ id: string; title: string; sourceFile: string }>;

function record(value: unknown): Record<string, unknown> | null {
  // null is an object too, and stays null.
  return typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown> | null)
    : null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export async function loadSymbol(
  context: OperationContext,
  symbolId: string,
): Promise<SymbolRow | null> {
  // An empty id would match every symbol, so it names none.
  if (context.prolog === undefined || symbolId === "") return null;
  const [row] = await loadEntities(context.prolog, {
    id: symbolId,
    type: "symbol",
  });
  if (!row) return null;
  const sourceFile = text(row.sourceFile) || text(row.source_file);
  return { id: symbolId, title: text(row.title), sourceFile };
}

export function readWorkspaceFile(workspaceRoot: string, relative: string) {
  const absolute = path.resolve(workspaceRoot, relative);
  if (!absolute.startsWith(path.resolve(workspaceRoot) + path.sep)) return null;
  return existsSync(absolute) ? readFileSync(absolute, "utf8") : null;
}

export const IMPORT_SPECIFIER =
  /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["']([^"']+)["']/g;

/**
 * Whether `source` (at `sourcePath`) imports `targetPath` and names
 * `identifier`: the domain is read from the code, not hand-listed. A suite
 * that tests compiled output imports the domain from the TypeScript
 * project's `outDir`; given the workspace root, such an import counts when it
 * maps back to the domain's source file under `rootDir`. A SWI-Prolog proof
 * names the predicate and loads its file (use_module, ensure_loaded, consult
 * or a load list), or is the plunit file beside it (`x.plt` for `x.pl`).
 */
export function importsDomain(
  source: string,
  sourcePath: string,
  targetPath: string,
  identifier: string,
  workspaceRoot?: string,
): boolean {
  if (codeLanguage(targetPath) === "prolog")
    return prologLoadsModule(source, sourcePath, targetPath, identifier);
  // A dotted export (BRAND.name) is imported under its head.
  const imported = identifier.split(".")[0] as string;
  if (imported === "" || !new RegExp(`\\b${escapeRegExp(imported)}\\b`).test(source))
    return false;
  const target = stripExtension(path.normalize(targetPath));
  if (/\.py$/i.test(sourcePath))
    return pythonImportsModule(source, sourcePath, targetPath);
  for (const match of source.matchAll(IMPORT_SPECIFIER)) {
    const specifier = match[1] as string;
    if (!specifier.startsWith(".")) continue;
    const joined = path.normalize(path.join(path.dirname(sourcePath), specifier));
    if (stripExtension(joined) === target) return true;
    if (workspaceRoot === undefined) continue;
    const mapped = compiledToSourcePath(workspaceRoot, joined);
    if (mapped !== null && stripExtension(mapped) === target) return true;
  }
  return false;
}

/**
 * Whether a SWI-Prolog proof names the predicate `identifier` (Name/Arity,
 * optionally module-qualified) and loads the file at `targetPath`: a relative
 * path resolved from the proof's directory, `library(X)` for a pack's
 * `prolog/X.pl`, or the plunit convention of a `.plt` file beside its `.pl`.
 */
function prologLoadsModule(
  source: string,
  sourcePath: string,
  targetPath: string,
  identifier: string,
): boolean {
  // A module qualifier (lists:member/2) ends at the first colon.
  const name = identifier
    .slice(identifier.indexOf(":") + 1)
    .replace(/\/\/?\d+$/, "");
  if (name === "" || !new RegExp(`(?<![\\w])${escapeRegExp(name)}(?![\\w])`).test(source))
    return false;
  const target = stripPrologExtension(targetPath);
  if (stripPrologExtension(sourcePath) === target && /\.plt$/i.test(sourcePath))
    return true;
  return prologLoadSpecs(source).some((spec) =>
    "library" in spec
      ? `${path.sep}${target}`.endsWith(
          `${path.sep}prolog${path.sep}${path.normalize(spec.library)}`,
        )
      : stripPrologExtension(path.join(path.dirname(sourcePath), spec.path)) === target,
  );
}

const PYTHON_FROM_IMPORT = /^\s*from\s+(\.*)([\w.]*)\s+import\b/gm;
const PYTHON_IMPORT = /^\s*import\s+([\w.]+(?:\s*,\s*[\w.]+)*)/gm;

/**
 * Whether a Python proof imports the module at `targetPath`: a relative
 * `from .mod import X` resolved from the proof's package, or an absolute
 * `from pkg.mod import X` / `import pkg.mod` whose dotted path names the
 * file's trailing path segments (src layouts and packages alike).
 */
function pythonImportsModule(
  source: string,
  sourcePath: string,
  targetPath: string,
): boolean {
  const target = path
    .normalize(targetPath)
    .replace(/\.pyi?$/i, "")
    .replace(/[\\/]__init__$/, "");
  // An empty dotted path names no file: the target never ends in a separator.
  const matchesDotted = (dotted: string) => {
    const tail = dotted.split(".").join(path.sep);
    return target === tail || target.endsWith(`${path.sep}${tail}`);
  };
  for (const match of source.matchAll(PYTHON_FROM_IMPORT)) {
    // Both groups always take part in a match, if only as "".
    const dots = match[1] as string;
    const module = match[2] as string;
    if (dots === "") {
      if (matchesDotted(module)) return true;
      continue;
    }
    let base = path.dirname(path.normalize(sourcePath));
    for (let level = 1; level < dots.length; level++) base = path.dirname(base);
    const resolved = path.join(base, ...module.split("."));
    if (resolved === target) return true;
  }
  for (const match of source.matchAll(PYTHON_IMPORT))
    for (const dotted of (match[1] as string).split(","))
      if (matchesDotted(dotted.trim())) return true;
  return false;
}

/** Strip `//` and block comments and trailing commas: tsconfig is JSONC. */
function parseJsonc(text: string): unknown {
  let out = "";
  let inString = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    const next = text[index + 1];
    if (inString) {
      if (char === "\\") {
        // An escape keeps the character it escapes, a quote included.
        out += text.slice(index, index + 2);
        index++;
        continue;
      }
      out += char;
      if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
      out += char;
    } else if (char === "/" && next === "/") {
      // Resume at the line break, which stays as whitespace.
      const end = text.indexOf("\n", index);
      index = end === -1 ? text.length : end - 1;
    } else if (char === "/") {
      // Outside a string, a slash that does not open a line comment opens a
      // block comment; resume after its close, or at the end.
      const end = text.indexOf("*/", index + 2);
      index = end === -1 ? text.length : end + 1;
    } else out += char;
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
}

/**
 * Map a workspace-relative path inside a TypeScript project's `outDir` to the
 * matching path under its `rootDir` (the tsconfig's directory when unset),
 * using the nearest tsconfig.json above the path. Null when no tsconfig
 * declares an `outDir` that contains it.
 */
export function compiledToSourcePath(
  workspaceRoot: string,
  relativePath: string,
): string | null {
  const absolute = path.resolve(workspaceRoot, relativePath);
  let dir = path.dirname(absolute);
  const root = path.resolve(workspaceRoot);
  for (;;) {
    const config = path.join(dir, "tsconfig.json");
    try {
      const options = Object(
        Object(parseJsonc(readFileSync(config, "utf8"))).compilerOptions,
      ) as Record<string, unknown>;
      const outDir = text(options.outDir);
      if (outDir !== "") {
        const out = path.resolve(dir, outDir);
        const rel = path.relative(out, absolute);
        if (rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel)) {
          // An unset rootDir resolves to the tsconfig's own directory.
          const rootDir = path.resolve(dir, text(options.rootDir));
          return path.relative(root, path.join(rootDir, rel));
        }
      }
    } catch {
      // A missing or unreadable tsconfig maps nothing.
    }
    if (dir === root || path.dirname(dir) === dir) return null;
    dir = path.dirname(dir);
  }
}

function stripExtension(file: string): string {
  return file.replace(/\.(?:d\.ts|[cm]?[jt]sx?)$/, "");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const DOMAIN_EVALUATOR = `${JS_TRACE_PRELUDE}
const [file, name, projected] = process.argv.slice(-3);
const { pathToFileURL } = await import("node:url");
if (typeof globalThis.Bun === "undefined") {
  const { register } = await import("node:module");
  register?.("data:text/javascript," + encodeURIComponent(${JSON.stringify(TS_RESOLVE_HOOKS)}));
}
// A dotted name reads a field of the export (POLICY.eventLimit).
const [head, ...fields] = name.split(".");
let value = (await import(pathToFileURL(file).href))[head];
for (const field of fields) value = value !== null && typeof value === "object" ? value[field] : undefined;
let items = null;
if (Array.isArray(value)) items = value;
else if (value instanceof Set) items = [...value];
else if (value instanceof Map) items = [...value.keys()];
else if (value !== null && typeof value === "object") items = Object.keys(value);
// A field projects a list of records onto one field of each (catalog names).
if (projected !== "" && items !== null)
  items = items.map((item) => (item !== null && typeof item === "object" ? item[projected] : undefined));
const primitive = (item) => ["string", "number", "boolean", "bigint"].includes(typeof item);
const unprojected = projected !== "" && items !== null && items.some((item) => item === undefined);
const scalar = typeof value === "number" || typeof value === "bigint" ? Number(value) : null;
const result = unprojected
  ? { error: \`a member of \${name} has no field \${projected}\` }
  : scalar !== null
  ? { scalar }
  : items === null
  ? { error: \`\${name} is not an array, set, map or object\` }
  : { count: items.length, members: items.every(primitive) ? items.map(String) : null };
console.log(JSON.stringify({ ...result, trace: __kibiTraceFinish() }));
`;

// A Python domain: a list, tuple, set, frozenset, dict or Enum class.
const PYTHON_DOMAIN_EVALUATOR = `${PYTHON_TRACE_PRELUDE}
import enum, importlib, json, os, sys
file, name, projected = sys.argv[-3], sys.argv[-2], sys.argv[-1]
# Import the module under its package name, from the directory above its
# topmost package, so absolute and relative imports inside it resolve.
directory, module_name = os.path.split(os.path.splitext(file)[0])
parts = [] if module_name == "__init__" else [module_name]
while os.path.exists(os.path.join(directory, "__init__.py")):
    directory, package = os.path.split(directory)
    parts.insert(0, package)
sys.path.insert(0, directory)
module = importlib.import_module(".".join(parts))
# A dotted name reads a field of the export (POLICY.event_limit).
head, *fields = name.split(".")
value = getattr(module, head, None)
for field in fields:
    value = value.get(field) if isinstance(value, dict) else getattr(value, field, None)
if isinstance(value, type) and issubclass(value, enum.Enum):
    items = [member.value for member in value]
elif isinstance(value, dict):
    items = list(value.keys())
elif isinstance(value, (list, tuple, set, frozenset)):
    items = list(value)
else:
    items = None
# A field projects a list of records onto one field of each (catalog names).
if projected and items is not None:
    items = [item.get(projected) if isinstance(item, dict) else getattr(item, projected, None) for item in items]
def primitive(item):
    return isinstance(item, (str, int, float, bool))
def text(item):
    if isinstance(item, bool):
        return "true" if item else "false"
    return str(item)
if projected and items is not None and any(item is None for item in items):
    result = {"error": f"a member of {name} has no field {projected}"}
elif isinstance(value, (int, float)) and not isinstance(value, bool):
    result = {"scalar": value}
elif items is None:
    result = {"error": f"{name} is not a list, tuple, set, dict or Enum"}
else:
    result = {"count": len(items), "members": [text(i) for i in items] if all(primitive(i) for i in items) else None}
print(json.dumps({**result, "trace": _kibi_trace_finish()}))
`;

/**
 * The domain as the code defines it: Kibi imports the domain_source file
 * itself and reads the named export's members, so a certificate cannot cover
 * a hand-listed subset. A TypeScript or JavaScript domain loads with bun when
 * it is on PATH, else with the workspace's tsx, else with node's type
 * stripping (which retries extensionless relative imports as TypeScript
 * files); a Python domain (`.py`) loads with the first interpreter
 * pythonDomainInterpreters finds.
 */
export function evaluateDomain(
  workspaceRoot: string,
  sourceFile: string,
  exportName: string,
  options: Readonly<{
    /** The TypeScript runners to try, in order (default all three). */
    runners?: readonly ("bun" | "tsx" | "node")[];
    /** Read this field of each member instead of the member itself. */
    field?: string;
    /** A Prolog predicate's argument that names each member. */
    arg?: number;
    /** Told what the read loaded, as observed while the code ran. */
    onTrace?: (trace: RawCodeTrace) => void;
  }> = {},
):
  | { ok: true; count: number; members: readonly string[] | null }
  | { ok: false; reason: string } {
  const evaluated = evaluateExport(workspaceRoot, sourceFile, exportName, "domain", options);
  if (!evaluated.ok) return evaluated;
  if (evaluated.scalar !== undefined)
    return {
      ok: false,
      reason: `${exportName} is a number, not a list, set, map or object`,
    };
  return { ok: true, count: evaluated.count, members: evaluated.members };
}

/**
 * The number a value_source export holds, read the same way as a domain. A
 * Prolog constant is a predicate with a single solution holding a number.
 */
export function evaluateScalar(
  workspaceRoot: string,
  sourceFile: string,
  exportName: string,
  options: Readonly<{ arg?: number }> = {},
): { ok: true; value: number } | { ok: false; reason: string } {
  const evaluated = evaluateExport(workspaceRoot, sourceFile, exportName, "scalar", options);
  if (!evaluated.ok) return evaluated;
  // A domain has no scalar, and undefined is not finite either.
  if (!Number.isFinite(evaluated.scalar))
    return { ok: false, reason: `${exportName} in ${sourceFile} is not a finite number` };
  return { ok: true, value: evaluated.scalar as number };
}

function evaluateExport(
  workspaceRoot: string,
  sourceFile: string,
  exportName: string,
  want: "domain" | "scalar",
  options: Readonly<{
    runners?: readonly ("bun" | "tsx" | "node")[];
    field?: string;
    arg?: number;
    onTrace?: (trace: RawCodeTrace) => void;
  }> = {},
):
  | {
      ok: true;
      count: number;
      members: readonly string[] | null;
      scalar?: number;
    }
  | { ok: false; reason: string } {
  const absolute = path.resolve(workspaceRoot, sourceFile);
  const language = codeLanguage(sourceFile);
  if (language === null)
    return {
      ok: false,
      reason: unsupportedLanguageReason("Kibi's domain loader", ["js", "python", "prolog"], [sourceFile]),
    };
  if (language === "prolog" && options.field !== undefined)
    return {
      ok: false,
      reason: `a SWI-Prolog predicate has arguments, not fields: name the argument of ${exportName} with arg instead of field`,
    };
  if (language !== "prolog" && options.arg !== undefined)
    return {
      ok: false,
      reason: `arg applies only to a SWI-Prolog predicate, not to ${CODE_LANGUAGE_NAMES[language]} in ${sourceFile}`,
    };
  // JSON leaves an unset arg out.
  const ref = { file: absolute, export: exportName, arg: options.arg };
  const run = runCodeEvaluator(
    workspaceRoot,
    sourceFile,
    { js: DOMAIN_EVALUATOR, python: PYTHON_DOMAIN_EVALUATOR, prolog: PROLOG_EVALUATOR },
    language === "prolog"
      ? [JSON.stringify({ mode: "export", want, ref })]
      : [absolute, exportName, options.field ?? ""],
    (parsed) => {
      const row = parsed as {
        error?: string;
        count?: number;
        members?: string[] | null;
        scalar?: number;
      };
      return (
        row.error !== undefined ||
        typeof row.scalar === "number" ||
        typeof row.count === "number"
      );
    },
    options,
  );
  if (!run.ok)
    return {
      ok: false,
      reason: `Kibi could not load ${exportName} from ${sourceFile}${run.failure ? `: ${run.failure}` : ""}${run.language === "python" ? " (a Python domain loads with KIBI_PYTHON, the active or project virtualenv (.venv or venv), then python3 on PATH)" : run.language === "prolog" ? " (a SWI-Prolog domain loads with KIBI_SWIPL, the bundled SWI-Prolog, then swipl on PATH)" : " (without bun or the workspace's tsx, node's type stripping loads the domain; a type imported without import type stops it)"}`,
    };
  const parsed = run.value as {
    error?: string;
    count?: number;
    members?: string[] | null;
    scalar?: number;
    trace?: unknown;
  };
  if (parsed.error !== undefined) return { ok: false, reason: parsed.error };
  const trace = readTrace(parsed.trace, run.language, workspaceRoot);
  if (trace !== undefined) options.onTrace?.(trace);
  if (typeof parsed.scalar === "number")
    return { ok: true, count: 0, members: null, scalar: parsed.scalar };
  return {
    ok: true,
    count: parsed.count as number,
    members: parsed.members ?? null,
  };
}

/**
 * Whether an exhaustive certificate covers the domain Kibi evaluated: the
 * same members when they are primitive values, else the same count.
 */
export function domainCoverageProblem(
  exportName: string,
  evaluated: Readonly<{ count: number; members: readonly string[] | null }>,
  certified: readonly string[],
): string | null {
  if (evaluated.members !== null) {
    const expected = new Set(evaluated.members);
    const covered = new Set(certified);
    const missing = [...expected].filter((member) => !covered.has(member));
    const extra = [...covered].filter((member) => !expected.has(member));
    if (missing.length === 0 && extra.length === 0) return null;
    return `the certificate does not cover ${exportName} as the code defines it (${[
      missing.length > 0 ? `missing ${missing.slice(0, 5).join(", ")}` : "",
      extra.length > 0 ? `not in the domain ${extra.slice(0, 5).join(", ")}` : "",
    ]
      .filter(Boolean)
      .join("; ")})`;
  }
  return certified.length === evaluated.count
    ? null
    : `the certificate covers ${certified.length} members but ${exportName} has ${evaluated.count}`;
}

type TypeScriptApi = typeof import("typescript");

/**
 * The TypeScript compiler API for a witness: the package nearest the witness
 * first, then the workspace root. TypeScript 7 ships without the JS compiler
 * API, so a 7.x install is skipped for an older one further up, and named in
 * the reason when none is left.
 */
function loadTypeScript(
  workspaceRoot: string,
  absoluteWitness: string,
): { ok: true; ts: TypeScriptApi } | { ok: false; reason: string } {
  const noApi: string[] = [];
  const bases = [
    path.join(path.dirname(absoluteWitness), "noop.js"),
    path.join(workspaceRoot, "package.json"),
  ];
  for (const base of bases) {
    let loaded: Partial<TypeScriptApi> | undefined;
    try {
      loaded = createRequire(base)("typescript") as Partial<TypeScriptApi>;
    } catch {
      continue;
    }
    if (typeof loaded.createProgram === "function")
      return { ok: true, ts: loaded as TypeScriptApi };
    noApi.push(String(loaded.version ?? "unknown"));
  }
  return {
    ok: false,
    reason:
      noApi.length > 0
        ? `the workspace's TypeScript ${noApi[0]} has no compiler API to compile the witness (TypeScript 7 ships without it); add typescript@6 as a dev dependency for typecheck proofs`
        : "Kibi could not load TypeScript from the workspace to compile the witness (install typescript)",
  };
}

/** Options that decide how the witness's imports resolve, from the nearest tsconfig. */
const RESOLUTION_OPTIONS = [
  "module",
  "moduleResolution",
  "baseUrl",
  "paths",
  "rootDirs",
  "customConditions",
  "resolvePackageJsonExports",
  "resolvePackageJsonImports",
  "allowImportingTsExtensions",
  "resolveJsonModule",
  "jsx",
  "jsxImportSource",
  "lib",
  "target",
  "esModuleInterop",
  "allowSyntheticDefaultImports",
  "verbatimModuleSyntax",
] as const;

/**
 * The nearest tsconfig's resolution options, and the declaration files it
 * includes: global typings such as a `reset.d.ts` that the project's types
 * rely on, which a witness importing those types needs too.
 */
function projectCompileSettings(
  ts: TypeScriptApi,
  workspaceRoot: string,
  absoluteWitness: string,
): {
  options: import("typescript").CompilerOptions;
  declarations: string[];
} {
  const none = { options: {}, declarations: [] };
  const configPath = ts.findConfigFile(
    path.dirname(absoluteWitness),
    ts.sys.fileExists,
    "tsconfig.json",
  );
  if (
    configPath === undefined ||
    path.relative(workspaceRoot, configPath).startsWith("..")
  )
    return none;
  const read = ts.readConfigFile(configPath, ts.sys.readFile);
  if (read.error !== undefined) return none;
  const parsed = ts.parseJsonConfigFileContent(
    read.config,
    ts.sys,
    path.dirname(configPath),
    undefined,
    configPath,
  );
  const options: Record<string, unknown> = {};
  for (const key of RESOLUTION_OPTIONS)
    if (parsed.options[key] !== undefined) options[key] = parsed.options[key];
  return {
    options: options as import("typescript").CompilerOptions,
    declarations: parsed.fileNames.filter((file) => file.endsWith(".d.ts")),
  };
}

/**
 * Whether a witness can stop compiling when a domain member goes unhandled:
 * it uses the never type (a switch ending in a never assignment) or a
 * satisfies expression (a map over the domain). Read from the syntax tree,
 * so the word never in a comment or a string does not count.
 */
function hasExhaustivenessCheck(
  ts: TypeScriptApi,
  witness: import("typescript").SourceFile,
): boolean {
  const visit = (node: import("typescript").Node): boolean =>
    node.kind === ts.SyntaxKind.NeverKeyword ||
    node.kind === ts.SyntaxKind.SatisfiesExpression ||
    (ts.forEachChild(node, (child) => (visit(child) ? true : undefined)) ??
      false);
  return visit(witness);
}

/**
 * Kibi compiles a typecheck witness itself, with the workspace's TypeScript.
 * Imports resolve the way the project's own tsconfig says (module,
 * moduleResolution, paths, ...) and its declaration files are in the
 * program, but the checking options stay fixed and
 * strict, so a lax project tsconfig cannot make the never check vacuous. It
 * accepts the witness only with no errors in it.
 */
export function compileWitness(
  workspaceRoot: string,
  witnessPath: string,
  options: Readonly<{ requireExhaustiveness?: boolean }> = {},
):
  | { ok: true; version: string }
  | { ok: false; reason: string; errorLines?: number[] } {
  const absolute = path.resolve(workspaceRoot, witnessPath);
  const loaded = loadTypeScript(workspaceRoot, absolute);
  if (!loaded.ok) return loaded;
  const { ts } = loaded;
  const { options: project, declarations } = projectCompileSettings(
    ts,
    workspaceRoot,
    absolute,
  );
  // module and moduleResolution must agree, so take both or neither.
  const moduleOptions =
    project.module !== undefined || project.moduleResolution !== undefined
      ? {}
      : {
          module: ts.ModuleKind.NodeNext,
          moduleResolution: ts.ModuleResolutionKind.NodeNext,
        };
  const program = ts.createProgram([absolute, ...declarations], {
    target: ts.ScriptTarget.ES2022,
    ...moduleOptions,
    ...project,
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    allowJs: true,
    checkJs: true,
    types: [],
  });
  const witness = program.getSourceFile(absolute);
  if (witness === undefined)
    return { ok: false, reason: `Kibi could not read the witness ${witnessPath}` };
  if (options.requireExhaustiveness === true && !hasExhaustivenessCheck(ts, witness))
    return {
      ok: false,
      reason: `the witness ${witnessPath} has no exhaustiveness check (a never type or a satisfies map), so a new domain member would still compile`,
    };
  const errors = [
    ...program.getSyntacticDiagnostics(witness),
    ...program.getSemanticDiagnostics(witness),
  ].filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error);
  if (errors.length > 0)
    return {
      ok: false,
      reason: `TypeScript ${ts.version} rejects the witness ${witnessPath}: ${ts.flattenDiagnosticMessageText((errors[0] as import("typescript").Diagnostic).messageText, " ")}`,
      // Zero-based witness lines with an error, so a generated witness can
      // say which of its checks failed.
      errorLines: [
        ...new Set(
          errors
            .filter((error) => error.file === witness && error.start !== undefined)
            .map(
              (error) =>
                witness.getLineAndCharacterOfPosition(error.start ?? 0).line,
            ),
        ),
      ],
    };
  return { ok: true, version: ts.version };
}

export type FactConstraint = Readonly<{ operator: string; value: number }>;

/**
 * The constraints the contract's constraint_source facts state on one
 * numeric property, or why they cannot ground a certificate.
 */
async function factConstraints(
  prolog: PrologPort,
  factIds: readonly string[],
): Promise<
  | {
      ok: true;
      property: string;
      valueType: "int" | "real";
      constraints: FactConstraint[];
    }
  | { ok: false; reason: string }
> {
  const constraints: FactConstraint[] = [];
  const subjects = new Set<string>();
  const valueTypes = new Set<string>();
  for (const id of factIds) {
    const [fact] = await loadEntities(prolog, { id, type: "fact" });
    if (!fact) return { ok: false, reason: `constraint_source fact ${id} does not exist` };
    if (text(fact.status) !== "active")
      return { ok: false, reason: `constraint_source fact ${id} is not active` };
    const polarity = text(fact.polarity);
    if (text(fact.fact_kind) !== "property_value" || (polarity !== "" && polarity !== "require"))
      return {
        ok: false,
        reason: `constraint_source fact ${id} is not a required property_value fact`,
      };
    const valueType = text(fact.value_type);
    const value =
      valueType === "int" ? fact.value_int : valueType === "number" ? fact.value_number : undefined;
    const operator = text(fact.operator);
    if (typeof value !== "number" || !["eq", "neq", "lt", "lte", "gt", "gte"].includes(operator))
      return {
        ok: false,
        reason: `constraint_source fact ${id} has no numeric operator and value`,
      };
    subjects.add(`${text(fact.subject_key)}\0${text(fact.property_key)}`);
    valueTypes.add(valueType);
    constraints.push({ operator, value });
  }
  if (subjects.size !== 1)
    return {
      ok: false,
      reason: "the constraint_source facts are about more than one subject and property",
    };
  const [subject] = subjects as Set<string>;
  return {
    ok: true,
    property: (subject as string).split("\0")[1] as string,
    valueType: valueTypes.has("number") ? "real" : "int",
    constraints,
  };
}

function constraintKey(row: Readonly<{ operator?: unknown; value?: unknown }>): string {
  return `${text(row.operator)}:${String(row.value)}`;
}

const SMT_OPERATORS: Readonly<Record<string, string>> = {
  eq: "=",
  lt: "<",
  lte: "<=",
  gt: ">",
  gte: ">=",
};

function smtNumber(value: number, valueType: "int" | "real"): string {
  const magnitude =
    valueType === "real" && Number.isInteger(value)
      ? `${Math.abs(value)}.0`
      : String(Math.abs(value));
  return value < 0 ? `(- ${magnitude})` : magnitude;
}

/** The SMT-LIB assertion a fact constraint must appear as in the query. */
export function smtAssertion(
  property: string,
  valueType: "int" | "real",
  row: FactConstraint,
): string {
  const value = smtNumber(row.value, valueType);
  return row.operator === "neq"
    ? `(assert (distinct ${property} ${value}))`
    : `(assert (${SMT_OPERATORS[row.operator]} ${property} ${value}))`;
}

/**
 * The values a contract's value_source exports hold, read from the code the
 * same way as a domain (a count measure is the collection's size), or why
 * one cannot be read.
 */
export async function valueSourceValues(
  context: OperationContext,
  contract: ProofContract,
): Promise<
  | { ok: true; values: { symbol_id: string; value: number }[] }
  | { ok: false; reason: string }
> {
  const values: { symbol_id: string; value: number }[] = [];
  for (const source of contract.value_source ?? []) {
    if ("source" in source) {
      // A source count reads the members Kibi reads from the project.
      const read = await readSource(context.workspaceRoot, source.source, evaluateSourceCode);
      if (!read.ok)
        return {
          ok: false,
          reason: `Kibi could not read the value_source ${describeSource(source.source)}: ${read.reason}`,
        };
      values.push({ symbol_id: describeSource(source.source), value: read.model.members.length });
      continue;
    }
    const symbol = await loadSymbol(context, source.symbol_id);
    if (!symbol || symbol.sourceFile === "")
      return {
        ok: false,
        reason: `the value_source symbol ${source.symbol_id} has no source file`,
      };
    const exportName = source.export ?? symbol.title;
    if (source.measure === "count") {
      // A count claim reads the collection itself, not a number kept
      // beside it for the proof.
      const domain = evaluateDomain(
        context.workspaceRoot,
        symbol.sourceFile,
        exportName,
        source.arg === undefined ? {} : { arg: source.arg },
      );
      if (!domain.ok) return domain;
      values.push({ symbol_id: source.symbol_id, value: domain.count });
      continue;
    }
    const evaluated = evaluateScalar(
      context.workspaceRoot,
      symbol.sourceFile,
      exportName,
      source.arg === undefined ? {} : { arg: source.arg },
    );
    if (!evaluated.ok) return evaluated;
    values.push({ symbol_id: source.symbol_id, value: evaluated.value });
  }
  return { ok: true, values };
}

/**
 * arithmetic and smt certificates must rest on the knowledge base and the
 * code: the arithmetic assumptions are exactly the constraint_source facts'
 * constraints plus one `eq` per value_source constant, on a variable named
 * after the fact property, and an smt query declares that constant and
 * asserts each of them.
 */
async function constraintSourceProblem(
  context: OperationContext,
  prolog: PrologPort,
  contract: ProofContract,
  certificate: Record<string, unknown>,
): Promise<string | null> {
  const factIds = contract.constraint_source?.fact_ids ?? [];
  if (factIds.length === 0 && (contract.value_source ?? []).length === 0)
    return `the contract names no constraint_source facts or value_source constants, so the ${contract.kind} certificate proves numbers the test chose`;
  const facts =
    factIds.length === 0
      ? null
      : await factConstraints(prolog, factIds);
  if (facts !== null && !facts.ok) return facts.reason;
  const sources = await valueSourceValues(context, contract);
  if (!sources.ok) return sources.reason;
  const property =
    facts !== null && facts.ok ? facts.property : text(certificate.variable);
  const valueType: "int" | "real" =
    facts !== null && facts.ok
      ? facts.valueType
      : text(certificate.value_type) === "real" ||
          sources.values.some((row) => !Number.isInteger(row.value))
        ? "real"
        : "int";
  const constraints: FactConstraint[] = [
    ...(facts !== null && facts.ok ? facts.constraints : []),
    ...sources.values.map((row) => ({ operator: "eq", value: row.value })),
  ];
  if (contract.kind === "arithmetic") {
    if (text(certificate.variable) !== property)
      return `the certificate's variable ${text(certificate.variable) || "(none)"} is not the facts' property ${property}`;
    if (text(certificate.value_type) !== valueType)
      return `the certificate's value_type ${text(certificate.value_type)} is not the facts' ${valueType}`;
    const assumptions = Array.isArray(certificate.assumptions)
      ? certificate.assumptions.map((row) => constraintKey(record(row) ?? {}))
      : // rationale: a placeholder row's key (":undefined") matches no constraint, so it is refused like none.
        // Stryker disable next-line ArrayDeclaration
        [];
    const expected = constraints.map(constraintKey);
    const same =
      assumptions.length === expected.length &&
      [...assumptions].sort().join("|") === [...expected].sort().join("|");
    if (!same)
      return `the certificate's assumptions are not exactly the constraint_source facts' constraints and value_source values (${expected.join(", ")})`;
    return null;
  }
  const query = text(certificate.query).replace(/\s+/g, " ");
  const sort = valueType === "int" ? "Int" : "Real";
  if (property === "")
    return "the smt contract names no constraint_source facts, so Kibi cannot tell which constant the query is about";
  if (!query.includes(`(declare-const ${property} ${sort})`))
    return `the query does not declare (declare-const ${property} ${sort}) for the facts' property`;
  for (const row of constraints) {
    const assertion = smtAssertion(property, valueType, row);
    if (!query.includes(assertion))
      return `the query does not assert the constraint_source or value_source constraint ${assertion}`;
  }
  return null;
}

/** The solver re-run behind an smt certificate; unsat is the only proof. */
export function rerunSmtQuery(
  solver: string,
  query: string,
): { ok: true } | { ok: false; reason: string } {
  const argv =
    solver === "z3"
      ? ["-smt2", "-in"]
      : solver === "cvc5"
        ? ["--lang", "smt2"]
        : null;
  if (argv === null)
    return { ok: false, reason: `solver ${solver} is not z3 or cvc5` };
  const run = spawnSyncThroughFiles(solver, argv, {
    input: query,
    timeout: 60_000,
  });
  if (run.error)
    return {
      ok: false,
      reason: `Kibi could not re-run ${solver} on the query: ${run.error.message}`,
    };
  const answer = run.stdout.trim().split(/\s/)[0] as string;
  return answer === "unsat"
    ? { ok: true }
    : {
        ok: false,
        reason: `re-running ${solver} on the query answered ${answer || "nothing"}, not unsat`,
      };
}

async function workspaceProblem(
  context: OperationContext,
  // checkCodeCertificate refuses a context without Prolog before this runs.
  prolog: PrologPort,
  contract: ProofContract,
  certificate: Record<string, unknown>,
): Promise<string | null> {
  const kind = contract.kind;
  if (kind === "exhaustive" || kind === "typecheck") {
    const domainId = contract.domain_source?.symbol_id ?? "";
    const named = text(record(certificate.domain)?.symbol_id);
    if (named !== domainId)
      return `the certificate's domain ${named || "(none)"} is not the contract's domain_source ${domainId}`;
    if (domainId === "") return "the contract names no domain_source symbol";
    // Past the check above the contract names a domain and the certificate
    // names the same one.
    const domainSource = contract.domain_source as NonNullable<ProofContract["domain_source"]>;
    const certificateDomain = record(certificate.domain) as Record<string, unknown>;
    const domain = await loadSymbol(context, domainId);
    if (!domain || domain.sourceFile === "")
      return `the domain_source symbol ${domainId} has no source file`;
    // A missing path reads as "undefined", a file no workspace has.
    const witnessPath = String(contract.witness?.path);
    const readers =
      kind === "typecheck"
        ? [witnessPath]
        : (
            await Promise.all(
              contract.required_proofs.map((proof) =>
                loadSymbol(context, proof.symbol_id),
              ),
            )
          ).map((symbol) => String(symbol?.sourceFile));
    // The export Kibi reads: domain_source.export, else the symbol's title.
    const exportName = domainSource.export ?? domain.title;
    const importing = readers.some((reader) => {
      // An empty path resolves to the workspace itself, which is not a file
      // readWorkspaceFile reads.
      const source = readWorkspaceFile(context.workspaceRoot, reader);
      return (
        source !== null &&
        importsDomain(
          source,
          reader,
          domain.sourceFile,
          exportName,
          context.workspaceRoot,
        )
      );
    });
    if (!importing)
      return `the proof does not import ${exportName || domainId} from ${domain.sourceFile}, so its domain may be hand-listed${domainSource.export === undefined ? ` (Kibi reads the export named by the symbol's title; set domain_source.export when the export has another name)` : ""}`;
    if (kind === "exhaustive") {
      const evaluated = evaluateDomain(
        context.workspaceRoot,
        domain.sourceFile,
        exportName,
        {
          ...(domainSource.field === undefined ? {} : { field: domainSource.field }),
          ...(domainSource.arg === undefined ? {} : { arg: domainSource.arg }),
        },
      );
      if (!evaluated.ok) return evaluated.reason;
      const members = certificateDomain.members;
      return domainCoverageProblem(
        exportName,
        evaluated,
        Array.isArray(members) ? members.map(String) : [],
      );
    }
    // Only a typecheck certificate is left here.
    {
      const witness = record(certificate.witness);
      if (text(witness?.path) !== witnessPath)
        return `the certificate's witness is not the contract's witness ${witnessPath}`;
      // The import check above read this same file, so it exists.
      const content = readWorkspaceFile(context.workspaceRoot, witnessPath) as string;
      const sha = createHash("sha256").update(content).digest("hex");
      if (text((witness as Record<string, unknown>).sha256) !== sha)
        return `the witness sha256 does not match ${witnessPath} in the workspace`;
      // With proves, Kibi decides each claim with its own witness (set
      // equality, required fields), so the author's witness only has to
      // compile. Without proves, the receipt's proved rests on this witness
      // alone, so it must be able to fail when a domain member goes unhandled.
      const compiled = compileWitness(context.workspaceRoot, witnessPath, {
        requireExhaustiveness: (contract.proves ?? []).length === 0,
      });
      if (!compiled.ok) return compiled.reason;
    }
  }
  if (kind === "arithmetic" || kind === "smt") {
    const problem = await constraintSourceProblem(
      context,
      prolog,
      contract,
      certificate,
    );
    if (problem !== null) return problem;
  }
  if (kind === "smt") {
    const solver = text(record(certificate.solver)?.name);
    const rerun = rerunSmtQuery(solver, text(certificate.query));
    if (!rerun.ok) return rerun.reason;
  }
  if (kind === "rule") return ruleCertificateProblem(context, contract, certificate);
  if (kind === "state_machine")
    return machineCertificateProblem(context, contract, certificate);
  if (kind === "regex") return patternCertificateProblem(context, contract, certificate);
  return null;
}

/**
 * The certificate of a source proof: the contract's source and what Kibi
 * reads from it. A certificate the run left must name the same source, and
 * a model it carries must be what Kibi reads; either way the stored model is
 * Kibi's own read, so the proof never rests on members the test listed.
 */
export async function completeSourceCertificate(
  context: OperationContext,
  testId: string,
  contract: ProofContract,
  left: unknown,
): Promise<
  { ok: true; certificate: Record<string, unknown> } | { ok: false; reason: string }
> {
  const spec = contract.source;
  if (spec === undefined)
    return { ok: false, reason: "the source contract names no source" };
  const row = record(left);
  if (left !== undefined && left !== null && row === null)
    return { ok: false, reason: "the run left a source certificate that is not a JSON object" };
  if (row !== null) {
    if (text(row.kind) !== "source")
      return { ok: false, reason: `the certificate kind ${text(row.kind) || "(none)"} is not the contract kind source` };
    if (text(row.test_id) !== testId)
      return { ok: false, reason: `the certificate is for ${text(row.test_id)}` };
    if (
      row.source !== undefined &&
      canonicalCertificateJson(normalizeSourceSpec(row.source) ?? row.source) !==
        canonicalCertificateJson(spec)
    )
      return { ok: false, reason: `the certificate reads ${JSON.stringify(row.source)}, not the contract's source` };
  }
  const read = await readSource(context.workspaceRoot, spec, evaluateSourceCode);
  if (!read.ok)
    return { ok: false, reason: `Kibi could not read ${describeSource(spec)}: ${read.reason}` };
  const model = read.model;
  if (row?.model !== undefined && canonicalCertificateJson(row.model) !== canonicalCertificateJson(model))
    return {
      ok: false,
      reason: `the certificate's model is not what Kibi reads from ${describeSource(spec)} (${model.members.slice(0, 8).join(", ") || "no members"})`,
    };
  return {
    ok: true,
    certificate: {
      version: CODE_CERTIFICATE_VERSION,
      kind: "source",
      test_id: testId,
      source: spec,
      model,
    },
  };
}

const WITNESS_NOT_ACCEPTED = "the type checker did not accept the witness";

/**
 * A typecheck certificate whose own outcome is failed says only that: add
 * what Kibi's compile of the same witness reports, so the author sees the
 * first error, or learns that the test compiled it differently.
 */
export function withWitnessDiagnosis(
  context: OperationContext,
  contract: ProofContract,
  reason: string,
): string {
  const witnessPath = contract.witness?.path ?? "";
  if (reason !== WITNESS_NOT_ACCEPTED || witnessPath === "") return reason;
  const compiled = compileWitness(context.workspaceRoot, witnessPath);
  return compiled.ok
    ? `${reason}, though Kibi's own compile of ${witnessPath} with TypeScript ${compiled.version} accepts it (the test compiled it with other settings)`
    : `${reason}: ${compiled.reason}`;
}

export {
  pythonDomainInterpreters,
  runCodeEvaluator,
  TS_RESOLVE_HOOKS,
} from "./code-runner.js";

/**
 * Re-check the certificate a certificate-kind run left for one test. A
 * runner kind (e2e, example, property) supports tested evidence and needs
 * no certificate; a certificate kind supports proved evidence only when the
 * certificate re-checks: its structure and arithmetic in code_certificates.pl,
 * and here that the proof read its domain from the code, that the witness is
 * the workspace file, that the solver still answers unsat, and that a rule
 * table, state machine or pattern is what Kibi itself reads from the code.
 */
export async function checkCodeCertificate(
  context: OperationContext,
  input: Readonly<{
    testId: string;
    contract: ProofContract;
    outcome: string;
    certificate: unknown;
  }>,
): Promise<CertificateVerdict> {
  const kind: ProofKind = input.contract.kind ?? "e2e";
  if (!isCertificateProofKind(kind))
    return { kind, evidence_level: "tested" };
  let left: unknown = input.certificate;
  if (kind === "source" && input.outcome === "passed") {
    // Kibi reads the source itself, so the certificate it stores is its own
    // read, whatever the run left (or nothing).
    const completed = await completeSourceCertificate(
      context,
      input.testId,
      input.contract,
      input.certificate,
    );
    if (!completed.ok) {
      const leftRecord = record(left);
      return {
        kind,
        evidence_level: "tested",
        ...(leftRecord
          ? { certificate: leftRecord, certificate_digest: certificateDigest(leftRecord) }
          : {}),
        certificate_rejection: completed.reason,
      };
    }
    left = completed.certificate;
  }
  const certificate = record(left);
  if (!certificate)
    return {
      kind,
      evidence_level: "tested",
      certificate_rejection: `the run left no ${CODE_CERTIFICATE_VERSION} for ${input.testId}`,
    };
  const digest = certificateDigest(certificate);
  const rejected = (reason: string): CertificateVerdict => ({
    kind,
    evidence_level: "tested",
    certificate,
    certificate_digest: digest,
    certificate_rejection: reason,
  });
  if (text(certificate.kind) !== kind)
    return rejected(
      `the certificate kind ${text(certificate.kind) || "(none)"} is not the contract kind ${kind}`,
    );
  if (text(certificate.test_id) !== input.testId)
    return rejected(`the certificate is for ${text(certificate.test_id)}`);
  if (input.outcome !== "passed")
    return rejected("the proof run did not pass");
  if (context.prolog === undefined)
    return rejected("no Prolog runtime is attached to re-check the certificate");
  const checked = await runOperationJsonQuery<{
    accepted?: boolean;
    digest?: string;
    reason?: string;
  }>(
    context.prolog,
    "code_certificates.pl",
    `code_certificates:code_certificate_check_json(${toPrologAtom(JSON.stringify(certificate))}, JsonString)`,
    "Code certificate check",
  );
  if (checked.accepted !== true)
    return rejected(
      withWitnessDiagnosis(
        context,
        input.contract,
        checked.reason ?? "the certificate did not re-check",
      ),
    );
  // Every later re-check hashes the stored certificate in Prolog, so a
  // certificate whose two canonical forms differ would silently lose proved.
  if (checked.digest !== digest)
    return rejected(
      "the certificate does not hash the same in the CLI and in code_certificates.pl (write non-integer numbers as strings)",
    );
  const problem = await workspaceProblem(
    context,
    context.prolog,
    input.contract,
    certificate,
  );
  if (problem !== null) return rejected(problem);
  return {
    kind,
    evidence_level: "proved",
    certificate,
    certificate_digest: digest,
  };
}
