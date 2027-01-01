import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { type StillRestedOn, stillRestedOn } from "./assumption-text.js";
import { openWorkspaceContradictions } from "./code-contradictions.js";
import {
  type CodeChangedAfter,
  type CodeHistory,
  type LinkedCode,
  codeChangedAfterRecord,
  codeHistoryBeforeRecord,
  contradictedCodeNote,
  readRequirementDocument,
} from "./code-drift.js";
import {
  requirementIdFromDocument,
  resolveRequirementDocumentPath,
} from "./firm-edit-review.js";
import {
  type EarlierReason,
  MAX_EARLIER_REASONS,
  recordedReasonText,
} from "./reason-text.js";

/**
 * File-keyed view of the Kibi symbol manifest, built for hook latency.
 *
 * Hooks run before every read and edit, so they cannot afford a KB query
 * (a CLI round trip costs seconds) or a full YAML parse of a large manifest.
 * This module line-scans `.kb/symbols.yaml` and `.kb/symbol-coordinates.yaml`
 * once, keeps only symbols that carry relationships, and caches the result as
 * JSON keyed by both files' size and mtime. Every later hook pays one stat per
 * file plus a JSON parse.
 *
 * The scanner understands the subset the Kibi writer emits (block mappings and
 * sequences, quoted scalars, no line folding), flow collections wherever a
 * value starts with `[` or `{` (hand-authored `links: [REQ-001]`, typed
 * `relationships: [{type: implements, target: REQ-1}]`), and a whole manifest
 * written as one flow sequence: kibi-cli before 2.18.0 appended to the
 * `symbols: []` that `kibi init` writes and kept every symbol on that line.
 * The manifest is a hint for progressive disclosure, not the source of truth:
 * snippets always point at kb_query for the authoritative view.
 */

const SYMBOLS_MANIFEST = ".kb/symbols.yaml";
const SYMBOL_COORDINATES = ".kb/symbol-coordinates.yaml";
const INDEX_FORMAT = "kibi-agent-core.knowledge-index.v2";
const CACHE_FILE = "knowledge-index.json";

export type KnowledgeIndexOptions = {
  /** Legacy string links mean requirement ownership only in adapters that opt in. */
  legacyLinksAsImplements?: boolean;
  /** Lets multiple adapter indexes coexist in one host-owned cache directory. */
  cacheFileName?: string;
};

export type IndexedSymbol = {
  id: string;
  title: string;
  line?: number;
  endLine?: number;
  implements: string[];
  coveredBy: string[];
  executableFor: string[];
  /** The record's `symbol_role`, when it has one. */
  role?: string;
};

/**
 * What the scanner made of `.kb/symbols.yaml`: `missing` (no file), `empty`
 * (no symbol records, such as the `symbols: []` that `kibi init` writes),
 * `indexed` (records were read) or `unreadable` (the file has content the
 * line scanner could not turn into a single record, so an empty index must
 * not be read as "nothing is linked").
 */
export type ManifestState = "missing" | "empty" | "indexed" | "unreadable";

export type KnowledgeIndex = {
  /** Workspace-relative source file -> symbols with at least one relationship. */
  files: Record<string, IndexedSymbol[]>;
  symbolCount: number;
  manifest: ManifestState;
  /**
   * Workspace-relative source files that `.kb/symbol-coordinates.yaml` binds
   * a symbol to, whether or not the manifest record for it could be indexed.
   */
  coordinateFiles: string[];
  /**
   * Workspace-relative source files that have a manifest record but no
   * symbol with a relationship, so an edit hook can tell "not linked yet"
   * from "the record could not be read".
   */
  unlinkedFiles: string[];
};

type RawRecord = Record<string, unknown>;

/** The members of a flow sequence's inside, quoted members kept whole. */
function flowMembers(inside: string): string[] {
  return (inside.match(/"(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^,]+/g) ?? [])
    .map((member) => unquote(member.trim()))
    .filter((member) => member !== "");
}

function unquote(raw: string): string {
  const value = raw.trim();
  if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
    try {
      return JSON.parse(value) as string;
    } catch {
      return value.slice(1, -1);
    }
  }
  if (value.startsWith("'") && value.endsWith("'") && value.length >= 2) {
    return value.slice(1, -1).replaceAll("''", "'");
  }
  // Plain scalars may carry a trailing comment.
  return value.replace(/\s#[\s\S]*/, "").trimEnd();
}

/**
 * Minimal YAML flow-collection reader: `[a, "b", {k: v}]` and `{k: v}` with
 * nesting, quoted or plain scalars and `#` comments. It is only ever handed
 * text whose character at `start` is `[` or `{`, and it reports where the
 * collection ended so a caller can tell a balanced value from one that
 * continues on later lines.
 */
type FlowParse = { value: unknown; end: number } | undefined;

/** Whitespace and `#` comments between flow tokens. */
const FLOW_BLANK = /(?:[ \t\n\r]|#[^\n]*)*/y;
/** A double-quoted scalar; a backslash escapes the next character. */
const DOUBLE_QUOTED = /"(?:[^"\\]|\\[\s\S])*"/y;
/** A single-quoted scalar; `''` is an escaped quote. */
const SINGLE_QUOTED = /'(?:[^']|'')*'/y;

function parseFlow(text: string, start = 0): FlowParse {
  let pos = start;

  const skip = () => {
    FLOW_BLANK.lastIndex = pos;
    FLOW_BLANK.test(text);
    pos = FLOW_BLANK.lastIndex;
  };

  const scalar = (stops: string): string => {
    const quote = text.charAt(pos);
    if (quote === '"' || quote === "'") {
      const pattern = quote === '"' ? DOUBLE_QUOTED : SINGLE_QUOTED;
      pattern.lastIndex = pos;
      // An unterminated quote has no match, and indexing null throws, which
      // fails the whole parse.
      const raw = (pattern.exec(text) as RegExpExecArray)[0];
      pos = pattern.lastIndex;
      return unquote(raw);
    }
    let cursor = pos;
    for (;;) {
      const char = text.charAt(cursor);
      // `includes("")` holds, so the end of the text stops the scan too.
      if (
        (stops.includes(char) && char !== ":") ||
        char === "\n" ||
        char === "\r"
      )
        break;
      // A plain mapping key ends at the first `: ` (or `:` before a stop).
      // A key whose colon ends the text never parses, whichever way it ends.
      if (
        stops.includes(":") &&
        char === ":" &&
        /[\s,\]}]/.test(text.charAt(cursor + 1))
      )
        break;
      // `skip` consumed any comment before the scalar, so `#` is never first.
      if (char === "#" && /\s/.test(text.charAt(cursor - 1))) break;
      cursor += 1;
    }
    const raw = text.slice(pos, cursor).trim();
    pos = cursor;
    return raw;
  };

  // Every caller skips blanks first. At the end of the text an item or key
  // reads as an empty scalar and the separator check after it fails.
  const value = (): unknown => {
    const open = text.charAt(pos);
    if (open === "[") {
      pos += 1;
      const items: unknown[] = [];
      for (;;) {
        skip();
        if (text.charAt(pos) === "]") {
          pos += 1;
          return items;
        }
        items.push(value());
        skip();
        if (text.charAt(pos) === ",") pos += 1;
        else if (text.charAt(pos) !== "]") throw new SyntaxError();
      }
    }
    if (open === "{") {
      pos += 1;
      const record: RawRecord = {};
      for (;;) {
        skip();
        if (text.charAt(pos) === "}") {
          pos += 1;
          return record;
        }
        const key = scalar(":,}");
        skip();
        let entry: unknown;
        if (text.charAt(pos) === ":") {
          pos += 1;
          skip();
          entry =
            text.charAt(pos) === "," || text.charAt(pos) === "}"
              ? undefined
              : value();
        }
        if (key.length > 0) record[key] = entry;
        skip();
        if (text.charAt(pos) === ",") pos += 1;
        else if (text.charAt(pos) !== "}") throw new SyntaxError();
      }
    }
    return scalar(",]}");
  };

  try {
    const parsed = value();
    return { value: parsed, end: pos };
  } catch {
    // Malformed or unterminated: not a flow value.
  }
  return undefined;
}

/** True when `raw` opens a flow collection the rest of the line does not close. */
function opensFlow(raw: string): boolean {
  // Callers pass regex captures that never start with whitespace.
  return raw.startsWith("[") || raw.startsWith("{");
}

const keyValue = /^([A-Za-z0-9_"'-][^:]*?):(?:\s+(.*))?$/;

/** The flow value `raw` holds, or undefined when it is not a complete one. */
function completeFlowValue(raw: string): FlowParse {
  if (!opensFlow(raw)) return undefined;
  const parsed = parseFlow(raw);
  if (parsed === undefined) return undefined;
  const rest = raw.slice(parsed.end).trim();
  // `[WIP] fix rounding` is a plain scalar that merely starts with `[`.
  return rest.length === 0 || rest.startsWith("#") ? parsed : undefined;
}

function parseScalarOrFlow(raw: string | undefined): unknown {
  // `raw` follows `:\s+`, so it is never whitespace alone.
  if (!raw) return undefined;
  return completeFlowValue(raw)?.value ?? unquote(raw);
}

/**
 * Scan the symbols manifest into raw records. Accepts both the canonical
 * `symbols:` mapping and a bare top-level sequence.
 */
export function scanSymbolsManifest(text: string): RawRecord[] {
  return scanRecordSequence(text, "symbols");
}

function unbalancedFlow(raw: string): boolean {
  return opensFlow(raw) && parseFlow(raw) === undefined;
}

/** Records of a manifest whose `<sectionKey>:` value (or whole root) is a flow sequence. */
function flowRecords(text: string, start: number): RawRecord[] | undefined {
  const parsed = parseFlow(text, start);
  if (!Array.isArray(parsed?.value)) return undefined;
  return parsed.value.filter(
    (item): item is RawRecord =>
      // The flow reader yields strings, arrays and objects, never null.
      typeof item === "object" && !Array.isArray(item),
  );
}

/**
 * Records of a manifest whose `<sectionKey>:` value (or whole root) is a flow
 * sequence, possibly spanning several lines; undefined when the section is
 * block-style or absent.
 */
function scanFlowSection(
  text: string,
  sectionKey: string,
): RawRecord[] | undefined {
  // Section keys are fixed identifiers with no regex metacharacters. The
  // pattern is anchored to the raw line, so an indented key never matches.
  const header = new RegExp(`^${sectionKey}:[ \\t]*(\\[)?`);
  let offset = 0;
  let first = true;
  let afterHeader = false;
  // Keep the separators so offsets stay exact for CRLF files.
  for (const piece of text.split(/(\r?\n)/)) {
    const content = piece.trim();
    if (content.length > 0 && !content.startsWith("#")) {
      const bracket = offset + piece.indexOf("[");
      // A root sequence opens on the first meaningful line; `symbols:` with
      // its value on a later line is flow only when that line opens it.
      if ((first || afterHeader) && content.startsWith("["))
        return flowRecords(text, bracket);
      if (afterHeader) return undefined;
      first = false;
      const match = header.exec(piece);
      if (match) {
        if (match[1] !== undefined) return flowRecords(text, bracket);
        afterHeader = true;
      }
    }
    offset += piece.length;
  }
  return undefined;
}

/**
 * Scan the block sequence under top-level `sectionKey` (or a bare root
 * sequence) into raw records.
 */
function scanRecordSequence(text: string, sectionKey: string): RawRecord[] {
  const flowSection = scanFlowSection(text, sectionKey);
  if (flowSection !== undefined) return flowSection;
  const records: RawRecord[] = [];
  // The open record, the indent of its dash and the indent of its own keys.
  let item:
    | { record: RawRecord; indent: number; keyIndent: number }
    | undefined;
  let listKey: string | undefined;
  let listItem: RawRecord | undefined;
  // Records are the `<sectionKey>:` sequence or a bare root sequence;
  // sequences under any other top-level key are ignored.
  let otherSection = false;

  // A flow value (`relationships: [` …) that the writer wrapped over several
  // lines is collected until its brackets balance, then parsed as one value.
  let pendingFlow:
    | {
        target: RawRecord;
        key: string;
        first: string;
        text: string;
        recordIndent: number;
      }
    | undefined;

  /**
   * Set `target[key]` from the scalar or flow text `raw`, or start collecting
   * a wrapped flow value. True when there is no value, so a list may follow.
   */
  const assign = (
    target: RawRecord,
    key: string,
    raw: string | undefined,
    recordIndent: number,
  ): boolean => {
    if (raw !== undefined && unbalancedFlow(raw)) {
      pendingFlow = { target, key, first: raw, text: raw, recordIndent };
      return false;
    }
    const value = parseScalarOrFlow(raw);
    if (value === undefined) return true;
    target[key] = value;
    return false;
  };

  for (const rawLine of text.split(/\r?\n/)) {
    const content = rawLine.trim();
    if (content.length === 0 || content.startsWith("#")) continue;
    const indent = rawLine.length - rawLine.trimStart().length;
    const dash = /^(\s*)-(\s+)(.*)$/.exec(rawLine);
    if (pendingFlow !== undefined) {
      if (indent > pendingFlow.recordIndent) {
        pendingFlow.text += `\n${content}`;
        const parsed = parseFlow(pendingFlow.text);
        if (parsed === undefined) continue;
        pendingFlow.target[pendingFlow.key] = parsed.value;
        pendingFlow = undefined;
        continue;
      }
      // The next record or section started before the brackets balanced:
      // keep the opening line as a plain scalar and read on.
      pendingFlow.target[pendingFlow.key] = unquote(pendingFlow.first);
      pendingFlow = undefined;
    }

    if (indent === 0 && !dash) {
      const pair = keyValue.exec(content);
      otherSection = pair === null || unquote(pair[1] as string) !== sectionKey;
      item = undefined;
      continue;
    }
    if (otherSection) continue;

    if (dash && (item === undefined || indent === item.indent)) {
      const rest = dash[3] as string;
      item = { record: {}, indent, keyIndent: rawLine.length - rest.length };
      records.push(item.record);
      listKey = undefined;
      listItem = undefined;
      const pair = keyValue.exec(rest);
      if (pair !== null) {
        const key = unquote(pair[1] as string);
        if (assign(item.record, key, pair[2], indent)) listKey = key;
      }
      continue;
    }

    if (item === undefined || indent <= item.indent) continue;

    if (dash) {
      if (listKey === undefined) continue;
      const list = Array.isArray(item.record[listKey])
        ? (item.record[listKey] as unknown[])
        : [];
      item.record[listKey] = list;
      const rest = dash[3] as string;
      const flowItem = completeFlowValue(rest);
      listItem = undefined;
      if (flowItem !== undefined) {
        // `- { type: implements, target: REQ-1 }`
        list.push(flowItem.value);
        continue;
      }
      const pair = keyValue.exec(rest);
      if (pair?.[2] !== undefined) {
        listItem = { [unquote(pair[1] as string)]: parseScalarOrFlow(pair[2]) };
        list.push(listItem);
      } else {
        list.push(unquote(rest));
      }
      continue;
    }

    const pair = keyValue.exec(content);
    if (pair === null) continue;
    const key = unquote(pair[1] as string);
    if (indent === item.keyIndent) {
      listItem = undefined;
      listKey = assign(item.record, key, pair[2], item.indent)
        ? key
        : undefined;
    } else if (listItem !== undefined) {
      assign(listItem, key, pair[2], item.indent);
    }
  }

  return records;
}

export type Coordinates = Record<
  string,
  { line?: number; endLine?: number; sourceFile?: string }
>;

/** Scan `coordinates:` -> `<symbol id>:` -> `sourceLine` / `sourceEndLine` / `sourceFile`. */
export function scanSymbolCoordinates(text: string): Coordinates {
  const coordinates: Coordinates = {};
  let inCoordinates = false;
  // The open symbol id's indent and the entry its fields fill.
  let current: { indent: number; entry: Coordinates[string] } | undefined;

  for (const rawLine of text.split(/\r?\n/)) {
    // Blank and comment lines hold no `key:` pair.
    const pair = keyValue.exec(rawLine.trim());
    if (pair === null) continue;
    const indent = rawLine.length - rawLine.trimStart().length;
    const key = unquote(pair[1] as string);

    if (indent === 0) {
      inCoordinates = key === "coordinates";
      current = undefined;
      continue;
    }
    if (!inCoordinates) continue;

    // Lines shallower than the open id are neither ids nor its fields.
    if (current !== undefined && indent < current.indent) continue;
    if (current === undefined || indent === current.indent) {
      coordinates[key] ??= {};
      current = { indent, entry: coordinates[key] };
      continue;
    }
    if (pair[2] === undefined) continue;

    const value = unquote(pair[2]);
    if (key === "sourceFile") {
      const sourceFile = normalizeSourceFile(value);
      if (sourceFile.length > 0) current.entry.sourceFile = sourceFile;
      continue;
    }
    const numeric = Number.parseInt(value, 10);
    if (!Number.isFinite(numeric)) continue;
    if (key === "sourceLine") current.entry.line = numeric;
    if (key === "sourceEndLine") current.entry.endLine = numeric;
  }

  return coordinates;
}

function toPositiveInt(value: unknown): number | undefined {
  const parsed =
    typeof value === "number" ? value : Number.parseInt(String(value), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function pushUnique(list: string[], value: string): void {
  if (!list.includes(value)) list.push(value);
}

function normalizeSourceFile(value: string): string {
  return value.replaceAll("\\", "/").replace(/^\.\//, "");
}

/**
 * Manifest state for a scan result: `unreadable` when the file holds content
 * beyond comments and an empty `symbols` value yet yielded no record.
 */
export function manifestStateOf(
  text: string | undefined,
  recordCount: number,
): ManifestState {
  if (text === undefined) return "missing";
  if (recordCount > 0) return "indexed";
  const meaningful = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"))
    .filter((line) => !/^symbols:\s*(\[\s*\])?$/.test(line))
    .filter((line) => line !== "[]")
    // Document markers and a version stamp do not make a manifest unreadable.
    .filter((line) => !/^(?:---|\.\.\.|%\S.*|version:\s*\S+)$/.test(line));
  return meaningful.length === 0 ? "empty" : "unreadable";
}

/** Collapse raw manifest records and coordinates into the file-keyed index. */
export function buildKnowledgeIndex(
  records: readonly RawRecord[],
  coordinates: Coordinates = {},
  options: KnowledgeIndexOptions = {},
  manifest: ManifestState = records.length > 0 ? "indexed" : "empty",
): KnowledgeIndex {
  // Keyed by source paths, a file named `constructor` among them.
  const files: Record<string, IndexedSymbol[]> = Object.create(null);
  let symbolCount = 0;
  const recordedFiles = new Set<string>();
  const coordinateFiles: string[] = [];
  for (const entry of Object.values(coordinates)) {
    if (entry.sourceFile !== undefined)
      pushUnique(coordinateFiles, entry.sourceFile);
  }
  coordinateFiles.sort();

  for (const record of records) {
    const id = typeof record.id === "string" ? record.id : undefined;
    const sourceFile =
      typeof record.sourceFile === "string"
        ? normalizeSourceFile(record.sourceFile)
        : undefined;
    if (!id || !sourceFile) continue;
    symbolCount += 1;
    recordedFiles.add(sourceFile);

    const symbol: IndexedSymbol = {
      id,
      title: typeof record.title === "string" ? record.title : id,
      implements: [],
      coveredBy: [],
      executableFor: [],
      ...(typeof record.symbol_role === "string"
        ? { role: record.symbol_role }
        : {}),
    };

    // Any other type, string or not, relates nothing.
    const relate = (type: unknown, target: string) => {
      if (type === "implements") pushUnique(symbol.implements, target);
      else if (type === "covered_by") pushUnique(symbol.coveredBy, target);
      else if (type === "executable_for")
        pushUnique(symbol.executableFor, target);
    };
    // Reading a field of a primitive yields undefined; only null and
    // undefined need replacing before fields are read.
    const relateTyped = (relation: unknown) => {
      const typed = (relation ?? {}) as RawRecord;
      if (typeof typed.target === "string") relate(typed.type, typed.target);
    };

    if (options.legacyLinksAsImplements !== false) {
      let links: unknown[] = [];
      if (typeof record.links === "string") links = [record.links];
      else if (Array.isArray(record.links)) links = record.links;
      for (const link of links) {
        if (typeof link === "string") relate("implements", link);
        else relateTyped(link);
      }
    }
    if (Array.isArray(record.relationships))
      for (const relation of record.relationships) relateTyped(relation);

    if (
      symbol.implements.length +
        symbol.coveredBy.length +
        symbol.executableFor.length ===
      0
    ) {
      continue;
    }

    const line =
      toPositiveInt(record.sourceLine) ?? coordinates[id]?.line ?? undefined;
    const endLine =
      toPositiveInt(record.sourceEndLine) ??
      coordinates[id]?.endLine ??
      undefined;
    if (line !== undefined) symbol.line = line;
    if (endLine !== undefined) symbol.endLine = endLine;

    const bucket = files[sourceFile] ?? [];
    bucket.push(symbol);
    files[sourceFile] = bucket;
  }

  const unlinkedFiles = [...recordedFiles]
    .filter((file) => files[file] === undefined)
    .sort();
  return { files, symbolCount, manifest, coordinateFiles, unlinkedFiles };
}

function fileSignature(filePath: string): string {
  try {
    const stats = fs.statSync(filePath);
    return `${stats.size}:${stats.mtimeMs}`;
  } catch {
    return "missing";
  }
}

function readText(filePath: string): string | undefined {
  try {
    return fs.readFileSync(filePath, "utf8");
  } catch {
    // Missing or unreadable.
  }
  return undefined;
}

function writeCacheAtomically(cachePath: string, payload: string): void {
  try {
    fs.mkdirSync(path.dirname(cachePath), { recursive: true });
    const temporary = `${cachePath}.${process.pid}.${randomUUID()}.tmp`;
    fs.writeFileSync(temporary, payload);
    fs.renameSync(temporary, cachePath);
  } catch {
    // The cache is an optimization; a failed write only costs the next hook a rescan.
  }
}

function readCachedIndex(
  cachePath: string,
  signature: string,
): KnowledgeIndex | undefined {
  try {
    // A missing cache throws here as a corrupt one throws in the parse.
    const parsed = JSON.parse(String(fs.readFileSync(cachePath))) as {
      signature?: string;
      index?: KnowledgeIndex;
    };
    if (parsed.signature === signature && parsed.index) {
      // Parsed JSON inherits keys a file path can name. A damaged cache
      // without files stays as it is, for its reader to refuse.
      const files =
        parsed.index.files &&
        Object.assign(Object.create(null), parsed.index.files);
      return { ...parsed.index, files };
    }
  } catch {
    // Missing or corrupt cache: rebuild.
  }
  return undefined;
}

function scanKnowledgeIndex(
  symbolsPath: string,
  coordinatesPath: string,
  options: KnowledgeIndexOptions,
): KnowledgeIndex {
  const symbolsText = readText(symbolsPath);
  const coordinatesText = readText(coordinatesPath);
  // rationale: without a manifest the state is `missing` whatever the record
  // count, and a placeholder record that is not an object is skipped.
  // Stryker disable ArrayDeclaration
  const records =
    symbolsText === undefined ? [] : scanSymbolsManifest(symbolsText);
  // Stryker restore ArrayDeclaration
  return buildKnowledgeIndex(
    records,
    coordinatesText === undefined ? {} : scanSymbolCoordinates(coordinatesText),
    options,
    manifestStateOf(symbolsText, records.length),
  );
}

/**
 * Load the index for a workspace, reusing the cache in `cacheDir` while both
 * manifests keep their size and mtime.
 */
export function loadKnowledgeIndex(
  workspaceRoot: string,
  cacheDir?: string,
  options: KnowledgeIndexOptions = {},
): KnowledgeIndex {
  const symbolsPath = path.join(workspaceRoot, SYMBOLS_MANIFEST);
  const coordinatesPath = path.join(workspaceRoot, SYMBOL_COORDINATES);
  if (!cacheDir)
    return scanKnowledgeIndex(symbolsPath, coordinatesPath, options);

  const legacyMode =
    options.legacyLinksAsImplements === false ? "typed" : "legacy";
  const signature = `${INDEX_FORMAT}|${legacyMode}|${fileSignature(symbolsPath)}|${fileSignature(coordinatesPath)}`;
  const cachePath = path.join(cacheDir, options.cacheFileName ?? CACHE_FILE);
  const cached = readCachedIndex(cachePath, signature);
  if (cached !== undefined) return cached;

  const index = scanKnowledgeIndex(symbolsPath, coordinatesPath, options);
  writeCacheAtomically(cachePath, JSON.stringify({ signature, index }));
  return index;
}

const ENTITY_LANES: readonly [prefix: string, lane: string][] = [
  ["REQ-", "requirements"],
  ["SCEN-", "scenarios"],
  ["TEST-", "tests"],
  ["ADR-", "adr"],
  ["FACT-", "facts"],
  ["FLAG-", "flags"],
  ["EVT-", "events"],
];

const SAFE_ENTITY_ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

export type EntityLink = { type: string; target: string };

export type EntitySummary = {
  id: string;
  title?: string;
  status?: string;
  /**
   * Requirement or ADR firmness: as authored, else what the origin implies
   * (`default` when an agent wrote it, `firm` otherwise). Absent when the
   * front matter could not be read whole.
   */
  firmness?: string;
  /**
   * Frontmatter `links` (plain string entries read as `relates_to`) merged
   * with canonical relationship-shard records whose `from` is this entity.
   */
  links?: EntityLink[];
  /** Requirement prose: `semantic_text`, else the body's first paragraph. */
  statement?: string;
  /**
   * A requirement's recorded reason (see EntityReason). Absent for other
   * entities and when the document could not be read whole.
   */
  why?: EntityReason;
  /**
   * What a requirement rests on (`rests_on`), in the stater's words. Absent
   * when it records none.
   */
  restsOn?: string[];
  /** The claim a fact models, from its typed front matter fields. */
  claim?: FactClaim;
  /**
   * The current requirement that supersedes this closed requirement, so it
   * no longer guards its code.
   */
  supersededBy?: string;
  /**
   * For a current requirement that supersedes closed ones: what each of them
   * rested on that this one's `rests_on` does not hold.
   */
  stillRestedOn?: StillRestedOn[];
  /**
   * For a current requirement that supersedes others: the reason each of them
   * recorded, so a replaced reason is not lost; an entry without `reason`
   * records none.
   */
  earlierReasons?: EarlierReason[];
  /**
   * A current firm requirement the agent recorded the code as contradicting
   * (see `openWorkspaceContradictions`): the first open contradiction's
   * symbol, file and note. The requirement is in doubt until the person
   * says which holds.
   */
  contradicted?: {
    symbol: string;
    sourceFile: string;
    note: string;
    /** What the agent asks the person, when it recorded a question. */
    conflictQuestion?: string;
    /** ` (current behaviour from <commit> "<subject>")`, when Git can say. */
    madeBy?: string;
  };
  /**
   * A current firm requirement whose implementing code has a behaviour
   * change in Git after the change it records (see `code-drift`): it may be
   * stale. Absent when it is already recorded as contradicted.
   */
  codeChanged?: CodeChangedAfter;
};

/** The last index `linkedCodeOf` built, by manifest and coordinates file state. */
const linkedIndexMemo = new Map<string, KnowledgeIndex>();

/**
 * The index of the workspace's symbol manifest, read once while the manifest
 * and the coordinates keep their size and mtime; undefined without a manifest.
 */
export function workspaceKnowledgeIndex(
  workspaceRoot: string,
): KnowledgeIndex | undefined {
  const manifestPath = path.join(workspaceRoot, SYMBOLS_MANIFEST);
  const coordinatesPath = path.join(workspaceRoot, SYMBOL_COORDINATES);
  const stamp = (file: string) => {
    try {
      const stat = fs.statSync(file);
      return `${stat.mtimeMs}:${stat.size}`;
    } catch {
      return "none";
    }
  };
  const key = `${manifestPath}\0${stamp(manifestPath)}\0${stamp(coordinatesPath)}`;
  let index = linkedIndexMemo.get(key);
  if (index === undefined) {
    let manifest: string;
    try {
      manifest = fs.readFileSync(manifestPath, "utf8");
    } catch {
      return undefined;
    }
    let coordinates: Coordinates = {};
    try {
      coordinates = scanSymbolCoordinates(
        fs.readFileSync(coordinatesPath, "utf8"),
      );
    } catch {
      // Without coordinates the whole file stands for the symbol.
    }
    index = buildKnowledgeIndex(scanSymbolsManifest(manifest), coordinates);
    linkedIndexMemo.clear();
    linkedIndexMemo.set(key, index);
  }
  return index;
}

/** The code of the symbols that implement a requirement, with line ranges when the coordinates know them. */
export function linkedCodeOf(
  workspaceRoot: string,
  requirementId: string,
): LinkedCode[] {
  const index = workspaceKnowledgeIndex(workspaceRoot);
  if (index === undefined) return [];
  const linked: LinkedCode[] = [];
  for (const [sourceFile, symbols] of Object.entries(index.files)) {
    for (const symbol of symbols) {
      if (!symbol.implements.includes(requirementId)) continue;
      linked.push({
        sourceFile,
        ...(symbol.line === undefined ? {} : { line: symbol.line }),
        ...(symbol.endLine === undefined ? {} : { endLine: symbol.endLine }),
      });
    }
  }
  return linked;
}

/**
 * Why a requirement is what it is, as its document records it: the
 * `rationale` field, else a Why, Rationale or Context section (one that says
 * "Reason not stated" holds none; an import's placeholder is not even an
 * answer), else the "Why this changed" section, with
 * lines that only note a split or supersede skipped, as at most MAX_REASON_CHARS characters of plain prose. `by` and `on`
 * say who it came from and when, read from the origin: the approver
 * (`approved_by`), else the origin's kind (`human`, `agent` or `import`),
 * and the date the origin was recorded; a migration origin names neither.
 * `recorded: false` means none of them holds a reason.
 */
export type EntityReason =
  | {
      recorded: true;
      text: string;
      from: "rationale" | "why_this_changed" | "section";
      by?: string;
      on?: string;
      /**
       * The sentence that states the purpose, taken from the whole reason
       * before it is cut to `text`; present only when `text` would not
       * give it (a long backstory first).
       */
      purpose?: string;
    }
  | {
      recorded: false;
      /**
       * The document says "Reason not stated" as the person's answer: they
       * gave no reason, and that is on record. Absent when it says nothing
       * about why, and when an import wrote the placeholder without citing
       * the person's words (`approval_ref`): nobody was asked.
       */
      gaveNone?: true;
    };

/** Characters of a recorded reason a summary keeps. */
export const MAX_REASON_CHARS = 280;

/** Bytes of a requirement document read for its summary and reason. */
const REQUIREMENT_READ_BYTES = 65536;
/** Bytes of any other entity's document read for its summary. */
const ENTITY_READ_BYTES = 8192;

/** A fact's typed fields, as authored; absent fields are left out. */
export type FactClaim = {
  factKind?: string;
  subjectKey?: string;
  propertyKey?: string;
  operator?: string;
  /** `value_set` members, or the one scalar value. */
  values?: string[];
  unit?: string;
  claimText?: string;
};

/** Front matter scalars a summary keeps, by field name. */
const SUMMARY_SCALARS: Readonly<
  Record<string, Exclude<keyof FactClaim, "values"> | "statement" | "rationale">
> = {
  semantic_text: "statement",
  rationale: "rationale",
  fact_kind: "factKind",
  subject_key: "subjectKey",
  property_key: "propertyKey",
  operator: "operator",
  unit: "unit",
  claim_text: "claimText",
};

const SCALAR_VALUE_FIELDS = new Set([
  "value_string",
  "value_int",
  "value_number",
  "value_bool",
]);

/**
 * A front matter scalar starting at `lines[index]` with `raw` after its key:
 * a plain or quoted value with its indented continuation lines, or a block
 * scalar (`>-`, `|`). Returns the value and the last line it used.
 */
function readScalar(
  lines: readonly string[],
  index: number,
  raw: string,
): { value: string; last: number } {
  const block = /^[>|][+-]?$/.test(raw.trim());
  const parts: string[] = block ? [] : [raw.trim()];
  let last = index;
  for (const next of lines.slice(index + 1)) {
    if (next.trim() === "---" || !/^\s+\S/.test(next)) break;
    if (!block && /^\s+-\s/.test(next)) break;
    parts.push(next.trim());
    last += 1;
  }
  // Every part is trimmed and non-empty, so the join needs no trim.
  const joined = parts.join(" ");
  return { value: block ? joined : unquote(joined), last };
}

/** Markdown lines as one line of plain prose: list, quote, link and emphasis marks removed, tables skipped. */
export function plainProse(lines: readonly string[]): string {
  return lines
    .map((line) =>
      line
        .replace(/^\s*(?:[-*+]|\d+[.)])\s/, "")
        .replace(/^\s*>\s?/, "")
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/\*\*|__|`/g, "")
        .trim(),
    )
    .filter((line) => !line.startsWith("|"))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Markdown prose as plain text: the opening whole sentences that fit in
 * `maxChars` characters (with the closing sentence after an ellipsis when
 * the text is cut), or the first sentence clipped with an ellipsis.
 * Undefined when the text holds no prose.
 */
export function proseExcerpt(
  lines: readonly string[],
  maxChars: number,
): string | undefined {
  const prose = plainProse(lines);
  if (!prose) return undefined;
  let excerpt = "";
  const sentences = prose.split(/(?<=[.!?]) /);
  for (const sentence of sentences) {
    const next = `${excerpt} ${sentence}`.trim();
    if (excerpt !== "" && Array.from(next).length > maxChars) break;
    excerpt = next;
  }
  // A reason often ends on what it rests on ("for now", "until"), so a cut
  // keeps the closing sentence after an ellipsis when one opening sentence
  // fits beside it.
  if (excerpt !== prose && sentences.length > 1) {
    const last = sentences[sentences.length - 1] as string;
    let head = "";
    for (const sentence of sentences.slice(0, -1)) {
      const next = `${head} ${sentence}`.trim();
      if (Array.from(`${next} … ${last}`).length > maxChars) break;
      head = next;
    }
    if (head !== "") return `${head} … ${last}`;
  }
  const chars = Array.from(excerpt);
  return chars.length <= maxChars
    ? excerpt
    : `${chars.slice(0, maxChars - 1).join("")}…`;
}

/** Words that say what a rule is for, as opposed to how it came about. */
const PURPOSE_CUES =
  /\b(is there to|exists? to|so that|in order to|the (point|purpose) (is|of)|to (bound|limit|cap|prevent|protect|keep|stop|avoid|ensure))\b/i;

/**
 * The sentence of a reason that states its purpose: the first one that
 * matches a purpose cue, else the first sentence. Undefined for no text.
 */
export function purposeSentence(reason: string): string | undefined {
  const sentences = reason
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.replace(/[.!?]+$/, "").trim())
    .filter((sentence) => sentence !== "");
  return (
    sentences.find((sentence) => PURPOSE_CUES.test(sentence)) ?? sentences[0]
  );
}

/** A section saying the person gave no reason records none. */
const NO_REASON_STATED = /^reason not stated\b/i;

/** Body sections that record a reason, in the order they are tried. */
const REASON_SECTIONS: readonly [RegExp, "why_this_changed" | "section"][] = [
  [/^(?:rationale|why(?! this changed)|context)\b/, "section"],
  [/^why this changed\b/, "why_this_changed"],
];

/**
 * A line that only records how a requirement was split or superseded
 * ("Split from REQ-…", "Superseded by …"): it says where the text came
 * from, not why the rule exists.
 */
const CHANGE_NOTE =
  /^(?:[-*+>]\s*)?(?:split from|superseded by|supersedes|replaces|replaced by)\s/i;

/** Markdown lines without the lines that are only split or supersede notes. */
export function withoutChangeNotes(lines: readonly string[]): string[] {
  return lines.filter((line) => !CHANGE_NOTE.test(line.trim()));
}

/** `reason` with its purpose sentence, read from the whole `lines` before the cut, when `text` would not give it. */
function withPurpose<T extends { text: string }>(
  reason: T,
  lines: readonly string[],
): T & { purpose?: string } {
  const prose = plainProse(lines);
  const purpose = purposeSentence(prose);
  // The first sentence is what `text` already opens with.
  return purpose === undefined ||
    purpose === purposeSentence(reason.text) ||
    purpose === purposeSentence(prose.split(/(?<=[.!?])\s+/)[0] as string)
    ? reason
    : { ...reason, purpose };
}

/**
 * A requirement's recorded reason from its `rationale` field, else the first
 * reason section of its body (fenced code skipped) that holds prose besides
 * split or supersede notes.
 */
function recordedReason(
  rationale: string | undefined,
  body: readonly string[],
):
  | {
      text: string;
      from: "rationale" | "why_this_changed" | "section";
      purpose?: string;
    }
  | { none: true }
  | undefined {
  const field = proseExcerpt(
    withoutChangeNotes([rationale ?? ""]),
    MAX_REASON_CHARS,
  );
  // "Reason not stated" in the field is the placeholder `why` writes when the
  // person gave none, not a reason.
  if (field && !NO_REASON_STATED.test(field))
    return withPurpose(
      { text: field, from: "rationale" as const },
      withoutChangeNotes([rationale ?? ""]),
    );
  const gaveNone = Boolean(field && NO_REASON_STATED.test(field));
  // rationale: a placeholder entry in place of the empty list is a string,
  // whose one-character name matches no reason heading.
  // Stryker disable next-line ArrayDeclaration
  const sections: [string, string[]][] = [];
  let current: string[] | undefined;
  let fenced = false;
  for (const line of body) {
    if (/^\s*(```|~~~)/.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    const heading = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading) {
      current = [];
      sections.push([(heading[1] as string).toLowerCase(), current]);
      continue;
    }
    current?.push(line);
  }
  for (const [pattern, from] of REASON_SECTIONS) {
    const found = sections
      .filter(([name]) => pattern.test(name))
      .map(([, content]) => ({
        content: withoutChangeNotes(content),
        text: proseExcerpt(withoutChangeNotes(content), MAX_REASON_CHARS),
      }))
      .find(({ text }) => text !== undefined && !NO_REASON_STATED.test(text));
    if (found)
      return withPurpose({ text: found.text as string, from }, found.content);
  }
  const statesNone = sections.some(
    ([name, content]) =>
      REASON_SECTIONS.some(([pattern]) => pattern.test(name)) &&
      NO_REASON_STATED.test(
        proseExcerpt(withoutChangeNotes(content), MAX_REASON_CHARS) ?? "",
      ),
  );
  return gaveNone || statesNone ? { none: true } : undefined;
}

/** Origin kinds that name who a reason came from. */
const SPEAKING_ORIGINS = new Set(["human", "agent", "import"]);

/** The first prose paragraph of a Markdown body, headings skipped; "" if none. */
function firstParagraph(lines: readonly string[]): string {
  const paragraph: string[] = [];
  for (const line of lines) {
    const text = line.trim();
    if (text === "") {
      if (paragraph.length > 0) break;
      continue;
    }
    if (/^#{1,6}\s/.test(text)) {
      if (paragraph.length > 0) break;
      continue;
    }
    paragraph.push(text);
  }
  return paragraph.join(" ");
}

const MAX_SUMMARY_LINKS = 24;
const RELATIONSHIPS_DIR = ".kb/relationships";

type ShardLinks = { signature: string; byFrom: Map<unknown, EntityLink[]> };

/**
 * Parsed relationship shards keyed by absolute path and revalidated by size
 * and mtime, so one process parses each shard once however many summaries it
 * reads.
 */
const shardCache = new Map<string, ShardLinks>();

/** Shard holding a `from` id's records: first two hex chars of SHA-256(id). */
function shardPathFor(workspaceRoot: string, entityId: string): string {
  const shard = createHash("sha256").update(entityId).digest("hex");
  return path.join(
    workspaceRoot,
    RELATIONSHIPS_DIR,
    `${shard.slice(0, 2)}.yaml`,
  );
}

function shardLinksFrom(workspaceRoot: string, entityId: string): EntityLink[] {
  const shardPath = shardPathFor(workspaceRoot, entityId);
  // A missing shard has the signature `missing` and reads as no records.
  const signature = fileSignature(shardPath);
  let cached = shardCache.get(shardPath);
  if (cached?.signature !== signature) {
    // Keyed by whatever `from` holds: only a string can equal an entity id.
    const byFrom = new Map<unknown, EntityLink[]>();
    const text = readText(shardPath);
    if (text !== undefined) {
      for (const { type, from, to } of scanRecordSequence(
        text,
        "relationships",
      )) {
        if (typeof type !== "string" || typeof to !== "string") continue;
        const list = byFrom.get(from) ?? [];
        list.push({ type, target: to });
        byFrom.set(from, list);
      }
    }
    cached = { signature, byFrom };
    shardCache.set(shardPath, cached);
  }
  return cached.byFrom.get(entityId) ?? [];
}

const RETIRED_STATUS =
  /supersed|deprecat|reject|obsolete|retired|archived|removed/i;

/**
 * True for a status that marks an entity as no longer current policy. The
 * hooks and the commit gate share it, so they agree on which firm
 * requirements still guard their code. `closed` is not retired: a closed
 * requirement is done and still governs, unless a current requirement
 * supersedes it (see `supersedingRequirement`).
 */
export function isRetiredStatus(status: string | undefined): boolean {
  // `String(undefined)` is "undefined", which names no retired status.
  return RETIRED_STATUS.test(String(status));
}

/**
 * Whether a requirement summary is a current firm rule: firm, not retired,
 * and not replaced by a current requirement. The hooks ask before an edit of
 * its code; the commit gate applies the same rule.
 */
export function isCurrentFirmSummary(summary: EntitySummary): boolean {
  return (
    summary.firmness === "firm" &&
    !isRetiredStatus(summary.status) &&
    summary.supersededBy === undefined
  );
}

/**
 * The `supersedes` records of a relationship shard. A shard can be large, so
 * only the block records that mention `supersedes` are parsed; a flow-style
 * shard, or a block record the cut cannot read whole, is parsed in full.
 */
function shardSupersedes(text: string): { from: string; to: string }[] {
  const pick = (records: RawRecord[]) =>
    records.flatMap(({ type, from, to }) =>
      type === "supersedes" &&
      typeof from === "string" &&
      typeof to === "string"
        ? [{ from, to }]
        : [],
    );
  if (!/^relationships:\s*\[/m.test(text)) {
    const blocks = text
      .split(/\n(?=\s*- )/)
      .filter((block) => block.includes("supersedes"));
    const records = scanRecordSequence(
      `relationships:\n${blocks.map((block) => block.replace(/^relationships:\s*\n/, "")).join("\n")}\n`,
      "relationships",
    );
    const found = pick(records);
    if (
      found.length ===
      records.filter((record) => record.type === "supersedes").length
    )
      return found;
  }
  return pick(scanRecordSequence(text, "relationships"));
}

/**
 * Requirement id -> the current requirement that supersedes it, read from
 * the front matter links of every requirement and the relationship-shard
 * records. A retired successor replaces nothing, so it is not listed. Only
 * documents and shards that mention `supersedes` are parsed.
 */
function currentSuccessors(workspaceRoot: string): Map<string, string> {
  const edges: { from: string; to: string }[] = [];
  const list = (dir: string, suffix: string) => {
    try {
      return (
        fs.readdirSync(path.join(workspaceRoot, dir), {
          recursive: true,
        }) as string[]
      )
        .filter((name) => name.endsWith(suffix))
        .sort();
    } catch {
      // A missing directory holds nothing.
    }
    return [];
  };
  for (const name of list(".kb/requirements", ".md")) {
    const text = readText(path.join(workspaceRoot, ".kb/requirements", name));
    if (text === undefined || !text.includes("supersedes")) continue;
    const id = requirementIdFromDocument(text) ?? path.basename(name, ".md");
    // Shard records are read once below, not per document.
    for (const link of readSummaryHead(workspaceRoot, id, false).links ?? [])
      if (link.type === "supersedes") edges.push({ from: id, to: link.target });
  }
  for (const name of list(RELATIONSHIPS_DIR, ".yaml")) {
    const text = readText(path.join(workspaceRoot, RELATIONSHIPS_DIR, name));
    if (text === undefined || !text.includes("supersedes")) continue;
    for (const { from, to } of shardSupersedes(text)) edges.push({ from, to });
  }
  const successors = new Map<string, string>();
  const retired = new Map<string, boolean>();
  for (const { from, to } of edges) {
    if (from === to || successors.has(to) || !from.startsWith("REQ-")) continue;
    if (!retired.has(from))
      retired.set(
        from,
        isRetiredStatus(readSummaryHead(workspaceRoot, from, false).status),
      );
    if (retired.get(from) === false) successors.set(to, from);
  }
  return successors;
}

/**
 * The current requirement that supersedes `requirementId`, or undefined. A
 * replaced requirement must be `closed`, which alone reads as current, so
 * the hooks, the commit gate and the review command all ask this.
 */
export function supersedingRequirement(
  workspaceRoot: string,
  requirementId: string,
): string | undefined {
  return currentSuccessors(workspaceRoot).get(requirementId);
}

/** One frontmatter `links:` entry, collected fully before it is typed. */
type PendingLink = { type?: string; target?: string; bare?: string };

function flushLink(links: EntityLink[], pending: PendingLink | undefined) {
  if (pending?.target !== undefined) {
    links.push({ type: pending.type ?? "relates_to", target: pending.target });
  } else if (pending?.bare !== undefined) {
    links.push({ type: "relates_to", target: pending.bare });
  }
}

/**
 * Read an entity's title, status and outgoing links. Title and status come
 * from the frontmatter head of its canonical authored document
 * (`.kb/<lane>/<ID>.md`); links come from that frontmatter plus the canonical
 * relationship shard (`.kb/relationships/<shard>.yaml`) holding its records.
 */
export function readEntitySummary(
  workspaceRoot: string,
  entityId: string,
  options: { doubt?: boolean; lazyDoubt?: boolean } = {},
): EntitySummary {
  const summary = readSummaryHead(workspaceRoot, entityId);
  // Only a closed requirement can be a replaced one (an open one is flagged
  // by superseded-requirement-open), so only it pays for the scan.
  if (summary.status === "closed" && entityId.startsWith("REQ-")) {
    const successor = supersedingRequirement(workspaceRoot, entityId);
    if (successor !== undefined) summary.supersededBy = successor;
  }
  const closed = predecessorsRestingOn(workspaceRoot, summary);
  const rested = stillRestedOn(summary.restsOn, closed);
  if (rested.length > 0) summary.stillRestedOn = rested;
  const earlier = earlierReasonsOf(workspaceRoot, summary);
  if (earlier.length > 0) summary.earlierReasons = earlier;
  // `doubt: false` skips the Git history and contradiction reads that decide whether a firm requirement is in doubt;
  // `lazyDoubt: true` makes them on the first read of `contradicted` or `codeChanged` (a hook that ranks many
  // requirements and shows a few pays for the shown ones only).
  if (
    options.doubt !== false &&
    entityId.startsWith("REQ-") &&
    isCurrentFirmSummary(summary)
  ) {
    if (options.lazyDoubt) attachDoubt(summary, workspaceRoot, entityId);
    else Object.assign(summary, readDoubt(workspaceRoot, entityId));
  }
  return summary;
}

/** What the Git history and the recorded contradictions say about a current firm requirement: `contradicted`, else `codeChanged`, or neither. */
function readDoubt(
  workspaceRoot: string,
  entityId: string,
): Pick<EntitySummary, "contradicted" | "codeChanged"> {
  const open = openWorkspaceContradictions(workspaceRoot, entityId)[0];
  if (open !== undefined) {
    const madeBy = contradictedCodeNote(workspaceRoot, open);
    return {
      contradicted: {
        symbol: open.symbol,
        sourceFile: open.sourceFile,
        note: open.note,
        ...(open.conflictQuestion
          ? { conflictQuestion: open.conflictQuestion }
          : {}),
        ...(madeBy === "" ? {} : { madeBy }),
      },
    };
  }
  const document = readRequirementDocument(workspaceRoot, entityId);
  const changed =
    document === undefined
      ? undefined
      : codeChangedAfterRecord(
          workspaceRoot,
          entityId,
          document,
          linkedCodeOf(workspaceRoot, entityId),
        );
  return changed === undefined ? {} : { codeChanged: changed };
}

/** The most linked symbols read to find code that predates a record. */
const PREDATING_SYMBOLS = 4;

/**
 * The history of a current firm requirement's implementing code when it got
 * its current behaviour in a commit strictly older than the requirement's
 * record (see `codeHistoryBeforeRecord`): the record was never checked against
 * that code. Undefined for any other requirement, and for one already in
 * doubt, whose doubt names its own commits.
 */
export function codePredatingRecord(
  workspaceRoot: string,
  summary: EntitySummary,
): CodeHistory | undefined {
  // Only a requirement has a requirement document to read below.
  if (
    !isCurrentFirmSummary(summary) ||
    summary.contradicted !== undefined ||
    summary.codeChanged !== undefined
  )
    return undefined;
  const document = readRequirementDocument(workspaceRoot, summary.id);
  if (document === undefined) return undefined;
  for (const code of linkedCodeOf(workspaceRoot, summary.id).slice(
    0,
    PREDATING_SYMBOLS,
  )) {
    const history = codeHistoryBeforeRecord(
      workspaceRoot,
      summary.id,
      document,
      code.sourceFile,
      // A symbol with no stored span is read as its whole file: line 0 is
      // no span.
      [{ line: code.line ?? 0, endLine: code.endLine ?? 0 }],
    );
    if (history !== undefined) return history;
  }
  return undefined;
}

/**
 * Gives a summary its `contradicted` and `codeChanged` as enumerable
 * properties read on first use, so a reader sees what `readDoubt` finds
 * and a summary nothing asks about never pays for it.
 */
function attachDoubt(
  summary: EntitySummary,
  workspaceRoot: string,
  entityId: string,
): void {
  let doubt: ReturnType<typeof readDoubt> | undefined;
  for (const field of ["contradicted", "codeChanged"] as const)
    Object.defineProperty(summary, field, {
      enumerable: true,
      configurable: true,
      get: () => {
        doubt ??= readDoubt(workspaceRoot, entityId);
        return doubt[field];
      },
    });
}

/** Closed requirements a current requirement supersedes, read at most this many. */
const MAX_PREDECESSORS = 4;

/**
 * The closed requirements that a current requirement supersedes and the
 * `rests_on` each records. A requirement that is retired or replaced itself
 * has none.
 */
function predecessorsRestingOn(
  workspaceRoot: string,
  summary: EntitySummary,
): { id: string; restsOn: string[] }[] {
  if (
    !summary.id.startsWith("REQ-") ||
    isRetiredStatus(summary.status) ||
    summary.supersededBy !== undefined
  )
    return [];
  const found: { id: string; restsOn: string[] }[] = [];
  for (const link of summary.links ?? []) {
    if (link.type !== "supersedes" || !link.target.startsWith("REQ-")) continue;
    const old = readSummaryHead(workspaceRoot, link.target, false);
    if (
      (old.status === "closed" || isRetiredStatus(old.status)) &&
      old.restsOn !== undefined
    )
      found.push({ id: old.id, restsOn: old.restsOn });
    if (found.length >= MAX_PREDECESSORS) break;
  }
  return found;
}

/**
 * The reason each requirement a current requirement supersedes recorded, at
 * most {@link MAX_EARLIER_REASONS}; one that records none (or only the
 * import's "Reason not stated") has no `reason`. A requirement that is
 * retired or replaced itself has none.
 */
function earlierReasonsOf(
  workspaceRoot: string,
  summary: EntitySummary,
): EarlierReason[] {
  if (
    !summary.id.startsWith("REQ-") ||
    isRetiredStatus(summary.status) ||
    summary.supersededBy !== undefined
  )
    return [];
  const found: EarlierReason[] = [];
  for (const link of summary.links ?? []) {
    if (link.type !== "supersedes" || !link.target.startsWith("REQ-")) continue;
    const old = readSummaryHead(workspaceRoot, link.target, false);
    const reason = recordedReasonText(
      old.why?.recorded ? old.why.text : undefined,
    );
    found.push({
      id: link.target,
      ...(reason === undefined ? {} : { reason }),
    });
    if (found.length >= MAX_EARLIER_REASONS) break;
  }
  return found;
}

function readSummaryHead(
  workspaceRoot: string,
  entityId: string,
  withShardLinks = true,
): EntitySummary {
  const lane = ENTITY_LANES.find(([prefix]) => entityId.startsWith(prefix));
  if (!lane || !SAFE_ENTITY_ID.test(entityId)) return { id: entityId };

  const requirement = lane[1] === "requirements";
  let head: string;
  // A requirement is read further, so its reason sections are seen.
  let whole: boolean;
  const resolved = requirement
    ? resolveRequirementDocumentPath(workspaceRoot, entityId)
    : undefined;
  const filePath =
    resolved !== undefined
      ? path.join(workspaceRoot, resolved)
      : path.join(workspaceRoot, ".kb", lane[1], `${entityId}.md`);
  try {
    const descriptor = fs.openSync(filePath, "r");
    try {
      const buffer = Buffer.alloc(
        requirement ? REQUIREMENT_READ_BYTES : ENTITY_READ_BYTES,
      );
      const bytes = fs.readSync(descriptor, buffer, 0, buffer.length, 0);
      whole = bytes < buffer.length;
      head = buffer.subarray(0, bytes).toString("utf8");
    } finally {
      fs.closeSync(descriptor);
    }
  } catch {
    return { id: entityId };
  }

  return summaryOfHead(
    workspaceRoot,
    entityId,
    head,
    whole,
    lane,
    withShardLinks,
  );
}

/**
 * Whether a requirement document records why the requirement exists, read
 * from its text as `readEntitySummary` reads the file: `recorded` when a
 * reason is there, `none` when it only says "Reason not stated" as the
 * person's answer (they gave none; an import's placeholder with no
 * `approval_ref` citing their words is no answer), `missing` when it says nothing about why. Undefined when the
 * text is not a requirement document.
 */
export function requirementReasonState(
  requirementId: string,
  documentText: string,
): "recorded" | "none" | "missing" | undefined {
  const why = summaryOfHead(
    "",
    requirementId,
    documentText,
    true,
    ["REQ-", "requirements"],
    false,
  ).why;
  if (why === undefined) return undefined;
  if (why.recorded) return "recorded";
  return why.gaveNone === true ? "none" : "missing";
}

function summaryOfHead(
  workspaceRoot: string,
  entityId: string,
  head: string,
  whole: boolean,
  lane: readonly [prefix: string, lane: string],
  withShardLinks: boolean,
): EntitySummary {
  const requirement = lane[1] === "requirements";
  const lines = head.split(/\r?\n/);
  if ((lines[0] as string).trim() !== "---") return { id: entityId };
  const summary: EntitySummary = { id: entityId };
  const authored: EntityLink[] = [];
  const claim: FactClaim = {};
  const values: string[] = [];
  let inLinks = false;
  let inValueSet = false;
  let inAssumes = false;
  const restsOn: string[] = [];
  let inOrigin = false;
  let originKind: string | undefined;
  const origin: { approved_by?: string; recorded_at?: string } = {};
  let rationale: string | undefined;
  let approvalRef = false;
  let closed = false;
  let bodyStart = lines.length;
  let pending: PendingLink | undefined;
  for (let index = 1; index < lines.length; index += 1) {
    const line = lines[index] as string;
    if (line.trim() === "---") {
      closed = true;
      bodyStart = index + 1;
      break;
    }
    // Patterns ending in a greedy `.*` take the rest of the line.
    const scalar = /^([a-z_]+):\s*(.*)/.exec(line);
    const scalarField = scalar
      ? SUMMARY_SCALARS[scalar[1] as string]
      : undefined;
    if (scalar && scalarField && scalar[2]) {
      const { value, last } = readScalar(lines, index, scalar[2]);
      if (value !== "") {
        if (scalarField === "statement") summary.statement = value;
        else if (scalarField === "rationale") rationale = value;
        else claim[scalarField] = value;
      }
      index = last;
      flushLink(authored, pending);
      pending = undefined;
      inLinks = false;
      inValueSet = false;
      continue;
    }
    if (scalar && SCALAR_VALUE_FIELDS.has(scalar[1] as string) && scalar[2]) {
      values.push(unquote(scalar[2]));
    }
    // A requirement's `approval_ref` quotes the person's words (a reason
    // written after asking them cites it there); a bare key holds none.
    const approval = /^approval_ref:\s*(.*)/.exec(line);
    if (approval) {
      const { value } = readScalar(lines, index, approval[1] as string);
      approvalRef = value !== "" && value !== "null" && value !== "~";
    }
    const flowSet = /^value_set:\s*\[(.*)\]\s*$/.exec(line);
    if (flowSet !== null && (flowSet[1] as string).trim()) {
      values.push(
        ...(flowSet[1] as string).split(",").map((member) => unquote(member)),
      );
    }
    if (/^\S/.test(line)) inValueSet = /^value_set:\s*$/.test(line);
    else if (inValueSet) {
      const member = /^\s*-\s*(.+)/.exec(line);
      if (member) values.push(unquote(member[1] as string));
    }
    const flowAssumes = /^rests_on:\s*\[(.*)\]\s*$/.exec(line);
    if (flowAssumes !== null && (flowAssumes[1] as string).trim())
      restsOn.push(...flowMembers(flowAssumes[1] as string));
    if (/^\S/.test(line)) inAssumes = /^rests_on:\s*$/.test(line);
    else if (inAssumes) {
      const member = /^\s*-\s*(.+)/.exec(line);
      if (member) restsOn.push(unquote(member[1] as string));
    }
    const flowOrigin = /^origin:\s*\{.*\bkind:\s*["']?([a-z]+)/.exec(line);
    if (flowOrigin) originKind = flowOrigin[1];
    const nestedKind = inOrigin ? /^\s+kind:\s*["']?([a-z]+)/.exec(line) : null;
    if (nestedKind) originKind = nestedKind[1];
    const originField = inOrigin
      ? /^\s+(approved_by|recorded_at):(.+)/.exec(line)
      : null;
    if (originField)
      origin[originField[1] as "approved_by" | "recorded_at"] = unquote(
        originField[2] as string,
      );
    if (/^\S/.test(line)) inOrigin = /^origin:\s*$/.test(line);
    const match = /^(title|status|firmness):\s*(.*)/.exec(line);
    if (match?.[1] === "title" && match[2]) summary.title = unquote(match[2]);
    if (match?.[1] === "status" && match[2]) summary.status = unquote(match[2]);
    if (match?.[1] === "firmness" && match[2])
      summary.firmness = unquote(match[2]);
    if (/^\S/.test(line)) {
      flushLink(authored, pending);
      pending = undefined;
      inLinks = /^links:\s*$/.test(line);
      continue;
    }
    if (!inLinks) continue;
    // Typed entries carry `type: X` and `target: Y` in either order, so an
    // entry is pushed only when the next entry or section starts; a bare
    // `- ID` entry is a generic relates_to link.
    const entry = /^\s*-\s*(.*)/.exec(line);
    if (entry) {
      flushLink(authored, pending);
      pending = {};
    }
    if (!pending) continue;
    const body = (entry ? (entry[1] as string) : line).trim();
    const field = /^(type|target):\s*(.+)/.exec(body);
    if (field?.[1] === "type") pending.type = unquote(field[2] as string);
    else if (field?.[1] === "target")
      pending.target = unquote(field[2] as string);
    else if (entry && SAFE_ENTITY_ID.test(unquote(body)))
      pending.bare = unquote(body);
  }
  flushLink(authored, pending);
  // A decision without authored firmness is a person's (firm) unless an
  // agent wrote it; with the front matter cut off, the origin is unknown.
  if (
    summary.firmness === undefined &&
    closed &&
    (lane[1] === "requirements" || lane[1] === "adr")
  )
    summary.firmness = originKind === "agent" ? "default" : "firm";

  const links: EntityLink[] = [];
  const seen = new Set<string>();
  for (const link of [
    ...authored,
    ...(withShardLinks ? shardLinksFrom(workspaceRoot, entityId) : []),
  ]) {
    const key = `${link.type}\u0000${link.target}`;
    if (link.target.length === 0 || seen.has(key)) continue;
    seen.add(key);
    links.push(link);
    if (links.length >= MAX_SUMMARY_LINKS) break;
  }
  if (links.length > 0) summary.links = links;
  if (values.length > 0) claim.values = values;
  if (requirement && restsOn.length > 0)
    summary.restsOn = restsOn.filter((value) => value.trim() !== "");
  if (Object.keys(claim).length > 0) summary.claim = claim;
  if (summary.statement === undefined && requirement && closed) {
    const paragraph = firstParagraph(lines.slice(bodyStart));
    if (paragraph) summary.statement = paragraph;
  }
  if (requirement && closed) {
    const reason = recordedReason(rationale, lines.slice(bodyStart));
    if (reason && "none" in reason) {
      // An import writes "Reason not stated" as a placeholder without asking
      // anyone; it is the person's answer only once their words are cited.
      summary.why =
        originKind === "import" && !approvalRef
          ? { recorded: false }
          : { recorded: false, gaveNone: true };
    } else if (reason) {
      const speaking = SPEAKING_ORIGINS.has(String(originKind));
      const by = origin.approved_by || (speaking ? originKind : undefined);
      const on = /^\d{4}-\d{2}-\d{2}/.exec(String(origin.recorded_at))?.[0];
      summary.why = {
        recorded: true,
        ...reason,
        ...(speaking && by ? { by } : {}),
        ...(speaking && by && on ? { on } : {}),
      };
    } else if (whole) {
      summary.why = { recorded: false };
    }
  }
  return summary;
}
