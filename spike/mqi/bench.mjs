// packages/cli/src/prolog.ts
import { spawn } from "node:child_process";
import { existsSync as existsSync4 } from "node:fs";
import { createRequire as createRequire3 } from "node:module";
import path6 from "node:path";
import { performance as performance2 } from "node:perf_hooks";
import { fileURLToPath as fileURLToPath2 } from "node:url";

// packages/cli/src/env.ts
function getEnvValue(key) {
  return process.env[key];
}
function getKbPlPathOverride() {
  return getEnvValue("KIBI_KB_PL_PATH");
}
function isPrologDebugEnabled() {
  return Boolean(getEnvValue("KIBI_PROLOG_DEBUG"));
}

// packages/cli/src/package-versions.ts
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
var require2 = createRequire(import.meta.url);
var moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
function manifestVersion(manifestPath, expectedName) {
  try {
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    return manifest.name === expectedName && typeof manifest.version === "string" ? manifest.version : undefined;
  } catch {}
  return;
}
function cliVersion(directory = moduleDirectory) {
  if (typeof __KIBI_CLI_VERSION__ === "string")
    return __KIBI_CLI_VERSION__;
  return manifestVersion(path.join(directory, "..", "package.json"), "@getkibi/cli") ?? "unknown";
}
function coreVersion(resolveManifest = require2.resolve, directory = moduleDirectory) {
  try {
    const resolved = manifestVersion(resolveManifest("@getkibi/core/package.json"), "@getkibi/core");
    if (resolved)
      return resolved;
  } catch {}
  return manifestVersion(path.join(directory, "..", "..", "core", "package.json"), "@getkibi/core") ?? "unknown";
}
function prologSourcesDigest(directory, list = readdirSync) {
  let files;
  try {
    files = list(directory).filter((file) => file.endsWith(".pl")).sort();
  } catch {
    return;
  }
  if (files.length === 0)
    return;
  const hash = createHash("sha256");
  for (const file of files) {
    let content;
    try {
      content = readFileSync(path.join(directory, file));
    } catch {
      return;
    }
    hash.update(`${file}\x00${content.byteLength}\x00`).update(content);
  }
  return hash.digest("hex").slice(0, 12);
}
function coreSourcesDirectory(resolveManifest = require2.resolve, directory = moduleDirectory, override = process.env.KIBI_KB_PL_PATH) {
  if (override)
    return path.dirname(override);
  try {
    return path.join(path.dirname(resolveManifest("@getkibi/core/package.json")), "src");
  } catch {
    return path.join(directory, "..", "..", "core", "src");
  }
}
function builtPackageVersions(cli = cliVersion(), core = coreVersion(), sourcesDigest = prologSourcesDigest(coreSourcesDirectory()) ?? null) {
  const versions = `@getkibi/cli@${cli},@getkibi/core@${core}`;
  return sourcesDigest === null ? versions : `${versions},core-sources@${sourcesDigest}`;
}
var KIBI_BUILT_PACKAGE_VERSIONS = builtPackageVersions();
function kibiPackageVersions() {
  return process.env.KIBI_PACKAGE_VERSIONS || KIBI_BUILT_PACKAGE_VERSIONS;
}

// packages/cli/src/performance-trace.ts
import { constants } from "node:fs";
import {
  closeSync,
  lstatSync,
  openSync,
  realpathSync,
  statSync,
  writeSync
} from "node:fs";
import path2 from "node:path";
var KIBI_PERF_TRACE_DIR_ENV = "KIBI_PERF_TRACE_DIR";
var KIBI_PERF_TIMINGS_ENV = "KIBI_PERF_TIMINGS";
var KIBI_PERF_TRACE_MAX_EVENTS = 5000;
var KIBI_PERF_TRACE_MAX_BYTES = 512 * 1024;
var states = new Map;

class TraceFileChanged extends Error {
}
var MAX_DURATION_MS = 60000;
var TRACE_LIMIT_RESERVE_BYTES = 96;
function isWithin(parent, candidate) {
  const relative = path2.relative(parent, candidate);
  return relative !== ".." && !relative.startsWith(`..${path2.sep}`) && !path2.isAbsolute(relative);
}
function privateTraceFile() {
  if (process.env[KIBI_PERF_TIMINGS_ENV] !== "1")
    return null;
  const configuredDirectory = process.env[KIBI_PERF_TRACE_DIR_ENV];
  try {
    if (!path2.isAbsolute(configuredDirectory))
      return null;
    const directory = realpathSync(configuredDirectory);
    if (path2.resolve(configuredDirectory) !== directory)
      return null;
    const directoryStats = statSync(directory);
    if (directoryStats.uid !== process.getuid())
      return null;
    if ((directoryStats.mode & 63) !== 0) {
      return null;
    }
    const currentDirectory = realpathSync(process.cwd());
    if (isWithin(currentDirectory, directory))
      return null;
    const file = path2.join(directory, `kibi-performance-${process.pid}.jsonl`);
    let state = states.get(file);
    if (!state) {
      state = { bytes: 0, events: 0, disabled: false };
      states.set(file, state);
    }
    if (state.disabled)
      return null;
    return { file, state };
  } catch {}
  return null;
}
function writeAllBytes(fd, bytes, write = writeSync) {
  let offset = 0;
  while (offset < bytes.length) {
    const written = write(fd, bytes, offset, bytes.length - offset);
    if (written <= 0)
      throw new Error("Performance trace write made no progress");
    offset += written;
  }
}
function appendLine(file, state, line, exclusive) {
  if (!exclusive) {
    const fileInfo = lstatSync(file);
    if (!fileInfo.isFile() || fileInfo.size !== state.bytes)
      throw new TraceFileChanged;
  }
  const flags = constants.O_WRONLY | constants.O_CREAT | constants.O_APPEND | constants.O_NOFOLLOW | (exclusive ? constants.O_EXCL : 0);
  const fd = openSync(file, flags, 384);
  try {
    const bytes = Buffer.from(line, "utf8");
    writeAllBytes(fd, bytes);
    state.bytes += bytes.length;
  } finally {
    closeSync(fd);
  }
}
function appendLimitMarker(file, state, limit) {
  state.disabled = true;
  const marker = `${JSON.stringify({ kind: "trace-limit", pid: process.pid, limit })}
`;
  appendLine(file, state, marker, state.events === 0);
}
function writePerformanceTraceEvent(event) {
  if (!Number.isFinite(event.durationMs) || event.durationMs < 0 || event.durationMs > MAX_DURATION_MS) {
    return;
  }
  const trace = privateTraceFile();
  if (!trace)
    return;
  const durationMs = Math.round(event.durationMs * 1000) / 1000;
  const line = `${JSON.stringify({
    kind: event.kind,
    durationMs,
    pid: process.pid
  })}
`;
  const byteLength = Buffer.byteLength(line);
  try {
    if (trace.state.events >= KIBI_PERF_TRACE_MAX_EVENTS || trace.state.bytes + byteLength > KIBI_PERF_TRACE_MAX_BYTES - TRACE_LIMIT_RESERVE_BYTES) {
      appendLimitMarker(trace.file, trace.state, trace.state.events >= KIBI_PERF_TRACE_MAX_EVENTS ? "events" : "bytes");
      return;
    }
    appendLine(trace.file, trace.state, line, trace.state.events === 0);
    trace.state.events += 1;
  } catch {
    trace.state.disabled = true;
  }
}

// packages/cli/src/prolog/codec.ts
function escapeAtom(value) {
  return value.replaceAll("\\", "\\\\").replaceAll("\x07", "\\a").replaceAll("\b", "\\b").replaceAll("\f", "\\f").replaceAll(`
`, "\\n").replaceAll("\r", "\\r").replaceAll("\t", "\\t").replaceAll("\v", "\\v").replaceAll("'", "''");
}
var BOOLEAN_PROPERTY_KEYS = new Set([
  "proof_exempt",
  "value_bool",
  "closed_world"
]);
function splitTopLevelGeneral(str, delimiter) {
  return scanTopLevelGeneral(str, delimiter).parts;
}
function scanTopLevelGeneral(str, delimiter) {
  const results = [];
  let partStart = 0;
  let quote = null;
  const delimiters = [];
  let balanced = true;
  for (let i = 0;; i++) {
    const char = str[i];
    if (char === undefined)
      break;
    if (quote !== null) {
      if (char === "\\")
        i++;
      else if (char === quote)
        quote = null;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      continue;
    }
    if (char === "[" || char === "(" || char === "{") {
      delimiters.push(char);
      continue;
    }
    if (char === "]" || char === ")" || char === "}") {
      const expectedOpening = char === "]" ? "[" : char === ")" ? "(" : "{";
      if (delimiters.at(-1) !== expectedOpening) {
        balanced = false;
      } else {
        delimiters.pop();
      }
      continue;
    }
    if (delimiters.length === 0 && delimiter.length > 0 && str.startsWith(delimiter, i)) {
      if (i > partStart)
        results.push(str.slice(partStart, i));
      i += delimiter.length - 1;
      partStart = i + 1;
    }
  }
  if (str.length > partStart)
    results.push(str.slice(partStart));
  return {
    parts: results,
    balanced: balanced && quote === null && delimiters.length === 0
  };
}

// packages/cli/src/prolog/store-lock.ts
import { execFileSync } from "node:child_process";
import {
  existsSync,
  readFileSync as readFileSync2,
  realpathSync as realpathSync2,
  rmSync,
  statSync as statSync2,
  writeFileSync
} from "node:fs";
import { basename, dirname, join } from "node:path";
function processInfo(pid, platform = process.platform, run = execFileSync) {
  try {
    if (platform === "linux") {
      const stat = String(readFileSync2(`/proc/${pid}/stat`));
      const open = stat.indexOf("(");
      const close = stat.lastIndexOf(")");
      return {
        command: stat.slice(open + 1, close),
        parent: Number(stat.slice(close + 2).split(" ")[1])
      };
    }
    if (platform === "win32")
      return null;
    const [parent, ...command] = String(run("ps", ["-o", "ppid=,comm=", "-p", String(pid)], {
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 2000
    })).trim().split(/\s+/);
    return { parent: Number(parent), command: basename(command.join(" ")) };
  } catch {
    return null;
  }
}
function lockHolderProcess(pid, info = processInfo(pid)) {
  if (info === null || !/^swipl/.test(info.command) || !Number.isInteger(info.parent) || info.parent <= 1)
    return { pid };
  return { pid: info.parent, prologPid: pid };
}
function describeLockHolderPid(pid) {
  const holder = lockHolderProcess(pid);
  return holder.prologPid === undefined ? `pid ${holder.pid}` : `pid ${holder.pid} (through its SWI-Prolog process, pid ${holder.prologPid})`;
}
var STORE_LOCK_TAKEOVER_VISIBLE_MS = 24 * 60 * 60 * 1000;

// packages/cli/src/prolog/error-terms.ts
var PROLOG_ERROR_TERM_PREFIX = "__KIBI_ERROR__:";
var ERROR_TERM_LINE = new RegExp(`^${PROLOG_ERROR_TERM_PREFIX}(.+)`, "m");
function extractPrologErrorRecord(text) {
  const term = ERROR_TERM_LINE.exec(text)?.[1];
  if (term === undefined)
    return null;
  return parsePrologErrorTerm(term);
}
function parsePrologErrorTerm(termText) {
  const trimmed = termText.trim();
  const formalMatch = trimmed.match(/^error\((.*)\)$/s);
  const formalAndContext = formalMatch?.[1];
  if (formalAndContext === undefined)
    return null;
  const [formalRaw, contextRaw] = splitTopLevelGeneral(formalAndContext, ",");
  if (!formalRaw)
    return null;
  const contextMessage = contextRaw ? parseContextMessage(contextRaw) : undefined;
  const parsed = parseFormalTerm(formalRaw);
  if (!parsed)
    return null;
  switch (parsed.kind) {
    case "invalid_relationship": {
      const formatted = contextRaw ? parseInvalidRelationshipContext(contextRaw) : null;
      const relationship = formatted !== null ? substituteRelationshipArgs(formatted.formatTemplate, formatted.formatArgs) : null;
      if (relationship === null) {
        return {
          code: "invalid_relationship",
          message: "Invalid relationship type or direction"
        };
      }
      return {
        code: "invalid_relationship",
        relationship,
        message: `Invalid relationship: ${relationship.relType} from ${relationship.fromType} to ${relationship.toType}`
      };
    }
    case "stale_snapshot":
      return {
        code: "stale_snapshot",
        message: "KB snapshot is stale; reattach or refresh the runtime before retrying (stale_snapshot)"
      };
    case "audit_locked":
      return {
        code: "audit_locked",
        message: "Audit journal is locked by another Kibi runtime; restart the stale MCP/CLI session before retrying"
      };
    case "store_locked": {
      const detail = parseStoreLockedContext(contextRaw);
      const holder = detail.owner;
      const holderSummary = holder === null ? "an unidentified holder" : `${holder.pid === undefined ? "pid ?" : describeLockHolderPid(holder.pid)}${holder.workspaceRoot !== undefined ? ` for ${holder.workspaceRoot}` : ""}${holder.startedAt !== undefined ? ` since ${holder.startedAt}` : ""}`;
      return {
        code: "permission_denied",
        storeLocked: detail,
        message: `Branch store is locked by ${holderSummary}; close that session or, if it is dead, retry so Kibi can break the stale lock (store_locked)`
      };
    }
    case "permission_denied": {
      if (parsed.action === undefined) {
        return {
          code: "permission_denied",
          message: "Access denied or KB locked"
        };
      }
      const detail = permissionContext(contextRaw);
      return {
        code: "permission_denied",
        message: `Prolog refused to ${parsed.action}${detail === undefined ? "" : ` (${detail})`}; this is a permission_error, not a branch-store lock`
      };
    }
    case "entity_not_found": {
      const entityId = unquoteAtom(parsed.entityId);
      const role = parseEntityRole(contextMessage);
      const verb = role === "source" ? "Source entity" : role === "target" ? "Target entity" : "Entity";
      const record = {
        code: "entity_not_found",
        entityId,
        message: `${verb} does not exist: ${entityId}`
      };
      return role === undefined ? record : { ...record, role };
    }
    case "contradiction": {
      const conflicts = parsed.pairs.map((pair) => ({
        reason: pair[0],
        otherId: pair[1]
      }));
      return {
        code: "contradiction",
        conflicts,
        message: contextMessage ?? "Contradiction detected: conflicting requirements without a supersedes relationship"
      };
    }
    case "fact_contradiction":
      return {
        code: "contradiction",
        entityId: parsed.factId,
        conflicts: parsed.conflicts.map(([requirementId, otherId, reason]) => ({
          reason,
          otherId,
          requirementId
        })),
        message: contextMessage ?? `Contradiction detected for fact ${parsed.factId}: the write makes current requirements conflict`
      };
    case "validation_error":
      return {
        code: "validation_error",
        message: parsed.message
      };
  }
}
function parseContextMessage(contextRaw) {
  const inner = contextRaw.trim().match(/^context\((.*)\)$/s)?.[1];
  const message = unquoteAtom(inner === undefined ? contextRaw : splitTopLevelGeneral(inner, ",")[1] ?? "");
  return message === "" ? undefined : message;
}
function parseLockOwner(ownerRaw) {
  try {
    const parsed = JSON.parse(unquoteAtom(ownerRaw));
    if (typeof parsed !== "object")
      return null;
    return {
      ...typeof parsed.pid === "number" ? { pid: parsed.pid } : {},
      ...typeof parsed.workspaceRoot === "string" ? { workspaceRoot: parsed.workspaceRoot } : {},
      ...typeof parsed.bootId === "string" ? { bootId: parsed.bootId } : {},
      ...typeof parsed.startedAt === "string" ? { startedAt: parsed.startedAt } : {}
    };
  } catch {
    return null;
  }
}
function parseStoreLockedContext(contextRaw) {
  const empty = {
    owner: null,
    lockDirectory: ""
  };
  if (!contextRaw)
    return empty;
  const inner = contextRaw.trim().match(/^kb_store_locked\((.*)\)$/s)?.[1];
  if (inner === undefined)
    return empty;
  const [ownerRaw, lockRaw, originalRaw] = splitTopLevelGeneral(inner, ",");
  const originalError = originalRaw ? unquoteAtom(originalRaw) : "";
  return {
    owner: parseLockOwner(ownerRaw),
    lockDirectory: lockRaw ? unquoteAtom(lockRaw) : "",
    ...originalError !== "" ? { originalError } : {}
  };
}
var PERMISSION_IDENTIFIER = /^[a-z][A-Za-z0-9_]{0,63}$/;
function permissionAction(operation, resource, culprit) {
  if (operation === undefined || resource === undefined || !PERMISSION_IDENTIFIER.test(operation) || !PERMISSION_IDENTIFIER.test(resource)) {
    return;
  }
  const shown = culprit?.trim();
  return shown !== undefined && PERMISSION_IDENTIFIER.test(shown) ? `${operation} ${resource} ${shown}` : `${operation} ${resource}`;
}
var PERMISSION_CONTEXT_MAX = 240;
function permissionContext(contextRaw) {
  const inner = contextRaw?.trim().match(/^context\((.*)\)$/s)?.[1];
  const quoted = inner === undefined ? undefined : splitTopLevelGeneral(inner, ",")[1]?.trim();
  if (quoted === undefined || !quoted.startsWith("'"))
    return;
  const message = unquoteAtom(quoted).replace(/\s+/g, " ").trim();
  if (message === "")
    return;
  return message.length > PERMISSION_CONTEXT_MAX ? `${message.slice(0, PERMISSION_CONTEXT_MAX - 1)}…` : message;
}
function parseFormalTerm(formalRaw) {
  const formal = formalRaw.trim();
  const functorMatch = formal.match(/^([a-z][A-Za-z0-9_]*)\((.*)\)$/s);
  if (functorMatch === null)
    return null;
  const [, functor, argsText] = functorMatch;
  const args = argsText.trim() ? splitTopLevelGeneral(argsText, ",") : [];
  if (functor === "permission_error") {
    const operation = args[0]?.trim();
    const resource = args[1]?.trim();
    const detail = args[2]?.trim();
    if (detail === "stale_snapshot")
      return { kind: "stale_snapshot" };
    if (operation === "lock" && resource === "audit_log") {
      return { kind: "audit_locked" };
    }
    if (operation === "attach" && resource === "kb_store") {
      return { kind: "store_locked" };
    }
    const action = permissionAction(operation, resource, args[2]);
    return {
      kind: "permission_denied",
      ...action !== undefined ? { action } : {}
    };
  }
  if (functor === "existence_error" && args[0]?.trim() === "entity") {
    const entityId = args[1];
    if (entityId === undefined)
      return null;
    return { kind: "entity_not_found", entityId: unquoteAtom(entityId) };
  }
  if (functor === "type_error" && args[0]?.trim() === "relationship") {
    return { kind: "invalid_relationship" };
  }
  if (functor === "kb_contradiction") {
    return { kind: "contradiction", pairs: parseContradictionPairs(args[0]) };
  }
  if (functor === "kb_fact_contradiction") {
    return {
      kind: "fact_contradiction",
      factId: unquoteAtom(args[0] ?? ""),
      conflicts: parseFactConflicts(args[1])
    };
  }
  if (functor === "validation_error") {
    const message = args[0];
    if (message === undefined)
      return null;
    return { kind: "validation_error", message: unquoteAtom(message) };
  }
  return null;
}
function parseInvalidRelationshipContext(contextRaw) {
  const contextMatch = contextRaw.trim().match(/^context\((.*)\)$/s);
  const inner = contextMatch?.[1];
  if (inner === undefined)
    return null;
  const parts = splitTopLevelGeneral(inner, ",");
  const formatted = parts[1]?.trim();
  if (formatted === undefined)
    return null;
  const formatMatch = formatted.match(/(.*)-\[(.*)\]$/s);
  if (formatMatch === null)
    return null;
  const [, template, argsText] = formatMatch;
  return {
    formatTemplate: unquoteAtom(template),
    formatArgs: splitTopLevelGeneral(argsText, ",").map(unquoteAtom)
  };
}
function substituteRelationshipArgs(template, args) {
  if (args.length < 3)
    return null;
  const substituted = template.split("~w").map((chunk, index) => `${args[index - 1] ?? ""}${chunk}`).join("");
  const match = substituted.match(/^Invalid relationship:\s*(\S+)\s+from\s+(\S+)\s+to\s+(\S+)\s*$/);
  if (match === null)
    return null;
  const [, relType, fromType, toType] = match;
  return { relType, fromType, toType };
}
function parseFactConflicts(listText) {
  const trimmed = listText?.trim() ?? "";
  if (!trimmed.startsWith("[") || !trimmed.endsWith("]"))
    return [];
  const conflicts = [];
  for (const item of splitTopLevelGeneral(trimmed.slice(1, -1), ",")) {
    const inner = item.trim().match(/^conflict\((.*)\)$/s)?.[1];
    if (inner === undefined)
      continue;
    const [first, second, reason] = splitTopLevelGeneral(inner, ",").map(unquoteAtom);
    if (first && second && reason)
      conflicts.push([first, second, reason]);
  }
  return conflicts;
}
function parseContradictionPairs(listText) {
  if (listText === undefined)
    return [];
  const trimmed = listText.trim();
  if (!trimmed.startsWith("[") || !trimmed.endsWith("]"))
    return [];
  const pairs = [];
  for (const item of splitTopLevelGeneral(trimmed.slice(1, -1), ",")) {
    const [reason, otherId] = splitTopLevelGeneral(item, "-").map(unquoteAtom);
    if (reason && otherId)
      pairs.push([reason, otherId]);
  }
  return pairs;
}
function parseEntityRole(message) {
  if (message?.includes("Source entity does not exist"))
    return "source";
  if (message?.includes("Target entity does not exist"))
    return "target";
  return;
}
var PROLOG_ESCAPES = { n: `
`, t: "\t" };
function unquoteAtom(value) {
  const trimmed = value.trim();
  const quote = trimmed[0];
  if (trimmed.length >= 2 && (quote === "'" || quote === '"') && trimmed.endsWith(quote)) {
    return trimmed.slice(1, -1).replace(/\\(.)/gs, (_, char) => PROLOG_ESCAPES[char] ?? char);
  }
  return trimmed;
}

// packages/cli/src/prolog/swipl-resolver.ts
import { execFileSync as execFileSync2, spawnSync } from "node:child_process";
import {
  constants as constants2,
  accessSync,
  existsSync as existsSync3,
  readFileSync as readFileSync5,
  statSync as statSync3
} from "node:fs";
import path5 from "node:path";

// packages/swipl/index.js
import { createHash as createHash2 } from "node:crypto";
import { readFileSync as readFileSync3 } from "node:fs";
import { createRequire as createRequire2 } from "node:module";
import path3 from "node:path";
var MANIFEST_FILE = "build-manifest.json";
var MANIFEST_SCHEMA = "kibi.swipl-build.v1";
var BUNDLED_BINARY_PATH = "bin/swipl";
var PLATFORM_PACKAGES = Object.freeze({
  "linux-x64-gnu": Object.freeze({
    package: "@getkibi/swipl-linux-x64-gnu",
    os: "linux",
    cpu: "x64",
    libc: "glibc",
    binary: BUNDLED_BINARY_PATH
  }),
  "linux-arm64-gnu": Object.freeze({
    package: "@getkibi/swipl-linux-arm64-gnu",
    os: "linux",
    cpu: "arm64",
    libc: "glibc",
    binary: BUNDLED_BINARY_PATH
  }),
  "darwin-arm64": Object.freeze({
    package: "@getkibi/swipl-darwin-arm64",
    os: "darwin",
    cpu: "arm64",
    binary: BUNDLED_BINARY_PATH
  }),
  "darwin-x64": Object.freeze({
    package: "@getkibi/swipl-darwin-x64",
    os: "darwin",
    cpu: "x64",
    binary: BUNDLED_BINARY_PATH
  }),
  "win32-x64": Object.freeze({
    package: "@getkibi/swipl-win32-x64",
    os: "win32",
    cpu: "x64",
    binary: "lib/swipl/bin/swipl.exe"
  })
});
function bundledBinaryPath(key) {
  return PLATFORM_PACKAGES[key]?.binary;
}
function platformKey({ platform, arch, glibc }) {
  if (platform === "linux") {
    if (glibc !== true)
      return;
    return arch === "x64" || arch === "arm64" ? `linux-${arch}-gnu` : undefined;
  }
  if (platform === "darwin") {
    return arch === "x64" || arch === "arm64" ? `darwin-${arch}` : undefined;
  }
  if (platform === "win32") {
    return arch === "x64" ? "win32-x64" : undefined;
  }
  return;
}
function locatePlatformPackage(packageName, requireFrom = createRequire2(import.meta.url)) {
  try {
    return path3.dirname(requireFrom.resolve(`${packageName}/package.json`));
  } catch (error) {
    const code = error && typeof error === "object" ? error.code : undefined;
    if (code === "MODULE_NOT_FOUND" || code === "ERR_PACKAGE_PATH_NOT_EXPORTED")
      return;
    throw error;
  }
}
function safeRelativePath(value) {
  if (typeof value !== "string")
    return false;
  if (value.includes("\\") || value.includes("\x00"))
    return false;
  if (path3.posix.isAbsolute(value))
    return false;
  const normalized = path3.posix.normalize(value);
  return normalized === value && normalized !== "." && !normalized.split("/").includes("..");
}
function validateBuildManifest(manifest, expected) {
  if (manifest === null || typeof manifest !== "object" || Array.isArray(manifest))
    return { ok: false, reason: "manifest is not a JSON object" };
  if (manifest.schema !== MANIFEST_SCHEMA)
    return {
      ok: false,
      reason: `manifest schema must be ${MANIFEST_SCHEMA}`
    };
  if (manifest.target !== expected.target)
    return {
      ok: false,
      reason: `manifest target ${JSON.stringify(manifest.target)} does not match ${expected.target}`
    };
  if (typeof manifest.swiplVersion !== "string" || !/^\d+\.\d+\.\d+$/.test(manifest.swiplVersion))
    return { ok: false, reason: "manifest swiplVersion is missing or invalid" };
  if (expected.swiplVersion !== undefined && manifest.swiplVersion !== expected.swiplVersion)
    return {
      ok: false,
      reason: `manifest swiplVersion ${manifest.swiplVersion} does not match package kibi.swiplVersion ${expected.swiplVersion}`
    };
  const binary = manifest.binary;
  if (binary === null || typeof binary !== "object")
    return { ok: false, reason: "manifest binary entry is missing" };
  const expectedBinaryPath = bundledBinaryPath(expected.target);
  if (expectedBinaryPath === undefined)
    return {
      ok: false,
      reason: `unknown target ${JSON.stringify(expected.target)}`
    };
  if (binary.path !== expectedBinaryPath)
    return {
      ok: false,
      reason: `manifest binary.path must be ${expectedBinaryPath}`
    };
  if (typeof binary.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(binary.sha256))
    return {
      ok: false,
      reason: "manifest binary.sha256 must be 64 lowercase hex digits"
    };
  if (!safeRelativePath(manifest.home))
    return {
      ok: false,
      reason: "manifest home must be a normalized relative path"
    };
  return {
    ok: true,
    swiplVersion: manifest.swiplVersion,
    binaryPath: binary.path,
    binarySha256: binary.sha256,
    home: manifest.home
  };
}
function sha256File(filePath) {
  return createHash2("sha256").update(readFileSync3(filePath)).digest("hex");
}

// packages/cli/src/utils/package-manager.ts
import { existsSync as existsSync2, readFileSync as readFileSync4 } from "node:fs";
import path4 from "node:path";
var LOCKFILES = [
  ["pnpm-lock.yaml", "pnpm"],
  ["yarn.lock", "yarn"],
  ["bun.lock", "bun"],
  ["bun.lockb", "bun"],
  ["package-lock.json", "npm"],
  ["npm-shrinkwrap.json", "npm"]
];
function declaredManager(dir) {
  try {
    const manifest = JSON.parse(readFileSync4(path4.join(dir, "package.json"), "utf8"));
    const name = typeof manifest.packageManager === "string" ? manifest.packageManager.split("@")[0] : undefined;
    return name === "pnpm" || name === "yarn" || name === "bun" || name === "npm" ? name : undefined;
  } catch {
    return;
  }
}
function projectPackageManager(root) {
  let dir = path4.resolve(root);
  for (;; ) {
    for (const [lockfile, manager] of LOCKFILES)
      if (existsSync2(path4.join(dir, lockfile)))
        return manager;
    const declared = declaredManager(dir);
    if (declared !== undefined)
      return declared;
    const parent = path4.dirname(dir);
    if (parent === dir)
      return "npm";
    dir = parent;
  }
}
var DEV_INSTALL = {
  npm: "npm install --save-dev",
  pnpm: "pnpm add -D",
  yarn: "yarn add -D",
  bun: "bun add -d"
};
function devInstallCommand(root, packages) {
  return `${DEV_INSTALL[projectPackageManager(root)]} ${packages.join(" ")}`;
}

// packages/cli/src/prolog/swipl-resolver.ts
var MINIMUM_SWIPL_MAJOR = 9;

class SwiplResolutionError extends Error {
  code;
  platform;
  packageName;
  constructor(code, message, platform, packageName) {
    super(message);
    this.name = "SwiplResolutionError";
    this.code = code;
    this.platform = platform;
    this.packageName = packageName;
  }
}
function bundleInstallCommand(deps, packageName) {
  return deps.projectRoot === undefined ? `npm install --save-dev ${packageName}` : devInstallCommand(deps.projectRoot, [packageName]);
}
function detectGlibc(platform = process.platform, report = process.report, exists = existsSync3) {
  if (platform !== "linux")
    return;
  try {
    const { header } = report.getReport();
    const runtime = header.glibcVersionRuntime;
    return typeof runtime === "string";
  } catch {}
  return !["/lib/ld-musl-x86_64.so.1", "/lib/ld-musl-aarch64.so.1"].some((loader) => exists(loader));
}
function runSwiplVersion(bin, run = execFileSync2) {
  return run(bin, ["--version"], {
    encoding: "utf8",
    timeout: 1e4,
    stdio: ["ignore", "pipe", "pipe"]
  });
}
function defaultDeps() {
  return {
    platform: process.platform,
    arch: process.arch,
    glibc: detectGlibc(),
    locatePackage: locatePlatformPackage,
    runVersion: runSwiplVersion,
    projectRoot: process.cwd()
  };
}
function parseSwiplVersion(output) {
  const match = /version\s+(\d+)\.(\d+)(?:\.(\d+))?/i.exec(output);
  if (match === null)
    return;
  const [, major, minor, patch] = match;
  return {
    version: `${major}.${minor}${patch === undefined ? "" : `.${patch}`}`,
    major: Number(major)
  };
}
function installCommand(platform) {
  if (platform === "linux") {
    return "sudo apt-add-repository ppa:swi-prolog/stable && sudo apt-get update && sudo apt-get install swi-prolog";
  }
  if (platform === "darwin")
    return "brew install swi-prolog";
  return "download the installer from https://www.swi-prolog.org/download/stable and add swipl to PATH";
}
function hostLabel(deps) {
  const libc = deps.platform === "linux" && deps.glibc !== undefined ? ` (${deps.glibc ? "glibc" : "musl"})` : "";
  return `${deps.platform}-${deps.arch}${libc}`;
}
function isExecutableFile(candidate) {
  try {
    if (statSync3(candidate).isFile()) {
      accessSync(candidate, constants2.X_OK);
      return true;
    }
  } catch {}
  return false;
}
function executableDigest(candidate, digest = sha256File) {
  try {
    if (isExecutableFile(candidate))
      return digest(candidate);
  } catch {}
  return null;
}
function inspectBundle(deps) {
  const key = platformKey({
    platform: deps.platform,
    arch: deps.arch,
    glibc: deps.glibc
  });
  if (key === undefined)
    return { kind: "unsupported" };
  const packageName = PLATFORM_PACKAGES[key].package;
  const packageDir = deps.locatePackage(packageName);
  if (packageDir === undefined)
    return { kind: "missing", key, packageName };
  const binaryRel = bundledBinaryPath(key);
  const manifestPath = path5.join(packageDir, MANIFEST_FILE);
  const binary = path5.join(packageDir, binaryRel);
  if (!existsSync3(manifestPath)) {
    if (!existsSync3(binary))
      return { kind: "empty", key, packageName };
    return {
      kind: "corrupt",
      key,
      packageName,
      reason: `${MANIFEST_FILE} is missing next to ${binaryRel}`
    };
  }
  const corrupt = (reason) => ({
    kind: "corrupt",
    key,
    packageName,
    reason
  });
  let manifest;
  let packageJson;
  try {
    manifest = JSON.parse(String(readFileSync5(manifestPath)));
  } catch (error) {
    return corrupt(`${MANIFEST_FILE} is not valid JSON (${error instanceof Error ? error.message : String(error)})`);
  }
  try {
    packageJson = JSON.parse(String(readFileSync5(path5.join(packageDir, "package.json"))));
  } catch (error) {
    return corrupt(`package.json is unreadable (${error instanceof Error ? error.message : String(error)})`);
  }
  const packageVersion = packageJson.kibi?.swiplVersion;
  const checked = validateBuildManifest(manifest, {
    target: key,
    swiplVersion: typeof packageVersion === "string" ? packageVersion : undefined
  });
  if (!checked.ok)
    return corrupt(checked.reason);
  const actual = executableDigest(binary);
  if (actual === null) {
    return corrupt(`${binaryRel} is missing or not executable`);
  }
  if (actual !== checked.binarySha256) {
    return corrupt(`${binaryRel} SHA-256 ${actual} does not match the manifest (${checked.binarySha256})`);
  }
  const home = path5.join(packageDir, checked.home);
  let homeIsDirectory = false;
  try {
    homeIsDirectory = statSync3(home).isDirectory();
  } catch {}
  if (!homeIsDirectory)
    return corrupt(`${checked.home} is missing`);
  return {
    kind: "ok",
    key,
    packageName,
    resolved: {
      bin: binary,
      home,
      version: checked.swiplVersion,
      source: "bundled"
    }
  };
}
function probeVersion(bin, deps) {
  let output;
  try {
    output = deps.runVersion(bin);
  } catch (error) {
    return {
      kind: "unusable",
      detail: error instanceof Error ? error.message : String(error)
    };
  }
  const parsed = parseSwiplVersion(output);
  if (parsed === undefined) {
    return {
      kind: "unusable",
      detail: `unrecognized --version output ${JSON.stringify(output.trim().slice(0, 80))}`
    };
  }
  if (parsed.major < MINIMUM_SWIPL_MAJOR) {
    return { kind: "too-old", version: parsed.version };
  }
  return { kind: "ok", version: parsed.version };
}
function searchPath(env, platform = process.platform) {
  if (platform !== "win32")
    return env.PATH;
  return Object.entries(env).find(([name]) => name.toUpperCase() === "PATH")?.[1];
}
function swiplFileName(platform) {
  return platform === "win32" ? "swipl.exe" : "swipl";
}
function findOnPath(env, deps) {
  const searched = searchPath(env, deps.platform);
  if (searched === undefined)
    return { kind: "absent" };
  for (const directory of searched.split(path5.delimiter)) {
    if (!path5.isAbsolute(directory))
      continue;
    const candidate = path5.join(directory, swiplFileName(deps.platform));
    if (!isExecutableFile(candidate))
      continue;
    const probe = probeVersion(candidate, deps);
    if (probe.kind === "ok") {
      return {
        kind: "ok",
        resolved: { bin: candidate, version: probe.version, source: "path" }
      };
    }
    return probe.kind === "too-old" ? { kind: "too-old", bin: candidate, version: probe.version } : { kind: "unusable", bin: candidate, detail: probe.detail };
  }
  return { kind: "absent" };
}
function resolveFromEnv(override, deps) {
  const platform = hostLabel(deps);
  const key = platformKey({
    platform: deps.platform,
    arch: deps.arch,
    glibc: deps.glibc
  });
  const packageName = key === undefined ? undefined : PLATFORM_PACKAGES[key].package;
  const invalid = (detail) => new SwiplResolutionError("swipl_env_invalid", `KIBI_SWIPL=${override} ${detail}. Set KIBI_SWIPL to the absolute path of a SWI-Prolog ${MINIMUM_SWIPL_MAJOR}.0+ executable, to "system" to use swipl from PATH, or unset it to use the bundled runtime.`, platform, packageName);
  if (!path5.isAbsolute(override))
    return fail(invalid("is not an absolute path"));
  if (!isExecutableFile(override)) {
    return fail(invalid("is not an executable file"));
  }
  const probe = probeVersion(override, deps);
  if (probe.kind === "unusable") {
    return fail(invalid(`could not report its version (${probe.detail})`));
  }
  if (probe.kind === "too-old") {
    return fail(invalid(`is SWI-Prolog ${probe.version}, but ${MINIMUM_SWIPL_MAJOR}.0 or newer is required`));
  }
  return { bin: override, version: probe.version, source: "env" };
}
function fail(error) {
  throw error;
}
function notFoundError(deps, bundle, lookup) {
  const platform = hostLabel(deps);
  const command = installCommand(deps.platform);
  const lines = [
    `Kibi could not find a usable SWI-Prolog (${MINIMUM_SWIPL_MAJOR}.0 or newer is required).`,
    `Detected platform: ${platform}.`
  ];
  let packageName;
  if (bundle === "skipped") {
    lines.push("Bundled SWI-Prolog: skipped because KIBI_SWIPL=system.");
    const key = platformKey({
      platform: deps.platform,
      arch: deps.arch,
      glibc: deps.glibc
    });
    if (key !== undefined)
      packageName = PLATFORM_PACKAGES[key].package;
  } else if (bundle.kind === "unsupported") {
    lines.push(`Bundled SWI-Prolog: no bundled build exists for ${platform} (supported: ${Object.keys(PLATFORM_PACKAGES).join(", ")}).`);
  } else {
    packageName = bundle.packageName;
    if (bundle.kind === "empty") {
      lines.push(`Bundled SWI-Prolog: package ${bundle.packageName} is installed but carries no runtime (a source checkout that was not populated from a release build).`);
    } else {
      lines.push(`Bundled SWI-Prolog: package ${bundle.packageName} would cover this platform but is not installed. It is skipped by installs that omit optional dependencies (npm --omit=optional, --no-optional) and by pnpm supportedArchitectures settings that exclude this platform.`);
      lines.push(`  Add it with: ${bundleInstallCommand(deps, bundle.packageName)}`);
    }
  }
  if (bundle === "skipped" && packageName !== undefined) {
    lines.push(`  To use it, unset KIBI_SWIPL and install ${packageName}.`);
  }
  switch (lookup.kind) {
    case "absent":
      lines.push("System SWI-Prolog: swipl was not found on PATH.");
      break;
    case "too-old":
      lines.push(`System SWI-Prolog: swipl on PATH (${lookup.bin}) is version ${lookup.version}, older than ${MINIMUM_SWIPL_MAJOR}.0.`);
      break;
    case "unusable":
      lines.push(`System SWI-Prolog: swipl on PATH (${lookup.bin}) could not report its version (${lookup.detail}).`);
      break;
  }
  lines.push(`  Install it with: ${command}`);
  lines.push(`Or set KIBI_SWIPL to the absolute path of a SWI-Prolog ${MINIMUM_SWIPL_MAJOR}.0+ executable.`);
  return new SwiplResolutionError("swipl_not_found", lines.join(`
`), platform, packageName);
}
function resolveSwiplWith(env, deps) {
  const override = env.KIBI_SWIPL?.trim() ?? "";
  if (override !== "" && override !== "system") {
    return resolveFromEnv(override, deps);
  }
  let bundle = "skipped";
  if (override === "") {
    bundle = inspectBundle(deps);
    if (bundle.kind === "ok")
      return bundle.resolved;
    if (bundle.kind === "corrupt") {
      throw new SwiplResolutionError("swipl_bundle_corrupt", [
        `The bundled SWI-Prolog package ${bundle.packageName} is damaged: ${bundle.reason}.`,
        `Detected platform: ${hostLabel(deps)}.`,
        `Reinstall it (for example: ${bundleInstallCommand(deps, bundle.packageName)}), or set KIBI_SWIPL=system to use swipl from PATH instead.`
      ].join(`
`), hostLabel(deps), bundle.packageName);
    }
  }
  const lookup = findOnPath(env, deps);
  if (lookup.kind === "ok")
    return lookup.resolved;
  throw notFoundError(deps, bundle, lookup);
}
var cache = new Map;
function resolveSwipl(env = process.env) {
  const key = `${env.KIBI_SWIPL ?? ""}\x00${searchPath(env) ?? ""}`;
  const cached = cache.get(key);
  if (cached !== undefined)
    return cached;
  const resolved = resolveSwiplWith(env, defaultDeps());
  cache.set(key, resolved);
  return resolved;
}
function swiplChildEnv(resolved) {
  return resolved.home === undefined ? {} : { SWI_HOME_DIR: resolved.home };
}

// packages/cli/src/prolog/utf8-transport.ts
import { StringDecoder } from "node:string_decoder";
var PROLOG_UTF8_STREAMS_GOAL = "set_prolog_flag(encoding, utf8), set_stream(user_input, encoding(utf8)), set_stream(user_output, encoding(utf8)), set_stream(user_error, encoding(utf8)), set_stream(user_output, newline(posix)), set_stream(user_error, newline(posix))";
function encodeGoalForEnv(goal) {
  return Buffer.from(goal, "utf8").toString("base64");
}
function decodeGoalFromEnvGoal(variable, atom) {
  return `getenv('${variable}', ${atom}Encoded), base64_encoded(${atom}, ${atom}Encoded, [encoding(utf8), as(atom)])`;
}
function utf8ChunkDecoder() {
  const decoder = new StringDecoder("utf8");
  return (chunk) => decoder.write(chunk);
}

// packages/cli/src/prolog.ts
var importMetaDir = path6.dirname(fileURLToPath2(import.meta.url));
var DEFAULT_PROLOG_OUTPUT_MAX_BUFFER_BYTES = 8 * 1024 * 1024;
var PROLOG_OUTPUT_OVERFLOW_ERROR = "Query exceeded bounded Prolog output capacity (ENOBUFS); narrow the operation or reduce stored entity size";
var INTERACTIVE_QUERY_FRAME_END = "__KIBI_QUERY_FRAME_END__";
var INTERACTIVE_QUERY_FRAME_TERMINATOR = `${INTERACTIVE_QUERY_FRAME_END}
true.

`;
var INTERACTIVE_QUERY_STDERR_END = "__KIBI_QUERY_STDERR_END__";
var INTERACTIVE_QUERY_STDERR_TERMINATOR = `${INTERACTIVE_QUERY_STDERR_END}
`;
var require3 = createRequire3(import.meta.url);
function runtimeIdentity() {
  const name = process.versions.bun === undefined ? "node" : "bun";
  return { name, version: process.versions.bun ?? process.versions.node };
}
function resolveKbPlPath() {
  const overrideKbPath = getKbPlPathOverride();
  if (overrideKbPath) {
    return overrideKbPath;
  }
  try {
    try {
      return require3.resolve("@getkibi/core/src/kb.pl");
    } catch {
      const coreMain = require3.resolve("@getkibi/core");
      const coreDir = path6.dirname(coreMain);
      return path6.join(coreDir, "src", "kb.pl");
    }
  } catch {}
  let currentDir = importMetaDir;
  while (currentDir !== path6.dirname(currentDir)) {
    const candidate = path6.join(currentDir, "packages", "core", "src", "kb.pl");
    if (existsSync4(candidate)) {
      return candidate;
    }
    currentDir = path6.dirname(currentDir);
  }
  throw new Error("Unable to resolve kb.pl. Expected @getkibi/core to be installed (node_modules) " + "or to be running inside the monorepo checkout.");
}

class PrologProcessTerminatedError extends Error {
  code = "prolog_process_terminated";
  reason;
  constructor(reason) {
    super(`Kibi Prolog process is no longer running (${reason}); the interactive session and its attached KB were lost. The owning engine must restart it before serving more queries — run 'kibi engine stop' and retry if this persists.`);
    this.name = "PrologProcessTerminatedError";
    this.reason = reason;
  }
}
function registerProcessExitOnce(current, handler, on = (event, listener) => process.on(event, listener)) {
  if (current)
    return current;
  on("exit", handler);
  return handler;
}
function bindProcessExitHandler(current, terminate, on = (event, listener) => process.on(event, listener)) {
  return registerProcessExitOnce(current, () => {
    terminate();
  }, on);
}

class PrologProcess {
  process = null;
  explicitSwiplPath;
  swiplResolver;
  timeout;
  saveAfterWrites;
  outputBuffer;
  outputBufferBytes;
  outputOverflowed;
  errorBuffer;
  errorBufferBytes;
  decodeOutput = utf8ChunkDecoder();
  decodeError = utf8ChunkDecoder();
  cache = new Map;
  interactiveQueryTail = Promise.resolve();
  terminationPromise = null;
  oneShotProcesses = new Set;
  useOneShotMode;
  attachedKbPath = null;
  onProcessExit = null;
  maxOutputBytes;
  interactiveStarted = false;
  terminationReason = null;
  outputWaiter = null;
  constructor(options = {}) {
    this.explicitSwiplPath = options.swiplPath || undefined;
    this.swiplResolver = options.swiplResolver ?? (() => resolveSwipl());
    this.timeout = options.timeout || 30000;
    this.saveAfterWrites = options.saveAfterWrites !== false;
    const maxOutputBytes = Number(options.maxOutputBytes);
    this.maxOutputBytes = Number.isInteger(maxOutputBytes) && maxOutputBytes > 0 ? maxOutputBytes : DEFAULT_PROLOG_OUTPUT_MAX_BUFFER_BYTES;
    this.useOneShotMode = options.oneShot ?? false;
  }
  attachProcessExitHandler(on = (event, listener) => process.on(event, listener)) {
    this.onProcessExit = bindProcessExitHandler(this.onProcessExit, () => this.terminate(), on);
  }
  get oneShotMode() {
    return this.useOneShotMode || !this.interactiveStarted;
  }
  needsRestart() {
    return this.interactiveStarted && !this.isProcessUsable();
  }
  launchTarget() {
    const explicit = this.explicitSwiplPath;
    if (explicit !== undefined)
      return { bin: explicit, env: {} };
    const resolved = this.swiplResolver();
    return { bin: resolved.bin, env: swiplChildEnv(resolved) };
  }
  async start() {
    const explicit = this.explicitSwiplPath;
    if (explicit !== undefined && !existsSync4(explicit) && explicit !== "swipl") {
      throw new Error(`SWI-Prolog not found at ${explicit}. Please install SWI-Prolog or check your PATH.`);
    }
    const launch = this.launchTarget();
    const kbPath = resolveKbPlPath();
    this.interactiveStarted = true;
    this.terminationReason = null;
    this.invalidateCache();
    const runtime = runtimeIdentity();
    this.process = spawn(launch.bin, [
      "-g",
      `${PROLOG_UTF8_STREAMS_GOAL}, use_module('${escapeAtom(kbPath)}'), use_module(library(semweb/rdf_db)), set_prolog_flag(answer_write_options, [max_depth(0), quoted(true)])`,
      "--quiet"
    ], {
      detached: process.platform !== "win32",
      env: {
        ...process.env,
        ...launch.env,
        KIBI_RUNTIME_NAME: runtime.name,
        KIBI_RUNTIME_VERSION: runtime.version,
        KIBI_PACKAGE_VERSIONS: kibiPackageVersions()
      }
    });
    this.clearQueryBuffers();
    this.decodeOutput = utf8ChunkDecoder();
    this.decodeError = utf8ChunkDecoder();
    if (!this.process.stdout || !this.process.stderr || !this.process.stdin) {
      throw new Error("Failed to spawn Prolog process");
    }
    this.process.stdout.on("data", (chunk) => {
      this.appendOutputChunk(chunk);
    });
    this.process.stderr.on("data", (chunk) => {
      this.appendErrorChunk(chunk);
    });
    const child = this.process;
    this.process.stdin.on("error", (error) => {
      if (this.process === child) {
        this.terminationReason ??= `stdin ${error.code ?? "error"}`;
      }
    });
    this.process.stdin.write(`true.
`);
    this.attachProcessExitHandler();
    await this.waitForReady();
  }
  async waitForReady() {
    const start = Date.now();
    const maxStartWait = 2000;
    for (;; ) {
      if (!this.process || this.process.killed || this.process.exitCode !== null || this.process.signalCode !== null) {
        throw new Error(`Prolog process terminated unexpectedly during startup: ${this.translateError(this.errorBuffer)}`);
      }
      if (this.errorBuffer.includes("ERROR")) {
        throw new Error(`Failed to load kb module: ${this.translateError(this.errorBuffer)}`);
      }
      if (this.outputBuffer.includes("true."))
        return;
      if (Date.now() - start >= maxStartWait)
        return;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }
  async query(goal) {
    if (!this.useOneShotMode && this.needsRestart()) {
      throw this.lostProcessError();
    }
    const isSingleGoal = typeof goal === "string";
    const goalKey = isSingleGoal ? goal : null;
    const cacheable = goalKey !== null && this.isCacheableGoal(goalKey);
    const cacheLookupStartedAt = process.env.KIBI_PERF_TIMINGS === "1" ? performance2.now() : null;
    const cachedResult = this.cache.get(goal);
    if (cachedResult) {
      if (cacheLookupStartedAt !== null) {
        writePerformanceTraceEvent({
          kind: "prolog-process-cache-hit",
          durationMs: performance2.now() - cacheLookupStartedAt
        });
      }
      return cachedResult;
    }
    if (this.useOneShotMode) {
      const oneShotResult = await this.queryOneShot(goal);
      const isBatchGoal = isSingleGoal && /^\s*\(/.test(this.normalizeGoal(goal));
      const shouldCache = cacheable && !isBatchGoal;
      if (!shouldCache && oneShotResult.success) {
        this.invalidateCache();
      }
      if (shouldCache && oneShotResult.success) {
        this.cache.set(goalKey, oneShotResult);
      }
      return oneShotResult;
    }
    if (!isSingleGoal) {
      const batchGoal = `rdf_transaction((${goal.map((item) => this.normalizeGoal(item)).join(", ")}))`;
      return this.query(batchGoal);
    }
    if (!this.isProcessUsable()) {
      return this.execOneShot(goal, this.attachedKbPath);
    }
    const runInteractiveQuery = async () => {
      this.clearQueryBuffers();
      const debug = isPrologDebugEnabled();
      const normalizedGoal = this.normalizeGoal(goal);
      const goalLabel = this.goalLabel(normalizedGoal);
      const shouldPersist = this.saveAfterWrites && this.isMutatingGoal(normalizedGoal) && !normalizedGoal.includes("kb_save") && !normalizedGoal.includes("kb_commit_upsert");
      const goalWithPersistence = shouldPersist ? `(${normalizedGoal}, kb_save)` : normalizedGoal;
      const errorReport = `(write(user_error, '__KIBI_ERROR__:'), write_term(user_error, _E, [quoted(true), max_depth(8)]), nl(user_error), print_message(error, _E), fail)`;
      const wrappedGoal = /^once\s*\(/.test(goalWithPersistence) ? `catch(${goalWithPersistence}, _E, ${errorReport})` : `catch(once((${goalWithPersistence})), _E, ${errorReport})`;
      const start = Date.now();
      const child = this.process;
      if (debug) {
        console.error(`[prolog debug] start query: ${goalLabel}`);
      }
      child.stdin.write(`${wrappedGoal}.
writeln(user_error, '${INTERACTIVE_QUERY_STDERR_END}'), writeln('${INTERACTIVE_QUERY_FRAME_END}').
`);
      return new Promise((resolve, reject) => {
        let pollTimer;
        const settle = () => {
          clearTimeout(timeoutId);
          clearTimeout(pollTimer);
          this.outputWaiter = null;
        };
        const timeoutId = setTimeout(() => {
          const stage = this.lastDiagnosticStage(this.errorBuffer) ?? "unknown";
          const msg = `Query timeout after ${this.timeout / 1000}s (stage=${stage}, pid=${child.pid ?? 0}, killed=${child.killed ? "yes" : "no"}, exitCode=${child.exitCode}, signal=${child.signalCode}, goal=${goalLabel}). Kibi stopped that Prolog session and the next command starts a fresh one, so a goal that times out again is too slow for this knowledge base, not stuck: narrow it (for example kibi check --rules <rule>). Run 'kibi engine stop' only when fresh commands hang before their first goal.`;
          if (debug) {
            console.error(`[prolog debug] timeout: ${msg}`);
            const runtime = this.errorBuffer.split(`
`).find((line) => line.includes("__KIBI_RUNTIME__"));
            console.error(`[prolog debug] runtime=${runtime ?? "unknown"} packages=${kibiPackageVersions()}`);
          }
          settle();
          this.terminationReason = `query timeout: ${goalLabel}`;
          this.terminate().finally(() => {
            reject(new Error(msg));
          });
        }, this.timeout);
        const checkResult = () => {
          if (this.outputOverflowed) {
            settle();
            this.terminationReason = `output overflow (ENOBUFS): ${goalLabel}`;
            this.terminate().finally(() => {
              resolve({
                success: false,
                bindings: {},
                error: PROLOG_OUTPUT_OVERFLOW_ERROR
              });
            });
            return;
          }
          if (!this.isProcessUsable()) {
            settle();
            this.terminationReason ??= `process exited during query: ${goalLabel}`;
            resolve({
              success: false,
              bindings: {},
              error: "Query interrupted because the Prolog process terminated"
            });
            return;
          }
          const diagnostics = this.errorBuffer.replace(INTERACTIVE_QUERY_STDERR_TERMINATOR, "");
          if (diagnostics.includes("ERROR")) {
            settle();
            if (debug) {
              console.error(`[prolog debug] query error: ${goalLabel} error=${diagnostics.split(`
`)[0]}`);
            }
            const classified = this.classifyErrorOutput(diagnostics);
            resolve({
              success: false,
              bindings: {},
              error: this.addDiagnosticStage(classified.message, normalizedGoal, diagnostics),
              ...classified.record ? { errorRecord: classified.record } : {}
            });
            return;
          }
          const frameEnd = this.outputBuffer.indexOf(INTERACTIVE_QUERY_FRAME_TERMINATOR);
          if (frameEnd >= 0 && this.errorBuffer.includes(INTERACTIVE_QUERY_STDERR_TERMINATOR)) {
            settle();
            const framedOutput = this.outputBuffer.slice(0, frameEnd);
            if (/(?:^|\n)(?:false|fail)\.\s*$/.test(framedOutput)) {
              resolve({
                success: false,
                bindings: {},
                error: "Query failed"
              });
              return;
            }
            const result = {
              success: true,
              bindings: this.extractBindings(framedOutput)
            };
            const isBatchGoal = /^\s*\(/.test(normalizedGoal);
            const shouldCache = cacheable && !isBatchGoal;
            if (!shouldCache) {
              this.invalidateCache();
            }
            if (shouldCache) {
              this.cache.set(goalKey, result);
            }
            if (debug) {
              console.error(`[prolog debug] query success: ${goalLabel} elapsed=${(Date.now() - start) / 1000}s`);
            }
            resolve(result);
            return;
          }
          pollTimer = setTimeout(() => {
            checkResult();
          }, 50);
        };
        const frameSeen = this.markerScanner(() => this.outputBuffer, INTERACTIVE_QUERY_FRAME_TERMINATOR);
        const stderrEndSeen = this.markerScanner(() => this.errorBuffer, INTERACTIVE_QUERY_STDERR_TERMINATOR);
        const wake = () => {
          if (frameSeen() && stderrEndSeen() || this.outputOverflowed) {
            checkResult();
          }
        };
        this.outputWaiter = wake;
        checkResult();
      });
    };
    const previousQuery = this.interactiveQueryTail;
    let releaseQuery;
    this.interactiveQueryTail = new Promise((resolve) => {
      releaseQuery = resolve;
    });
    await previousQuery;
    const tracingEnabled = process.env.KIBI_PERF_TIMINGS === "1";
    let roundTripStartedAt = null;
    try {
      if (!this.isProcessUsable()) {
        throw this.lostProcessError();
      }
      if (tracingEnabled)
        roundTripStartedAt = performance2.now();
      return await runInteractiveQuery();
    } finally {
      if (roundTripStartedAt !== null) {
        writePerformanceTraceEvent({
          kind: "prolog-round-trip",
          durationMs: performance2.now() - roundTripStartedAt
        });
      }
      releaseQuery();
    }
  }
  async queryBatch(goals) {
    return this.query([...goals]);
  }
  invalidateCache() {
    this.cache.clear();
  }
  isCacheableGoal(goal) {
    const trimmed = goal.trim();
    if (trimmed.startsWith("rdf_transaction(") || this.isMutatingGoal(trimmed)) {
      return false;
    }
    return !(trimmed.startsWith("kb_attach(") || trimmed.startsWith("kb_detach") || trimmed.startsWith("kb_save") || trimmed.startsWith("kb_storage_status") || trimmed.startsWith("kb_storage_compact") || trimmed.startsWith("kb_storage_export") || trimmed.startsWith("status:") || trimmed.startsWith("kb_preview_upsert_contradiction("));
  }
  isMutatingGoal(goal) {
    return /(?:kb_(?:assert|delete|retract|commit|save|log)_|\bkb_save\b|\brdf_(?:assert|retract))/u.test(goal);
  }
  isExplicitSaveGoal(goal) {
    return goal.startsWith("kb_save");
  }
  async queryOneShot(goal) {
    if (Array.isArray(goal)) {
      return this.execOneShot(goal, this.attachedKbPath);
    }
    const trimmedGoal = this.normalizeGoal(goal);
    if (trimmedGoal.startsWith("kb_detach")) {
      this.attachedKbPath = null;
      return { success: true, bindings: {} };
    }
    const attachMatch = trimmedGoal.match(/^kb_attach\('(.+)'\)$/);
    if (attachMatch) {
      const attachPath = attachMatch[1];
      if (this.attachedKbPath !== null) {
        return {
          success: false,
          bindings: {},
          error: "KB already attached"
        };
      }
      const attachResult = await this.execOneShot(trimmedGoal, null);
      if (attachResult.success) {
        this.attachedKbPath = attachPath;
      }
      return attachResult;
    }
    return this.execOneShot(trimmedGoal, this.attachedKbPath);
  }
  async execOneShot(goal, kbPath) {
    const originalGoalList = Array.isArray(goal) ? goal.map((item) => this.normalizeGoal(item)) : [this.normalizeGoal(goal)];
    const explicitSaveRequested = Array.isArray(goal) ? originalGoalList.some((item) => this.isExplicitSaveGoal(item)) : false;
    const goalList = explicitSaveRequested ? originalGoalList.filter((item) => !this.isExplicitSaveGoal(item)) : originalGoalList;
    const isBatch = goalList.length > 1;
    const combinedGoal = goalList.length === 0 ? "true" : goalList.length === 1 ? goalList[0] : `(${goalList.join(", ")})`;
    const kbModulePath = resolveKbPlPath();
    const prologGoal = [
      PROLOG_UTF8_STREAMS_GOAL,
      `use_module('${escapeAtom(kbModulePath)}')`,
      "use_module(library(semweb/rdf_db))",
      "set_prolog_flag(answer_write_options, [max_depth(0), quoted(true)])",
      decodeGoalFromEnvGoal("KIBI_GOAL", "GoalAtom"),
      "read_term_from_atom(GoalAtom, Goal, [variable_names(Vars)])",
      kbPath ? "getenv('KIBI_KB_PATH', KBPath), kb_attach(KBPath)" : "true",
      isBatch ? "WrappedGoal = rdf_transaction(Goal)" : "WrappedGoal = Goal",
      "(catch(call(WrappedGoal), E, (write(user_error, '__KIBI_ERROR__:'), write_term(user_error, E, [quoted(true), max_depth(8)]), nl(user_error), print_message(error, E), fail)) -> QuerySucceeded = true ; QuerySucceeded = false)",
      kbPath && (explicitSaveRequested || goalList.some((item) => this.isMutatingGoal(item))) ? "(QuerySucceeded == true -> kb_save ; true)" : "true",
      kbPath ? "kb_detach" : "true",
      "(QuerySucceeded == true -> (forall(member(Name=Value, Vars), (write(Name), write('='), write_term(Value, [quoted(true), max_depth(0)]), writeln('.'))), writeln('__KIBI_TRUE__.')) ; writeln('__KIBI_FALSE__.'))"
    ].join(", ");
    const { name: runtimeName, version: runtimeVersion } = runtimeIdentity();
    const packageVersions = kibiPackageVersions();
    let child;
    try {
      const launch = this.launchTarget();
      child = spawn(launch.bin, ["-q", "-g", prologGoal, "-t", "halt"], {
        detached: process.platform !== "win32",
        env: {
          ...process.env,
          ...launch.env,
          KIBI_GOAL: encodeGoalForEnv(combinedGoal),
          KIBI_RUNTIME_NAME: runtimeName,
          KIBI_RUNTIME_VERSION: runtimeVersion,
          KIBI_PACKAGE_VERSIONS: packageVersions,
          ...kbPath ? { KIBI_KB_PATH: kbPath } : {}
        },
        stdio: ["ignore", "pipe", "pipe"]
      });
    } catch (error) {
      return {
        success: false,
        bindings: {},
        error: error instanceof Error ? error.message : String(error)
      };
    }
    this.oneShotProcesses.add(child);
    let outputOverflowed = false;
    let timedOut = false;
    let termination = null;
    const capture = () => ({
      text: "",
      bytes: 0,
      decode: utf8ChunkDecoder()
    });
    const out = capture();
    const err = capture();
    const appendChunk = (stream, chunk) => {
      const remaining = this.maxOutputBytes - stream.bytes;
      if (chunk.byteLength > remaining) {
        stream.text += stream.decode(chunk.subarray(0, remaining));
        stream.bytes = this.maxOutputBytes;
        outputOverflowed = true;
        termination ??= this.terminateProcessTree(child);
        return;
      }
      stream.text += stream.decode(chunk);
      stream.bytes += chunk.byteLength;
    };
    child.stdout.on("data", (chunk) => appendChunk(out, chunk));
    child.stderr.on("data", (chunk) => appendChunk(err, chunk));
    const completion = new Promise((resolve) => {
      child.once("error", resolve);
      child.once("close", () => resolve(undefined));
    });
    const timeoutId = setTimeout(() => {
      timedOut = true;
      termination ??= this.terminateProcessTree(child);
    }, this.timeout);
    const failure = await completion;
    clearTimeout(timeoutId);
    await termination;
    this.oneShotProcesses.delete(child);
    const stdout = out.text;
    const stderr = err.text;
    const stage = this.lastDiagnosticStage(stderr) ?? "unknown";
    if (isPrologDebugEnabled()) {
      const runtime = stderr.split(`
`).find((line) => line.includes("__KIBI_RUNTIME__"));
      if (runtime !== undefined) {
        console.error(`[prolog debug] ${runtime}`);
      }
      console.error(`[prolog debug] child pid=${child.pid ?? 0} runtime=${runtimeName}@${runtimeVersion} packages=${packageVersions} stage=${stage}`);
    }
    if (timedOut) {
      throw new Error(`Query timeout after ${this.timeout / 1000}s (stage=${stage}, pid=${child.pid ?? 0}, goal=${this.goalLabel(combinedGoal)})`);
    }
    if (outputOverflowed) {
      return {
        success: false,
        bindings: {},
        error: this.addDiagnosticStage(PROLOG_OUTPUT_OVERFLOW_ERROR, combinedGoal, stderr)
      };
    }
    if (failure !== undefined) {
      return {
        success: false,
        bindings: {},
        error: this.addDiagnosticStage(failure.message, combinedGoal, stderr)
      };
    }
    if (stderr.includes("ERROR")) {
      const classified = this.classifyErrorOutput(stderr);
      return {
        success: false,
        bindings: {},
        error: this.addDiagnosticStage(classified.message, combinedGoal, stderr),
        ...classified.record ? { errorRecord: classified.record } : {}
      };
    }
    if (stdout.includes("__KIBI_TRUE__")) {
      const clean = stdout.split(`
`).filter((line) => !line.includes("__KIBI_TRUE__")).join(`
`);
      return {
        success: true,
        bindings: this.extractBindings(clean)
      };
    }
    if (stdout.includes("__KIBI_FALSE__")) {
      return {
        success: false,
        bindings: {},
        error: "Query returned false"
      };
    }
    return {
      success: false,
      bindings: {},
      error: this.addDiagnosticStage(`Query failed - stdout: ${stdout.substring(0, 200)}, stderr: ${stderr.substring(0, 200)}`, combinedGoal, stderr)
    };
  }
  normalizeGoal(goal) {
    return goal.trim().replace(/\.+\s*$/, "");
  }
  clearQueryBuffers() {
    this.outputBuffer = "";
    this.outputBufferBytes = 0;
    this.outputOverflowed = false;
    this.errorBuffer = "";
    this.errorBufferBytes = 0;
  }
  appendOutputChunk(chunk) {
    if (this.outputBufferBytes + chunk.byteLength > this.maxOutputBytes) {
      this.outputOverflowed = true;
      return;
    }
    this.outputBuffer += this.decodeOutput(chunk);
    this.outputBufferBytes += chunk.byteLength;
    this.wakeOutputWaiter();
  }
  appendErrorChunk(chunk) {
    if (this.errorBufferBytes + chunk.byteLength > this.maxOutputBytes) {
      this.outputOverflowed = true;
      return;
    }
    this.errorBuffer += this.decodeError(chunk);
    this.errorBufferBytes += chunk.byteLength;
    this.wakeOutputWaiter();
  }
  markerScanner(read, marker) {
    let found = false;
    let scanFrom = 0;
    return () => {
      const text = read();
      found ||= text.indexOf(marker, scanFrom) >= 0;
      scanFrom = Math.max(0, text.length - marker.length);
      return found;
    };
  }
  wakeOutputWaiter() {
    queueMicrotask(() => {
      this.outputWaiter?.();
    });
  }
  goalLabel(goal) {
    const match = goal.trim().match(/^([a-z][A-Za-z0-9_]*(?::[a-z][A-Za-z0-9_]*)?)/);
    return match?.[1] ?? "anonymous";
  }
  addDiagnosticStage(message, goal, diagnostics) {
    const label = this.goalLabel(goal);
    if (label !== "kb_commit_upsert" && label !== "kb_preview_upsert_contradiction")
      return message;
    const stage = this.lastDiagnosticStage(diagnostics);
    return stage === null ? message : `${message} (stage=${stage})`;
  }
  lastDiagnosticStage(text) {
    const matches = [...text.matchAll(/__KIBI_STAGE__:([^\s\r\n]+)/g)];
    return matches.at(-1)?.[1] ?? null;
  }
  signalProcessTree(child, signal) {
    const pid = child.pid;
    if (pid === undefined || pid <= 0)
      return;
    if (process.platform !== "win32") {
      try {
        process.kill(-pid, signal);
        return;
      } catch {}
    }
    try {
      child.kill(signal);
    } catch {}
  }
  async terminateProcessTree(child, graceMs = 0) {
    let closed = false;
    const exited = new Promise((resolve) => {
      const markExited = () => {
        closed = true;
        resolve();
      };
      child.once("close", markExited);
      child.once("error", markExited);
    });
    if (graceMs > 0 && child.exitCode === null && child.signalCode === null) {
      let graceTimer;
      await Promise.race([
        exited,
        new Promise((resolve) => {
          graceTimer = setTimeout(resolve, graceMs);
        })
      ]);
      clearTimeout(graceTimer);
      if (closed)
        return;
    }
    if (child.exitCode === null)
      this.signalProcessTree(child, "SIGTERM");
    await Promise.race([
      exited,
      new Promise((resolve) => setTimeout(resolve, 1000))
    ]);
    if (!closed) {
      this.signalProcessTree(child, "SIGKILL");
      await Promise.race([
        exited,
        new Promise((resolve) => setTimeout(resolve, 1000))
      ]);
    }
  }
  isProcessUsable() {
    return this.isRunning() && this.process.stdin !== null;
  }
  extractBindings(output) {
    const blocks = [];
    for (const line of output.split(`
`)) {
      const match = line.match(/^([A-Z_][A-Za-z0-9_]*)\s*=\s*(.*)/);
      if (match)
        blocks.push([match[1], [match[2]]]);
      else
        blocks.at(-1)?.[1].push(line);
    }
    return Object.fromEntries(blocks.map(([name, lines]) => [
      name,
      lines.join(`
`).trim().replace(/\.$/, "").replace(/,$/, "")
    ]));
  }
  classifyErrorOutput(errorText) {
    const record = extractPrologErrorRecord(errorText);
    if (record) {
      return { message: record.message, record };
    }
    return { message: this.translateError(errorText) };
  }
  translateError(errorText) {
    const existence = errorText.match(/^__KIBI_ERROR__:error\(existence_error\((key|procedure),([^,()\r\n]+)(?:,|\),)/m);
    if (existence) {
      const [, kind, raw] = existence;
      const identifier = raw.trim().replace(/^'([^']+)'$/, "$1");
      if (kind === "key" && /^[A-Za-z][A-Za-z0-9_-]{0,95}$/.test(identifier)) {
        return `Predicate or file not found (missing dictionary key: ${identifier})`;
      }
      if (kind === "procedure" && /^(?:[A-Za-z][A-Za-z0-9_]{0,95}:)?[A-Za-z][A-Za-z0-9_]{0,95}\/[0-9]{1,3}$/.test(identifier)) {
        return `Predicate or file not found (missing procedure: ${identifier})`;
      }
    }
    const cleanError = errorText.replace(/^__KIBI_(?:STAGE|RUNTIME|ERROR)__:[^\r\n]*\r?\n?/gm, "");
    if (cleanError.includes("stale_snapshot")) {
      return "KB snapshot is stale; reattach or refresh the runtime before retrying (stale_snapshot)";
    }
    if ((cleanError.includes("audit_log") || cleanError.includes("audit.log") || cleanError.includes("Resource temporarily unavailable")) && (cleanError.includes("lock") || cleanError.includes("permission"))) {
      return "Audit journal is locked by another Kibi runtime; restart the stale MCP/CLI session before retrying";
    }
    if (cleanError.includes("does not exist") && /entity [`'"].+?[`'"]/.test(cleanError)) {
      const entityIdMatch = cleanError.match(/entity [`'"]+(.+?)[`'"]+ does not exist/);
      const entityId = entityIdMatch?.[1] ?? "unknown";
      if (cleanError.includes("Target entity does not exist")) {
        return `Target entity does not exist: ${entityId}`;
      }
      if (cleanError.includes("Source entity does not exist")) {
        return `Source entity does not exist: ${entityId}`;
      }
      return `Entity does not exist: ${entityId}`;
    }
    if (cleanError.includes("Type error: `relationship' expected")) {
      const relMatch = cleanError.match(/\(Invalid relationship: ([^)]+)\)/);
      const invalidRelationship = relMatch?.[1];
      if (invalidRelationship !== undefined) {
        return `Invalid relationship: ${invalidRelationship.trim()}`;
      }
      return "Invalid relationship type or direction";
    }
    if (cleanError.includes("existence_error") || cleanError.includes("Unknown procedure")) {
      return "Predicate or file not found";
    }
    if (existence !== null)
      return "Predicate or file not found";
    if (cleanError.includes("permission_error")) {
      return "Access denied or KB locked";
    }
    if (cleanError.includes("syntax_error") || cleanError.includes("Operator expected")) {
      return "Invalid query syntax";
    }
    if (cleanError.includes("timeout_error")) {
      return `Operation exceeded ${this.timeout / 1000}s timeout`;
    }
    const simpleError = cleanError.replace(/ERROR:\s*/g, "").replace(/^\*\*.*\*\*$/gm, "").replace(/^\s+/gm, "").split(`
`)[0].trim();
    return simpleError || "Unknown error";
  }
  isRunning() {
    const child = this.process;
    return child !== null && !child.killed && child.exitCode === null && child.signalCode === null;
  }
  getPid() {
    return this.process?.pid || 0;
  }
  lostProcessError() {
    return new PrologProcessTerminatedError(this.terminationReason ?? "process exited");
  }
  async terminate(options = {}) {
    if (this.interactiveStarted) {
      this.terminationReason ??= "terminated";
    }
    if (this.terminationPromise) {
      await this.terminationPromise;
      return;
    }
    if (this.onProcessExit) {
      process.off("exit", this.onProcessExit);
      this.onProcessExit = null;
    }
    const current = this.process;
    const oneShots = [...this.oneShotProcesses];
    this.process = null;
    this.terminationPromise = (async () => {
      if (current) {
        current.stdin?.end();
        await this.terminateProcessTree(current, options.graceMs);
      }
      await Promise.all(oneShots.map((child) => this.terminateProcessTree(child)));
    })();
    try {
      await this.terminationPromise;
    } finally {
      this.terminationPromise = null;
    }
  }
}

// spike/mqi/mqi-client.ts
import { spawn as spawn2 } from "node:child_process";
import net from "node:net";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path7 from "node:path";
var pstr = (s) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, "\\\"")}"`;
var HELPERS = [
  "user:check_text(Out) :- checks:check_all_json_transport(none, false, _, Out)",
  "user:big_len(Len) :- kb_list_search_candidates(none, 100000, 0, Rows, Count), format(string(S), '~q', [Rows-Count]), string_length(S, Len)"
];

class MqiConn {
  sock;
  buf = Buffer.alloc(0);
  waiter = null;
  pending = [];
  strayBytes = 0;
  constructor(sock) {
    this.sock = sock;
    sock.on("data", (c) => {
      if (process.env.MQI_TRACE)
        console.error("CHUNK", c.length, JSON.stringify(c.subarray(0, 16).toString("latin1")));
      this.buf = Buffer.concat([this.buf, c]);
      this.drain();
    });
  }
  drain() {
    for (;; ) {
      let skip = 0;
      while (skip < this.buf.length && (this.buf[skip] < 48 || this.buf[skip] > 57))
        skip++;
      if (skip > 0) {
        this.strayBytes += skip;
        this.buf = this.buf.subarray(skip);
      }
      const nl = this.buf.indexOf(10);
      if (nl < 0)
        return;
      const len = Number.parseInt(this.buf.subarray(0, nl).toString("ascii"), 10);
      if (Number.isNaN(len))
        throw new Error("MQI framing error: header=" + this.buf.subarray(0, 24).toString("hex") + " " + JSON.stringify(this.buf.subarray(0, 24).toString("latin1")) + " total=" + this.buf.length);
      const start = nl + 1;
      if (process.env.MQI_TRACE)
        console.error("MSG len", len, "bufLen", this.buf.length, JSON.stringify(this.buf.subarray(0, 30).toString("latin1")));
      if (this.buf.length < start + len)
        return;
      const body = this.buf.subarray(start, start + len).toString("utf8").replace(/\.\n$/, "");
      this.buf = this.buf.subarray(start + len);
      if (this.waiter) {
        const w = this.waiter;
        this.waiter = null;
        w(body);
      } else
        this.pending.push(body);
    }
  }
  send(text) {
    const body = Buffer.from(`${text}.
`, "utf8");
    this.sock.write(Buffer.concat([Buffer.from(`${body.length}.
`), body]));
  }
  recv() {
    const p = this.pending.shift();
    if (p !== undefined)
      return Promise.resolve(p);
    return new Promise((r) => {
      this.waiter = r;
    });
  }
  static async connect(socketPath, password) {
    const sock = await new Promise((res, rej) => {
      const s = net.createConnection(socketPath, () => res(s));
      s.once("error", rej);
    });
    sock.setNoDelay?.(true);
    const c = new MqiConn(sock);
    c.send(password);
    const hello = JSON.parse(await c.recv());
    if (hello.functor !== "true")
      throw new Error(`MQI auth failed: ${JSON.stringify(hello)}`);
    return c;
  }
  async run(goal) {
    this.send(`run((${goal}), -1)`);
    return JSON.parse(await this.recv());
  }
  async runText(goal) {
    const r = await this.run(`${goal}`);
    if (r.functor !== "true")
      throw new Error(`MQI: ${JSON.stringify(r).slice(0, 500)}`);
    const sol = r.args[0][0];
    for (const b of sol)
      if (b.args[0] === "Out")
        return b.args[1];
    return "";
  }
  async close() {
    this.send("close");
    try {
      await this.recv();
    } catch {}
    this.sock.destroy();
  }
}

class MqiServer {
  proc;
  socketPath;
  password;
  stderr = "";
  static async start(opts) {
    const s = new MqiServer;
    const dir = mkdtempSync(path7.join(tmpdir(), "mqi-"));
    s.socketPath = path7.join(dir, "s.sock");
    s.password = `pw${Math.random().toString(36).slice(2)}`;
    const q = (x) => x.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    const goal = [
      "set_prolog_flag(encoding, utf8)",
      `use_module('${q(opts.kbPl)}')`,
      "use_module(library(semweb/rdf_db))",
      "assertz(user:file_search_path(library, '/tmp/spike/swipl-11.0.2/packages/pengines'))",
      "use_module('/tmp/spike/swipl-11.0.2/packages/mqi/mqi.pl')",
      "assertz((user:qtext(S, Out) :- term_string(G-T, S), once(G), format(string(Out), '~q', [T])))",
      ...HELPERS.map((h) => `assertz((${h}))`),
      `kb_attach('${q(opts.kbDir)}')`,
      `mqi_start([unix_domain_socket('${q(s.socketPath)}'), password('${s.password}'), run_server_on_thread(false), write_connection_values(false)])`
    ].join(", ");
    s.proc = spawn2(opts.swipl, ["-g", goal, "--quiet", "-t", "halt"], { stdio: ["ignore", "pipe", "pipe"] });
    s.proc.stderr.on("data", (d) => {
      s.stderr += d.toString();
    });
    s.proc.stdout.resume();
    const t0 = Date.now();
    for (;; ) {
      try {
        const c = await MqiConn.connect(s.socketPath, s.password);
        await c.close();
        break;
      } catch {
        if (Date.now() - t0 > 120000)
          throw new Error(`MQI server did not start: ${s.stderr}`);
        await new Promise((r) => setTimeout(r, 50));
      }
    }
    return s;
  }
  async stop() {
    this.proc.kill("SIGTERM");
  }
}

// spike/mqi/bench.ts
import path8 from "node:path";
var SWIPL = process.env.KIBI_SWIPL;
var ROOT = path8.resolve(import.meta.dirname, "../..");
var KBPL = path8.join(ROOT, "packages/core/src/kb.pl");
var CHECKS = path8.join(ROOT, "packages/core/src/checks.pl");
var DIR_A = process.env.KB_A;
var DIR_B = process.env.KB_B;
var ROUNDS = Number(process.env.ROUNDS ?? 7);
var WORDS = ["prolog", "process", "engine", "requirement", "scenario", "test", "symbol", "graph", "memo", "query", "search", "timeout", "windows", "stderr", "branch", "manifest", "telemetry", "schema", "derived", "check"];
var sq = (w) => w.replace(/'/g, "\\'");
var searchBody = (w) => `kb_search_entities(none, '${sq(w)}', 20, 0, Rows, Count)`;
var searchMqi = (w) => `qtext(${pstr(`${searchBody(w)}-(Rows-Count)`)}, Out)`;
var stats = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
  return { med: +m.toFixed(2), min: +s[0].toFixed(2), max: +s[s.length - 1].toFixed(2), n: s.length };
};
var t = async (f) => {
  const a = performance.now();
  await f();
  return performance.now() - a;
};
var out = {};
var log = (k, v) => {
  out[k] = v;
  console.error(k, JSON.stringify(v));
};
var pp = new PrologProcess({ swiplPath: SWIPL, timeout: 300000, oneShot: false, maxOutputBytes: 256 * 1024 * 1024, saveAfterWrites: false });
await pp.start();
var inv = () => pp.invalidateCache();
var ppq = async (g) => {
  inv();
  const r = await pp.query(g);
  if (!r.success)
    throw new Error(`PP fail: ${r.error}`);
  return r;
};
await ppq(`kb_attach('${DIR_A}')`);
for (const h of HELPERS)
  await ppq(`assertz((${h}))`);
var srv = await MqiServer.start({ swipl: SWIPL, kbPl: KBPL, kbDir: DIR_B });
var conns = [];
for (let i = 0;i < 8; i++)
  conns.push(await MqiConn.connect(srv.socketPath, srv.password));
await conns[0].run(`use_module('${CHECKS}')`);
var chain = Promise.resolve();
var ppSerial = (f) => {
  const p = chain.then(f);
  chain = p.catch(() => {});
  return p;
};
await ppq(`use_module('${CHECKS}')`);
await ppq(searchBody("warm"));
await conns[0].runText(searchMqi("warm"));
var aPP = [];
var aMQ = [];
var N = 200;
for (let r = 0;r < ROUNDS; r++) {
  let d = await t(async () => {
    for (let i = 0;i < N; i++)
      await ppq("X = 1");
  });
  aPP.push(d / N);
  d = await t(async () => {
    for (let i = 0;i < N; i++)
      await conns[0].run("X = 1");
  });
  aMQ.push(d / N);
}
log("a_trivial_ms_per_query", { PrologProcess: stats(aPP), MQI: stats(aMQ) });
var bPP = [];
var bMQ = [];
var bPPw = [];
var bMQw = [];
for (let r = 0;r < ROUNDS; r++) {
  let ms = [];
  for (let i = 0;i < 6; i++)
    ms.push(await t(() => ppq(searchBody(WORDS[(r * 6 + i) % WORDS.length]))));
  bPP.push(stats(ms).med);
  ms = [];
  for (let i = 0;i < 6; i++)
    ms.push(await t(() => conns[0].runText(searchMqi(WORDS[(r * 6 + i) % WORDS.length]))));
  bMQ.push(stats(ms).med);
  ms = [];
  for (let i = 0;i < 6; i++)
    ms.push(await t(() => ppq(searchBody("query"))));
  bPPw.push(stats(ms).med);
  ms = [];
  for (let i = 0;i < 6; i++)
    ms.push(await t(() => conns[0].runText(searchMqi("query"))));
  bMQw.push(stats(ms).med);
}
log("b_search_single_ms", { PP_distinctword: stats(bPP), MQI_distinctword: stats(bMQ), PP_sameword: stats(bPPw), MQI_sameword: stats(bMQw) });
var cres = {};
for (const n of [4, 8]) {
  const pS = [], mS = [], mSer = [];
  for (let r = 0;r < ROUNDS; r++) {
    const ws = Array.from({ length: n }, (_, i) => WORDS[(r * n + i) % WORDS.length]);
    pS.push(await t(() => Promise.all(ws.map((w) => ppSerial(() => ppq(searchBody(w)))))));
    mS.push(await t(() => Promise.all(ws.map((w, i) => conns[i].runText(searchMqi(w))))));
    mSer.push(await t(async () => {
      for (const w of ws)
        await conns[0].runText(searchMqi(w));
    }));
  }
  cres[`n${n}`] = { PP_serialized_wall_ms: stats(pS), MQI_parallel_wall_ms: stats(mS), MQI_one_conn_serial_wall_ms: stats(mSer) };
}
log("c_parallel_wall_ms", cres);
var bigGoalPP = `kb_list_search_candidates(none, 100000, 0, Rows, Count)`;
var bigGoalMQ = `qtext(${pstr(`${bigGoalPP}-(Rows-Count)`)}, Out)`;
var ppBig = await ppq(bigGoalPP);
var mqBig = await conns[0].runText(bigGoalMQ);
log("d_big_sizes_bytes", { listCandidates_PP: String(ppBig.bindings.Rows).length, listCandidates_MQI: mqBig.length });
var dPP = [];
var dMQ = [];
var eP = [];
var eM = [];
for (let r = 0;r < ROUNDS; r++) {
  dPP.push(await t(() => ppq(bigGoalPP)));
  dMQ.push(await t(() => conns[0].runText(bigGoalMQ)));
}
log("d_list_candidates_ms", { PP: stats(dPP), MQI: stats(dMQ) });
{
  const g = `big_len(Len)`;
  const gm = `big_len(Out)`;
  const x = [], y = [];
  for (let r = 0;r < ROUNDS; r++) {
    x.push(await t(() => ppq(g)));
    y.push(await t(() => conns[0].runText(gm.replace("Out", "Len").replace("Len", "Out"))));
  }
  log("d_list_candidates_compute_only_ms (no big answer shipped)", { PP: stats(x), MQI: stats(y) });
}
var ppChk;
var mqChk = "";
ppChk = await ppq(`checks:check_all_json_transport(none, false, Transport, JsonString)`);
mqChk = await conns[0].runText(`check_text(Out)`);
log("d_check_all_sizes_bytes", { PP: String(ppChk.bindings.JsonString).length, MQI: mqChk.length });
for (let r = 0;r < Math.min(ROUNDS, 5); r++) {
  eP.push(await t(() => ppq(`checks:check_all_json_transport(none, false, Transport, JsonString)`)));
  eM.push(await t(() => conns[0].runText(`check_text(Out)`)));
}
log("d_check_all_ms", { PP: stats(eP), MQI: stats(eM) });
var ref = new Map;
var kinds = [
  ...WORDS.slice(0, 12).map((w) => [`s:${w}`, searchMqi(w)]),
  ["list", bigGoalMQ],
  ["check", `check_text(Out)`]
];
for (const [k, g] of kinds)
  ref.set(k, await conns[0].runText(g));
var mismatches = 0;
var errors = 0;
var total = 0;
var errMsgs = new Set;
var ITER = Number(process.env.STRESS ?? 15);
for (let it = 0;it < ITER; it++) {
  const batch = Array.from({ length: 8 }, (_, i) => kinds[(it * 3 + i * 5) % kinds.length]);
  await Promise.all(batch.map(async ([k, g], i) => {
    total++;
    try {
      const o = await conns[i].runText(g);
      if (o !== ref.get(k))
        mismatches++;
    } catch (e) {
      errors++;
      errMsgs.add(String(e.message).slice(0, 300));
    }
  }));
}
log("e_parallel_correctness", { total, mismatches, errors, errMsgs: [...errMsgs] });
var eq = 0;
var neq = 0;
for (const w of WORDS.slice(0, 8)) {
  const a = await ppq(searchBody(w));
  const b = await conns[0].runText(searchMqi(w));
  `${a.bindings.Rows}`.length > 0 && b.startsWith(String(a.bindings.Rows).replace(/\s+$/, "").slice(0, 200)) ? eq++ : neq++;
}
log("e_pp_vs_mqi_prefix_equal", { eq, neq });
log("stray_bytes_total", conns.reduce((a, c) => a + c.strayBytes, 0));
log("server_stderr", srv.stderr.slice(0, 1000));
for (const c of conns)
  await c.close();
await srv.stop();
await pp.terminate?.();
(await import("node:fs")).writeFileSync(process.env.OUT ?? "/dev/null", JSON.stringify(out, null, 2));
process.exit(0);
