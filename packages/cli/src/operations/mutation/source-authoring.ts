import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import {
  type Node,
  type Pair,
  type Range,
  type Scalar,
  type YAMLMap,
  isCollection,
  isMap,
  isScalar,
  isSeq,
  parseDocument,
} from "yaml";
import { OperationError } from "../../cli-errors.js";
import { reviseRequirementBody } from "../../entity-body-context.js";
import { requirementSemanticText } from "../../extractors/markdown.js";
import type { OperationContext } from "../../public/operations/runtime-types.js";
import { canonicalFilesystemPath } from "../../utils/canonical-path.js";
import {
  keptTimestamps,
  sameAuthoredValue,
} from "../../utils/entity-timestamps.js";
import {
  CANONICAL_ENTITY_PATHS,
  isDerivedKbPath,
} from "../../utils/kb-paths.js";
import { pendingReceiptBinding } from "../../utils/pending-source-branch.js";
import { isNotStatedDefinition } from "../../utils/subject-definition.js";
import { blockifySymbolManifest } from "../../utils/symbol-manifest-layout.js";
import { keepCanonicalManifest } from "../../utils/symbols-manifest-canonical.js";
import {
  stringifyYaml as dumpYaml,
  parseYaml as loadYaml,
  writtenNode,
} from "../../utils/yaml-frontmatter.js";
import { TYPED_VALUE_FIELDS } from "./omitted-properties.js";
import type { RelationshipInput, UpsertInput } from "./types.js";

export type SourceWriteReceipt = Readonly<{
  path: string;
  mode: "write" | "delete";
  beforeHash: string | null;
  afterHash: string | null;
  created: boolean;
}>;

function digest(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function pendingReceiptPath(
  workspaceRoot: string,
  relativePath: string,
): string {
  return path.join(
    workspaceRoot,
    ".kb",
    "recovery",
    "pending-sources",
    `${digest(relativePath)}.json`,
  );
}

export function writePendingSourceReceipt(
  workspaceRoot: string,
  relativePath: string,
  afterHash: string,
): void {
  const receiptPath = pendingReceiptPath(workspaceRoot, relativePath);
  // The branch scopes the receipt: a checkout keeps this folder, and another
  // branch may not have the file. Outside Git there is nothing to vouch for.
  const binding = pendingReceiptBinding(workspaceRoot);
  if (binding === null) return;
  const { branch } = binding;
  fs.mkdirSync(path.dirname(receiptPath), { recursive: true, mode: 0o700 });
  fs.writeFileSync(
    receiptPath,
    `${JSON.stringify(
      {
        version: 1,
        path: relativePath,
        afterHash,
        // JSON leaves an undefined branch (outside a Git work tree) out.
        branch,
        createdAt: new Date().toISOString(),
      },
      null,
      2,
    )}\n`,
    { mode: 0o600 },
  );
}

type FileTimes = Readonly<{ atime: Date; mtime: Date }>;

/** The access and modification times of a file, or `null` when unreadable. */
export function readFileTimes(absolutePath: string): FileTimes | null {
  try {
    const stat = fs.statSync(absolutePath);
    return { atime: stat.atime, mtime: stat.mtime };
  } catch {
    return null;
  }
}

/**
 * Put a restored file's times back so freshness checks, which compare file
 * times with the compiled snapshot, do not report a rolled-back write as a
 * newer source. Best effort: a port without a host file is left alone.
 */
export function restoreFileTimes(
  absolutePath: string,
  times: FileTimes | null,
): void {
  try {
    // A missing snapshot fails the destructuring and is skipped like any
    // other failed reset.
    const { atime, mtime } = times as FileTimes;
    fs.utimesSync(absolutePath, atime, mtime);
  } catch {
    // The bytes are restored; a failed time reset only costs a sync.
  }
}

/**
 * Snapshot a pending-source receipt's bytes, or `null` when none exists, so a
 * rolled-back write can restore the receipt exactly as it found it.
 */
function readPendingSourceReceiptBytes(receiptPath: string): string | null {
  try {
    return fs.readFileSync(receiptPath).toString();
  } catch {
    return null;
  }
}

/**
 * Retire the pending receipt of a source that a committed plan deleted. A
 * receipt binds untracked input to exact bytes, so one left behind for a
 * removed file makes every later sync fail on a missing pending source.
 */
export function retirePendingSourceReceipt(
  workspaceRoot: string,
  relativePath: string,
): void {
  try {
    fs.unlinkSync(pendingReceiptPath(workspaceRoot, relativePath));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

/**
 * Rebind the pending receipt of an untracked source that a migration rewrote
 * in place. A receipt pins the file to exact bytes; a rewrite that leaves the
 * old hash behind makes every later sync refuse the file as "hash drift", so
 * a migration republishes the receipt it finds, and leaves a file without
 * one alone (tracked sources carry no receipt). Returns whether one existed.
 */
export function republishPendingSourceReceipt(
  workspaceRoot: string,
  relativePath: string,
  afterHash: string,
): boolean {
  const receiptPath = pendingReceiptPath(workspaceRoot, relativePath);
  const raw = readPendingSourceReceiptBytes(receiptPath);
  if (raw === null) return false;
  // A receipt that is not a JSON object (null spreads to nothing) is rebuilt.
  let receipt: unknown = {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed === "object") receipt = parsed;
  } catch {
    // Unparseable bytes are rebuilt from scratch.
  }
  fs.writeFileSync(
    receiptPath,
    `${JSON.stringify(
      {
        version: 1,
        ...(receipt as Record<string, unknown>),
        path: relativePath,
        afterHash,
        rebasedAt: new Date().toISOString(),
      },
      null,
      2,
    )}\n`,
  );
  return true;
}

/**
 * Fold the pending-source receipts of one path into the single receipt every
 * writer updates. A receipt is named after its path, and a file that holds a
 * path other than its name's (left by a move that rewrote the path inside the
 * receipt but kept its name) is never updated by a later write: it keeps the
 * old bytes' hash, and the next sync refuses the file as hash drift. A
 * receipt under the right name is the current one and wins; a stray receipt
 * with no such twin takes the right name. Returns how many strays it folded
 * (without touching anything when `dryRun` is set).
 */
export function consolidatePendingSourceReceipts(
  workspaceRoot: string,
  dryRun = false,
): number {
  // rationale: the path only names a receipt; its directory is the same
  // whatever the name, so the placeholder text is unobservable.
  // Stryker disable next-line StringLiteral
  const root = path.dirname(pendingReceiptPath(workspaceRoot, "x"));
  let names: string[];
  try {
    names = fs.readdirSync(root).filter((name) => name.endsWith(".json"));
  } catch {
    return 0;
  }
  let folded = 0;
  for (const name of names.sort()) {
    const receiptPath = path.join(root, name);
    let recorded: unknown;
    try {
      recorded = (
        JSON.parse(fs.readFileSync(receiptPath).toString()) as {
          path?: unknown;
        }
      ).path;
    } catch {
      // A receipt that cannot be read stays unplaced and is left for
      // recovery diagnostics.
    }
    if (typeof recorded !== "string") continue;
    const canonical = pendingReceiptPath(
      workspaceRoot,
      recorded.replaceAll("\\", "/"),
    );
    if (path.resolve(canonical) === path.resolve(receiptPath)) continue;
    folded += 1;
    if (dryRun) continue;
    if (fs.existsSync(canonical)) fs.unlinkSync(receiptPath);
    else fs.renameSync(receiptPath, canonical);
  }
  return folded;
}

/**
 * Authored YAML round-trips keep long scalars on one line, matching sync and
 * coordinate refresh output, so editing one entry never refolds the others.
 */
const AUTHORED_YAML_OPTIONS = { lineWidth: 0 } as const;

function authoredPath(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = value.replaceAll("\\", "/");
  if (/^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(normalized)) return undefined;
  if (!/\.(?:md|mdx|ya?ml)$/i.test(normalized)) return undefined;
  return normalized;
}

/** What a requested document.path may not name, whatever exists there. */
function assertDocumentPathShape(relative: string): void {
  // Git's own directory and installed dependencies hold no Kibi documents.
  if (
    relative
      .split(/[\\/]/)
      .some((part) => part === ".git" || part === "node_modules")
  ) {
    throw new OperationError(
      "SOURCE_PATH_INVALID",
      `document.path cannot target .git or node_modules: ${relative}`,
    );
  }
}

export function resolveContainedSourcePath(
  workspaceRoot: string,
  relative: string,
): string {
  if (
    path.isAbsolute(relative) ||
    relative.split(/[\\/]/).some((part) => part === ".." || part === "")
  ) {
    throw new OperationError(
      "SOURCE_PATH_INVALID",
      `document.path must be a workspace-relative path without traversal: ${relative}`,
    );
  }
  const absolute = path.resolve(workspaceRoot, relative);
  const root = path.resolve(workspaceRoot);
  if (absolute !== root && !absolute.startsWith(`${root}${path.sep}`)) {
    throw new OperationError(
      "SOURCE_PATH_INVALID",
      `document.path escapes the workspace: ${relative}`,
    );
  }
  const workspaceRelative = path
    .relative(root, absolute)
    .replaceAll(path.sep, "/");
  if (isDerivedKbPath(workspaceRelative)) {
    throw new OperationError(
      "SOURCE_PATH_INVALID",
      `document.path cannot target Kibi's derived state under ${workspaceRelative}: ${relative}`,
    );
  }
  // A symlinked existing file or parent could otherwise escape the workspace.
  const realRoot = canonicalFilesystemPath(root);
  const real = canonicalFilesystemPath(absolute);
  if (real !== realRoot && !real.startsWith(`${realRoot}${path.sep}`)) {
    throw new OperationError(
      "SOURCE_PATH_INVALID",
      `document.path resolves outside the workspace: ${relative}`,
    );
  }
  return absolute;
}

export function normalizeAuthoredSourcePath(
  workspaceRoot: string,
  source: string,
): string {
  const normalized = source.replaceAll("\\", "/");
  const root = path.resolve(workspaceRoot);
  let relative = normalized;
  if (path.isAbsolute(normalized)) {
    const absolute = path.resolve(normalized);
    relative = absolute.startsWith(`${root}${path.sep}`)
      ? path.relative(root, absolute)
      : path.relative(
          canonicalFilesystemPath(root),
          canonicalFilesystemPath(absolute),
        );
  }
  return path
    .relative(
      path.resolve(workspaceRoot),
      resolveContainedSourcePath(workspaceRoot, relative),
    )
    .replaceAll(path.sep, "/");
}

/** The raw front matter block of a Markdown document, split at its fences. */
function frontmatterBlock(
  content: string,
): { opening: string; raw: string; body: string } | undefined {
  const trimmedStart = content.trimStart();
  const openingMatch = /^---[^\S\r\n]*\r?\n/.exec(trimmedStart);
  if (!openingMatch) return undefined;
  const afterOpening = trimmedStart.slice(openingMatch[0].length);
  const closingMatch = /(?:^|\n)---[^\S\r\n]*(?=\r?\n|$)/.exec(afterOpening);
  if (!closingMatch) return undefined;
  return {
    opening: openingMatch[0],
    raw: afterOpening.slice(0, closingMatch.index),
    body: afterOpening.slice(closingMatch.index + closingMatch[0].length),
  };
}

function bodyAndFrontmatter(content: string): {
  frontmatter: Record<string, unknown>;
  body: string;
} {
  const block = frontmatterBlock(content);
  if (block === undefined) return { frontmatter: {}, body: content };
  const parsed = loadYaml(block.raw);
  return {
    frontmatter:
      parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {},
    body: block.body,
  };
}

/**
 * Canonical authored target for an entity type: `.kb/<lane>/<ID>.md` for
 * markdown entities and `.kb/symbols.yaml` for symbols. Kibi owns these
 * locations; repositories cannot relocate them.
 */
export function configuredSourceTarget(
  workspaceRoot: string,
  type: string,
): string | undefined {
  const laneByType: Record<string, string | undefined> = {
    req: CANONICAL_ENTITY_PATHS.requirements,
    scenario: CANONICAL_ENTITY_PATHS.scenarios,
    test: CANONICAL_ENTITY_PATHS.tests,
    adr: CANONICAL_ENTITY_PATHS.adr,
    flag: CANONICAL_ENTITY_PATHS.flags,
    event: CANONICAL_ENTITY_PATHS.events,
    fact: CANONICAL_ENTITY_PATHS.facts,
    symbol: CANONICAL_ENTITY_PATHS.symbols,
  };
  return laneByType[type];
}

export function hasConfiguredSourceTarget(
  workspaceRoot: string,
  type: string,
): boolean {
  return configuredSourceTarget(workspaceRoot, type) !== undefined;
}

function sourcePath(
  context: OperationContext,
  input: UpsertInput,
  entity: Readonly<Record<string, unknown>>,
  existing: Readonly<Record<string, unknown>> | undefined,
): string {
  // A backslash is read as a separator on every platform, as the receipt
  // reports it, so `.kb\\adr\\x.md` never creates a literal file name.
  const requested =
    input.document?.path === undefined || path.isAbsolute(input.document.path)
      ? input.document?.path
      : input.document.path.replaceAll("\\", "/");
  if (requested !== undefined) assertDocumentPathShape(requested);
  const canonical = configuredSourceTarget(context.workspaceRoot, input.type);
  let relative: string | undefined =
    requested ?? authoredPath(existing?.source);
  // Canonical markdown lanes name a directory; append the entity's file so
  // upserts without document.path land in the canonical location.
  if (relative === undefined && canonical !== undefined) {
    relative =
      path.extname(canonical) === ""
        ? `${canonical}/${String(entity.id)}.md`
        : canonical;
  }
  if (!relative) {
    throw new OperationError(
      "DOCUMENT_PATH_REQUIRED",
      `No writable source target is available for ${input.type}; provide document.path explicitly`,
    );
  }
  // Extracted entities may carry an absolute source path even though the
  // authored document contract is workspace-relative. Rebase paths that are
  // inside the workspace before applying containment and symlink checks.
  if (path.isAbsolute(relative)) {
    const root = path.resolve(context.workspaceRoot);
    const absolute = path.resolve(relative);
    if (absolute !== root && !absolute.startsWith(`${root}${path.sep}`)) {
      throw new OperationError(
        "SOURCE_PATH_INVALID",
        `document.path resolves outside the workspace: ${relative}`,
      );
    }
    relative = path.relative(root, absolute).replaceAll(path.sep, "/");
  }
  return resolveContainedSourcePath(context.workspaceRoot, relative);
}

/**
 * The absolute authored document an upsert of an entity the store does not
 * hold would write: the same resolution writeSourceForUpsert uses, so a check
 * on that file judges the file the writer merges into. Undefined when the
 * writer has no target (it reports DOCUMENT_PATH_REQUIRED itself).
 */
export function newEntitySourceTarget(
  context: OperationContext,
  input: UpsertInput,
): string | undefined {
  try {
    return sourcePath(context, input, { id: input.id }, undefined);
  } catch {
    // The writer reports a missing or refused target itself.
  }
  return undefined;
}

/** The front matter of an authored document; throws on YAML it cannot parse. */
export function authoredFrontmatter(content: string): Record<string, unknown> {
  return bodyAndFrontmatter(content).frontmatter;
}

/**
 * Front matter keys an upsert never writes on its own: runtime
 * provenance/timestamps belong to the compiled entity, not to the authored
 * source artifact (a created_at the caller states is the exception), and
 * relationships live in `links`/shards. Keeping them out also makes the
 * source diff deterministic across CLI and MCP transports.
 */
const UNAUTHORED_FRONTMATTER_KEYS = new Set([
  "id",
  "type",
  "source",
  "links",
  "relationships",
  "created_at",
  "updated_at",
]);

/** The front matter values an upsert of `entity` sets, in write order. */
function entityFrontmatterUpdates(
  entity: Readonly<Record<string, unknown>>,
  existing: Readonly<Record<string, unknown>>,
  body: string,
): Record<string, unknown> {
  const updates: Record<string, unknown> = Object.fromEntries(
    Object.entries(entity).filter(
      ([key, value]) =>
        value !== undefined && !UNAUTHORED_FRONTMATTER_KEYS.has(key),
    ),
  );
  updates.id = entity.id;
  if (updates.title === undefined && existing.title === undefined) {
    updates.title = entity.id;
  }
  updates.type = entity.type;
  // The checked meaning is always stated, never derived from a body that now
  // also carries context sections.
  const semanticText = updates.semantic_text ?? existing.semantic_text;
  if (
    entity.type === "req" &&
    (typeof semanticText !== "string" || semanticText.trim() === "")
  ) {
    const derived = requirementSemanticText(body);
    if (derived !== "") updates.semantic_text = derived;
  }
  return updates;
}

/**
 * Where the line that `start` begins starts, or undefined when other text
 * precedes `start` on its line (an explicit `? key` entry, a flow mapping).
 */
function ownLineStart(raw: string, start: number): number | undefined {
  const lineStart = raw.lastIndexOf("\n", start - 1) + 1;
  return raw.slice(lineStart, start).trim() === "" ? lineStart : undefined;
}

/** Where a pair's value ends, before the line breaks its range swallows. */
function valueEnd(raw: string, range: Range): number {
  let end = range[1];
  // The key itself ends the scan: it is never a line break.
  while (/[\r\n]/.test(raw.charAt(end - 1))) end -= 1;
  return end;
}

/** The range of a parsed pair's value; of its key when it has none. */
function pairValueRange(pair: Pair): Range {
  return ((pair.value as Node | null) ?? (pair.key as Scalar)).range as Range;
}

/**
 * `raw` without the flow mapping entry named `key` and the comma that goes
 * with it, or undefined when the mapping holds no such key.
 */
function withoutFlowPair(
  raw: string,
  pairs: readonly Pair[],
  key: string,
): string | undefined {
  const at = pairs.findIndex(
    (pair) => isScalar(pair.key) && String(pair.key.value) === key,
  );
  if (at === -1) return undefined;
  const keyStart = (pair: Pair) => ((pair.key as Scalar).range as Range)[0];
  const next = pairs[at + 1];
  const previous = pairs[at - 1];
  const start = keyStart(pairs[at] as Pair);
  if (next !== undefined)
    return `${raw.slice(0, start)}${raw.slice(keyStart(next))}`;
  const end = valueEnd(raw, pairValueRange(pairs[at] as Pair));
  if (previous === undefined) return `${raw.slice(0, start)}${raw.slice(end)}`;
  // The last entry goes with the comma before it; a comment between the two
  // entries stays.
  const from = valueEnd(raw, pairValueRange(previous));
  const between = raw.slice(from, start);
  if (!between.includes("#")) return `${raw.slice(0, from)}${raw.slice(end)}`;
  const comma =
    from +
    between.replace(/#.*/g, (note) => " ".repeat(note.length)).indexOf(",");
  return `${raw.slice(0, comma)}${raw.slice(comma + 1, start)}${raw.slice(end)}`;
}

/**
 * Apply `updates` to an existing front matter block without re-serializing
 * it: only keys whose value actually changes are rewritten (or appended), so
 * every untouched key keeps its authored bytes (quoting, timestamps, flow
 * lists, indentation, comments). A mapping written in flow style
 * (`{a: 1, b: 2}`) is patched inside its braces. Returns undefined when the
 * block is not a mapping that can be patched in place.
 */
function patchFrontmatter(
  raw: string,
  loaded: Readonly<Record<string, unknown>>,
  updates: Readonly<Record<string, unknown>>,
  removals: readonly string[],
): string | undefined {
  const doc = parseDocument(raw);
  if (doc.errors.length > 0) return undefined;
  const contents = doc.contents;
  if (contents === null && raw.trim() !== "") return undefined;
  if (contents !== null && !isMap(contents)) return undefined;
  const flowMap = contents !== null && contents.flow === true;
  const pairs = isMap(contents) ? contents.items : undefined;
  // A key of a flow mapping is cut out with the comma that separated it, one
  // key at a time, so the positions of the others stay those just parsed.
  if (flowMap) {
    for (const key of removals) {
      const shorter = withoutFlowPair(raw, pairs as Pair[], key);
      if (shorter === undefined) continue;
      return patchFrontmatter(shorter, loaded, updates, removals);
    }
  }
  const current = (doc.toJS() ?? {}) as Record<string, unknown>;
  const edits: Array<{ start: number; end: number; text: string }> = [];
  const appended: string[] = [];
  for (const [key, value] of Object.entries(updates)) {
    const pair = pairs?.find(
      (candidate) =>
        isScalar(candidate.key) && String(candidate.key.value) === key,
    );
    if (
      pair !== undefined &&
      (sameAuthoredValue(current[key], value, key) ||
        isDeepStrictEqual(loaded[key], value))
    ) {
      continue;
    }
    const valueNode = pair?.value;
    const flow = isCollection(valueNode) && valueNode.flow === true;
    // A rewritten mapping keeps the authored text of the timestamps it keeps.
    const kept = keptTimestamps(valueNode, value, `${key}.`);
    // The schema nests timestamps one level, so each is a key of `value`.
    let written = value;
    for (const [index, { path }] of kept.entries()) {
      written = {
        ...(written as Record<string, unknown>),
        [path[0] as string]: `kibi-authored-timestamp-${index}`,
      };
    }
    let text = dumpYaml(
      { [key]: written },
      {
        noRefs: true,
        lineWidth: -1,
        sortKeys: false,
        ...(flowMap ? { flowLevel: 0 } : flow ? { flowLevel: 1 } : {}),
      },
    ).replace(/\n$/, "");
    // Inside a flow mapping the pair stands without braces of its own.
    if (flowMap) text = text.slice(1, -1);
    for (const [index, { scalar }] of kept.entries()) {
      const [start, end] = scalar.range as Range;
      text = text.replace(
        `kibi-authored-timestamp-${index}`,
        raw.slice(start, end),
      );
    }
    if (pair === undefined) {
      appended.push(text);
      continue;
    }
    // The pair was found by its scalar key, which the parser always ranges.
    const keyRange = (pair.key as Scalar).range as Range;
    const start = keyRange[0];
    // An explicit `? key` entry cannot be rewritten as `key: value` in place.
    if (!flowMap && ownLineStart(raw, start) === undefined) return undefined;
    // A parsed block pair always has a ranged value node: an empty value is
    // a null scalar. A flow mapping may name a key alone.
    const end = valueEnd(raw, pairValueRange(pair));
    // `key: # note` has an empty value right before its comment: keep the
    // comment a comment instead of gluing it onto the new value.
    edits.push({ start, end, text: raw[end] === "#" ? `${text} ` : text });
  }
  // A flow mapping dropped its keys above, so none is found here.
  for (const key of removals) {
    const pair = pairs?.find(
      (candidate) =>
        isScalar(candidate.key) && String(candidate.key.value) === key,
    );
    if (pair === undefined) continue;
    const start = ((pair.key as Scalar).range as Range)[0];
    const lineStart = ownLineStart(raw, start);
    if (lineStart === undefined) return undefined;
    const end = valueEnd(raw, (pair.value as Node).range as Range);
    const lineEnd = raw.indexOf("\n", end);
    edits.push({
      start: lineStart,
      end: lineEnd === -1 ? raw.length : lineEnd + 1,
      text: "",
    });
  }
  if (flowMap && appended.length > 0) {
    // After the last value, before whatever follows it: a trailing comma, a
    // comment or the closing brace.
    const last = (pairs as Pair[]).at(-1);
    const at =
      last === undefined
        ? (contents?.range as Range)[1] - 1
        : valueEnd(raw, pairValueRange(last));
    edits.push({
      start: at,
      end: at,
      text: `${last === undefined ? "" : ", "}${appended.join(", ")}`,
    });
  }
  let patched = raw;
  for (const edit of edits.sort((left, right) => right.start - left.start)) {
    patched = `${patched.slice(0, edit.start)}${edit.text}${patched.slice(edit.end)}`;
  }
  if (!flowMap && appended.length > 0) {
    const separator = patched === "" || patched.endsWith("\n") ? "" : "\n";
    patched = `${patched}${separator}${appended.join("\n")}`;
  }
  return patched;
}

function sameStatement(left: string, right: string): boolean {
  const normalized = (text: string) => text.replace(/\s+/g, " ").trim();
  return normalized(left) === normalized(right);
}

/**
 * The body an upsert without `document.body` keeps. A requirement whose
 * `semantic_text` changes gets the new statement in place of the old one
 * (context sections are kept), so search and readers of the document never
 * quote a statement the requirement no longer makes.
 */
function bodyForStatement(
  type: string,
  entity: Readonly<Record<string, unknown>>,
  existing: { frontmatter: Record<string, unknown>; body: string },
): string {
  if (type !== "req" || typeof entity.semantic_text !== "string") {
    return existing.body;
  }
  const previous =
    typeof existing.frontmatter.semantic_text === "string"
      ? existing.frontmatter.semantic_text
      : requirementSemanticText(existing.body);
  if (sameStatement(previous, entity.semantic_text)) return existing.body;
  const leading = /^\n+/.exec(existing.body)?.[0] ?? "\n\n";
  return `${leading}${reviseRequirementBody({
    existingBody: existing.body,
    statement: entity.semantic_text,
  })}`;
}

function withoutKeys(
  values: Readonly<Record<string, unknown>>,
  keys: readonly string[],
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(values).filter(([key]) => !keys.includes(key)),
  );
}

/** The typed value fields a fact that states one no longer holds. */
function replacedValueFields(
  type: string,
  entity: Readonly<Record<string, unknown>>,
): string[] {
  const fields = Object.keys(TYPED_VALUE_FIELDS);
  const states =
    type === "fact" && fields.some((field) => entity[field] !== undefined);
  return fields.filter((field) => states && entity[field] === undefined);
}

function renderEntityDocument(
  input: UpsertInput,
  entity: Readonly<Record<string, unknown>>,
  existingContent: string | undefined,
): string {
  const existing = existingContent
    ? bodyAndFrontmatter(existingContent)
    : { frontmatter: {}, body: "" };
  // A document.path naming another entity's file would replace that entity
  // with this one: the other entity vanishes from the sources and its links
  // dangle. Only the entity a document already holds may be written into it.
  const heldId = existing.frontmatter.id;
  if (heldId !== undefined && heldId !== null && String(heldId) !== entity.id) {
    throw new OperationError(
      "SOURCE_ENTITY_MISMATCH",
      `Authored document holds ${String(heldId)}, not ${String(entity.id)}; write ${String(entity.id)} to its own file or omit document.path`,
    );
  }
  // A generated "Definition not stated" body never replaces a subject's
  // authored definition.
  const keepsDefinition =
    input.document?.body !== undefined &&
    isNotStatedDefinition(input.document.body) &&
    existing.body.trim() !== "" &&
    !isNotStatedDefinition(existing.body);
  const body =
    input.document?.body !== undefined && !keepsDefinition
      ? input.document.body
      : existingContent !== undefined
        ? bodyForStatement(input.type, entity, existing)
        : input.type === "req"
          ? `${String(entity.semantic_text ?? "").trim()}\n`
          : "";
  const requested = entityFrontmatterUpdates(
    entity,
    existing.frontmatter,
    body,
  );
  // An empty rests_on says the requirement rests on nothing: the stored list
  // is removed, not replaced by an empty one a source file cannot hold. A
  // fact's typed value likewise replaces the one of another type.
  const removals = [
    ...(Array.isArray(requested.rests_on) && requested.rests_on.length === 0
      ? ["rests_on"]
      : // rationale: removing a key the document does not hold is a no-op in
        // patchFrontmatter and withoutKeys, so any other key list here is
        // unobservable.
        // Stryker disable next-line ArrayDeclaration
        []),
    ...replacedValueFields(input.type, requested),
  ];
  const updates = withoutKeys(requested, removals);
  // A created_at the caller states is authored: it is written so the source
  // says what the store holds, and sync and the approval clock read it back.
  if (input.properties.created_at !== undefined)
    updates.created_at = entity.created_at;
  const bodySuffix = `${body.startsWith("\n") ? "" : "\n"}${body}`;
  // An existing document keeps its authored front matter bytes; only the
  // keys this upsert changes are rewritten.
  const block =
    existingContent !== undefined
      ? frontmatterBlock(existingContent)
      : undefined;
  if (block !== undefined) {
    const patched = patchFrontmatter(
      block.raw,
      existing.frontmatter,
      updates,
      removals,
    );
    if (patched !== undefined) {
      return `${block.opening}${patched}\n---${bodySuffix}`;
    }
  }
  const frontmatter = withoutKeys(
    { ...existing.frontmatter, ...updates },
    removals,
  );
  return `---\n${dumpYaml(frontmatter)}---${bodySuffix}`;
}

/** Generated coordinate fields belong exclusively to `.kb/symbol-coordinates.yaml`. */
export const GENERATED_SYMBOL_FIELDS = [
  "sourceLine",
  "sourceColumn",
  "sourceEndLine",
  "sourceEndColumn",
  "coordinatesGeneratedAt",
] as const;

function symbolManifestRecord(
  entity: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(entity).filter(
      ([key]) =>
        ![
          "type",
          "source",
          "relationships",
          "created_at",
          "updated_at",
          // Generated coordinates are compiler output. They must never enter
          // the authored manifest, including legacy inline occurrences.
          ...GENERATED_SYMBOL_FIELDS,
        ].includes(key),
    ),
  );
}

// A matching entry that is not a mapping (a list whose missing `id` reads as
// "undefined") cannot be merged.
function manifestRecord(item: unknown): Record<string, unknown> | undefined {
  return isMap(item) ? (item.toJSON() as Record<string, unknown>) : undefined;
}

function failDuplicateConflict(entityId: string, field: string): never {
  throw new OperationError(
    "SOURCE_DUPLICATE_CONFLICT",
    `Duplicate symbol ${entityId} has conflicting authored field "${field}"; no source was written`,
    false,
  );
}

function mergeCompatibleManifestField(
  target: Record<string, unknown>,
  field: string,
  value: unknown,
  entityId: string,
  conflictField = field,
): void {
  if (Object.hasOwn(target, field)) {
    if (!isDeepStrictEqual(target[field], value)) {
      failDuplicateConflict(entityId, conflictField);
    }
    return;
  }
  // Defined rather than assigned so a `__proto__` field stays plain data.
  Object.defineProperty(target, field, { enumerable: true, value });
}

function mergeDuplicateManifestFields(
  records: readonly Record<string, unknown>[],
  entityId: string,
): Record<string, unknown> {
  const merged = Object.create(null) as Record<string, unknown>;
  for (const record of records) {
    // Links and typed relationships are collections, so merge them separately
    // instead of treating a difference as conflicting scalar metadata.
    const authored = Object.fromEntries(
      Object.entries(symbolManifestRecord(record)).filter(
        ([key]) => key !== "links",
      ),
    );
    for (const [key, value] of Object.entries(authored)) {
      mergeCompatibleManifestField(merged, key, value, entityId);
    }
  }
  return merged;
}

function manifestRelationshipRecords(
  record: Readonly<Record<string, unknown>>,
  entityId: string,
): unknown[] {
  if (record.relationships === undefined) return [];
  if (!Array.isArray(record.relationships)) {
    failDuplicateConflict(entityId, "relationships");
  }
  return record.relationships;
}

function mergeManifestRelationshipRecords(
  records: readonly Record<string, unknown>[],
  incoming: readonly RelationshipInput[] | undefined,
  entityId: string,
): unknown[] {
  const merged = new Map<string, Record<string, unknown>>();
  const untyped: unknown[] = [];
  for (const record of records) {
    for (const row of manifestRelationshipRecords(record, entityId)) {
      // Object() reads a scalar, list or null row as one without a type.
      const candidate = Object(row) as Record<string, unknown>;
      const type = candidate.type;
      const target = candidate.target ?? candidate.to;
      if (typeof type !== "string" || typeof target !== "string") {
        if (!untyped.some((value) => isDeepStrictEqual(value, row))) {
          untyped.push(row);
        }
        continue;
      }
      const key = `${type}\u0000${target}`;
      const normalized = {
        ...Object.fromEntries(
          Object.entries(candidate).filter(([key]) => key !== "to"),
        ),
        type,
        target,
      };
      const previous = merged.get(key);
      if (previous) {
        for (const [field, value] of Object.entries(normalized)) {
          mergeCompatibleManifestField(
            previous,
            field,
            value,
            entityId,
            `relationship ${type} -> ${target}.${field}`,
          );
        }
      } else {
        merged.set(key, normalized);
      }
    }
  }
  // rationale: a placeholder row has no `from`, so it is skipped like any row of another entity.
  // Stryker disable next-line ArrayDeclaration
  for (const relationship of incoming ?? []) {
    if (
      relationship.from !== entityId ||
      typeof relationship.type !== "string" ||
      typeof relationship.to !== "string"
    ) {
      continue;
    }
    const key = `${relationship.type}\u0000${relationship.to}`;
    const normalized = {
      ...Object.fromEntries(
        Object.entries(relationship).filter(
          ([key]) => key !== "from" && key !== "to",
        ),
      ),
      type: relationship.type,
      target: relationship.to,
    };
    const previous = merged.get(key);
    if (previous) {
      for (const [field, value] of Object.entries(normalized)) {
        mergeCompatibleManifestField(
          previous,
          field,
          value,
          entityId,
          `relationship ${relationship.type} -> ${relationship.to}.${field}`,
        );
      }
    } else {
      merged.set(key, normalized);
    }
  }
  return [
    ...[...merged.values()].sort((left, right) =>
      `${String(left.type)}\u0000${String(left.target)}`.localeCompare(
        `${String(right.type)}\u0000${String(right.target)}`,
      ),
    ),
    ...untyped,
  ];
}

function mergeManifestLinks(
  records: readonly Record<string, unknown>[],
  entity: Readonly<Record<string, unknown>>,
): unknown[] | undefined {
  const values = [
    ...records.map((record) => record.links),
    entity.links,
  ].filter((value) => value !== undefined);
  if (values.length === 0) return undefined;
  const links: unknown[] = [];
  for (const value of values) {
    const entries = Array.isArray(value) ? value : [value];
    for (const entry of entries) {
      if (!links.some((existing) => isDeepStrictEqual(existing, entry))) {
        links.push(entry);
      }
    }
  }
  return links;
}

/** Indexes of every manifest entry whose `id` equals `id`, in file order. */
function symbolManifestIndexes(
  items: readonly unknown[],
  id: string,
): number[] {
  // Any collection with get() counts, so a list entry whose missing `id`
  // reads as "undefined" still matches (and then cannot be merged).
  return items.flatMap((item, index) =>
    typeof Object(item).get === "function" &&
    String((item as { get(key: string): unknown }).get("id")) === id
      ? [index]
      : [],
  );
}

/** The `symbols` list of a manifest; anything else is not a manifest. */
function manifestSymbols(doc: ReturnType<typeof parseDocument>) {
  const symbols = doc.get("symbols");
  if (!isSeq(symbols)) {
    throw new OperationError(
      "SOURCE_FORMAT_INVALID",
      "Symbol manifest must contain a symbols array",
    );
  }
  return symbols;
}

function renderSymbolManifest(
  entity: Readonly<Record<string, unknown>>,
  relationships: readonly RelationshipInput[] | undefined,
  existingContent: string | undefined,
): string {
  // A new manifest is an empty one that gains its first entry.
  const doc = parseDocument(existingContent ?? "symbols: []\n");
  const items = manifestSymbols(doc).items;
  // Render the list (and the entries that were written inside it) as block
  // YAML so diffs stay reviewable.
  blockifySymbolManifest(doc);
  const id = String(entity.id);
  const indices = symbolManifestIndexes(items, id);
  const existingRecords = indices
    .map((index) => manifestRecord(items[index]))
    .filter(
      (record): record is Record<string, unknown> => record !== undefined,
    );
  if (existingRecords.length !== indices.length) {
    failDuplicateConflict(id, "record");
  }
  const previous = mergeDuplicateManifestFields(existingRecords, id);
  const next = { ...previous, ...symbolManifestRecord(entity) };
  const mergedRelationships = mergeManifestRelationshipRecords(
    existingRecords,
    relationships,
    id,
  );
  if (mergedRelationships.length > 0) {
    next.relationships = mergedRelationships;
  }
  // An undefined field is left out of the YAML.
  next.links = mergeManifestLinks(existingRecords, entity);
  const row = writtenNode(doc, next);
  if (indices.length > 0) {
    for (const { path, scalar } of keptTimestamps(
      items[indices[0] as number],
      next,
      "",
    )) {
      (row as YAMLMap).setIn(path, scalar);
    }
    // Patch one canonical row and remove all redundant copies only after
    // compatible authored fields and all links have been merged successfully.
    doc.setIn(["symbols", indices[0]], row);
    for (const duplicateIndex of indices.slice(1).reverse()) {
      items.splice(duplicateIndex, 1);
    }
  } else {
    doc.addIn(["symbols"], row);
  }
  return keepCanonicalManifest(
    existingContent,
    doc.toString(AUTHORED_YAML_OPTIONS),
  );
}

export function renderSourceDeletion(
  sourcePathValue: string,
  entityId: string,
  entityType: string,
  existingContent: string,
): { mode: "write" | "delete"; body?: string } {
  const extension = path.extname(sourcePathValue).toLowerCase();
  if (extension === ".md" || extension === ".mdx") {
    const parsed = bodyAndFrontmatter(existingContent);
    if (String(parsed.frontmatter.id) !== entityId) {
      throw new OperationError(
        "SOURCE_ENTITY_MISMATCH",
        `Authored document ${sourcePathValue} does not contain ${entityId}`,
      );
    }
    return { mode: "delete" };
  }
  if (extension === ".yaml" || extension === ".yml") {
    if (entityType !== "symbol") {
      throw new OperationError(
        "SOURCE_FORMAT_UNSUPPORTED",
        `YAML deletion is supported only for symbol manifests, not ${entityType}`,
      );
    }
    const doc = parseDocument(existingContent);
    const matches = symbolManifestIndexes(manifestSymbols(doc).items, entityId);
    if (matches.length === 0) {
      throw new OperationError(
        "SOURCE_ENTITY_MISMATCH",
        `Symbol manifest ${sourcePathValue} does not contain ${entityId}`,
      );
    }
    // Delete every copy, last first so earlier indexes stay valid.
    for (const match of [...matches].reverse()) {
      doc.deleteIn(["symbols", match]);
    }
    return {
      mode: "write",
      body: keepCanonicalManifest(
        existingContent,
        doc.toString(AUTHORED_YAML_OPTIONS),
      ),
    };
  }
  throw new OperationError(
    "SOURCE_FORMAT_UNSUPPORTED",
    `Unsupported authored source format: ${extension || "unknown"}`,
  );
}

/**
 * Remove one legacy relationship declaration from an authored Markdown
 * document.  Relationship shards are the canonical relationship lane, but
 * older entity documents may still carry `links` or typed `relationships`
 * frontmatter.  When such a declaration is explicitly deleted, patch only
 * that record through the YAML CST so comments, ordering, and the Markdown
 * body remain byte-stable.
 */
export function renderMarkdownRelationshipDeletion(
  sourcePathValue: string,
  existingContent: string,
  selector: Readonly<{ type: string; from: string; to: string }>,
): { body: string; removed: boolean } {
  const extension = path.extname(sourcePathValue).toLowerCase();
  if (extension !== ".md" && extension !== ".mdx") {
    throw new OperationError(
      "SOURCE_FORMAT_UNSUPPORTED",
      `Relationship declarations can only be patched in Markdown documents: ${sourcePathValue}`,
    );
  }
  const block = frontmatterBlock(existingContent);
  if (block === undefined) return { body: existingContent, removed: false };
  const frontmatter = parseDocument(block.raw);
  let removed = false;
  for (const key of ["links", "relationships"] as const) {
    const sequence = frontmatter.get(key);
    if (!isSeq(sequence)) continue;
    // Last first, so the indexes of the entries still to visit stay valid.
    for (const [index, item] of [...sequence.items.entries()].reverse()) {
      if (isScalar(item)) {
        // A bare `links` entry names its target; a bare relationship is none.
        if (key === "links" && sameTarget(item.value, selector.to)) {
          frontmatter.deleteIn([key, index]);
          removed = true;
        }
        continue;
      }
      if (!isMap(item)) continue;
      const relationType = item.get("type");
      if (
        sameTarget(item.get("target") ?? item.get("to"), selector.to) &&
        (key === "links" ||
          relationType === selector.type ||
          relationType === undefined)
      ) {
        frontmatter.deleteIn([key, index]);
        removed = true;
      }
    }
  }
  if (!removed) return { body: existingContent, removed: false };
  return {
    body: `---\n${frontmatter.toString(AUTHORED_YAML_OPTIONS)}---${block.body.startsWith("\n") ? "" : "\n"}${block.body}`,
    removed: true,
  };
}

/** Whether a declared target names `to`, with or without its entity prefix. */
function sameTarget(value: unknown, to: string): boolean {
  return typeof value === "string" && value.replace(/^kb:entity\//, "") === to;
}

/**
 * Remove one exact typed relationship from an authored symbol manifest. The
 * YAML CST is edited in place so comments, ordering, and unrelated symbols or
 * relationships remain authored content rather than being re-serialized.
 */
export function renderYamlRelationshipDeletion(
  sourcePathValue: string,
  existingContent: string,
  selector: Readonly<{ type: string; from: string; to: string }>,
): { body: string; removed: boolean } {
  const extension = path.extname(sourcePathValue).toLowerCase();
  if (extension !== ".yaml" && extension !== ".yml") {
    throw new OperationError(
      "SOURCE_FORMAT_UNSUPPORTED",
      `Relationship declarations can only be patched in YAML symbol manifests: ${sourcePathValue}`,
    );
  }
  const doc = parseDocument(existingContent);
  const [parseError] = doc.errors;
  if (parseError) {
    throw new OperationError(
      "SOURCE_FORMAT_INVALID",
      `Symbol manifest contains invalid YAML: ${parseError.message}`,
    );
  }
  const symbol = manifestSymbols(doc).items.find(
    (item): item is YAMLMap =>
      isMap(item) && String(item.get("id")) === selector.from,
  );
  if (!symbol) return { body: existingContent, removed: false };
  let removed = false;
  const relationships = symbol.get("relationships");
  if (isSeq(relationships)) {
    for (const [index, item] of [...relationships.items.entries()].reverse()) {
      if (!isMap(item)) continue;
      if (
        item.get("type") === selector.type &&
        sameTarget(item.get("target") ?? item.get("to"), selector.to)
      ) {
        relationships.delete(index);
        removed = true;
      }
    }
  }
  // A legacy `links:` list declares implements edges too; leaving the entry
  // would bring the deleted edge back on the next sync.
  const links = symbol.get("links");
  if (selector.type === "implements" && isSeq(links)) {
    for (const [index, item] of [...links.items.entries()].reverse()) {
      if (sameTarget((item as Scalar).value, selector.to)) {
        links.delete(index);
        removed = true;
      }
    }
    if (links.items.length === 0) symbol.delete("links");
  }
  return removed
    ? {
        body: keepCanonicalManifest(
          existingContent,
          doc.toString(AUTHORED_YAML_OPTIONS),
        ),
        removed: true,
      }
    : { body: existingContent, removed: false };
}

/**
 * A Markdown document without an `id` holds the entity sync derives an id
 * for (from its path and title), so a write into it replaces that entity
 * unless the store already reads this entity from that very file. The
 * front-matter id check in renderEntityDocument cannot see such a document.
 */
function assertIdlessDocumentHeld(
  context: OperationContext,
  input: UpsertInput,
  existing: Readonly<Record<string, unknown>> | undefined,
  absolute: string,
  before: string | undefined,
): void {
  if (before === undefined || !/\.mdx?$/i.test(absolute)) return;
  const { frontmatter } = bodyAndFrontmatter(before);
  if (Object.keys(frontmatter).length === 0 || frontmatter.id != null) return;
  // The file the store reads this entity from, resolved as a write to it is.
  if (
    authoredPath(existing?.source) !== undefined &&
    // No document.path is requested: the stored source alone names the file,
    // so the type and id of the request play no part in the resolution.
    sourcePath(context, {} as UpsertInput, input, existing) === absolute
  )
    return;
  throw new OperationError(
    "SOURCE_ENTITY_MISMATCH",
    `Authored document ${path.relative(context.workspaceRoot, absolute).replaceAll("\\", "/")} holds another entity (it has no id, so sync derives one from its path and title), not ${input.id}; write ${input.id} to its own file or omit document.path`,
  );
}

/**
 * The bytes an upsert of `entity` publishes at `relativePath`, merged into the
 * document's current content. Compile plans render their documents with it
 * so a plan writes exactly what `kb_upsert` would.
 */
export function renderSourceDocument(
  input: UpsertInput,
  entity: Readonly<Record<string, unknown>>,
  existingContent: string | undefined,
  relativePath: string,
): string {
  const extension = path.extname(relativePath).toLowerCase();
  if (extension === ".yaml" || extension === ".yml") {
    if (input.type !== "symbol") {
      throw new OperationError(
        "SOURCE_FORMAT_UNSUPPORTED",
        `YAML source authoring is supported only for symbol manifests, not ${input.type}`,
      );
    }
    return renderSymbolManifest(entity, input.relationships, existingContent);
  }
  if (extension !== ".md" && extension !== ".mdx") {
    throw new OperationError(
      "SOURCE_FORMAT_UNSUPPORTED",
      `Unsupported authored source format: ${extension || "unknown"}`,
    );
  }
  return renderEntityDocument(input, entity, existingContent);
}

/**
 * Whether Git definitely does not track `relative`. Sync reads only tracked
 * sources plus pending-source receipts, so an untracked file (for example the
 * `.kb/symbols.yaml` that `kibi init` creates) needs a receipt on every
 * write, or a new branch store compiles relationships without the entities
 * they connect. Any other Git outcome (not a repository, git missing) is
 * "unknown" and keeps the previous behaviour.
 */
export function isUntrackedByGit(
  workspaceRoot: string,
  relative: string,
): boolean {
  try {
    execFileSync(
      "git",
      ["-C", workspaceRoot, "ls-files", "--error-unmatch", "--", relative],
      // Bounded: a write must never wait on Git. A timeout reads as
      // "tracked", the pre-receipt behaviour.
      // rationale: the options only silence Git's stderr and bound a hung Git; neither changes the answer.
      // Stryker disable next-line ObjectLiteral,StringLiteral
      { stdio: "ignore", timeout: 10_000 },
    );
    return false;
  } catch (error) {
    return (error as { status?: unknown }).status === 1;
  }
}

/**
 * The authored document an upsert publishes, resolved and rendered without
 * writing: the target path (with its containment checks), the current bytes
 * and the bytes the write would publish. writeSourceForUpsert publishes
 * exactly this, and a kb_upsert dry run renders it so a path or format the
 * write would refuse is refused by the dry run too.
 */
export async function renderSourceWrite(
  input: UpsertInput,
  entity: Readonly<Record<string, unknown>>,
  existing: Readonly<Record<string, unknown>> | undefined,
  context: OperationContext & {
    readonly fs: NonNullable<OperationContext["fs"]>;
  },
  sourceDocumentOverride?: string,
): Promise<{
  absolute: string;
  relative: string;
  before: string | undefined;
  after: string;
}> {
  const absolute = sourcePath(context, input, entity, existing);
  const relative = path
    .relative(context.workspaceRoot, absolute)
    .replaceAll("\\", "/");
  let before: string | undefined;
  try {
    before = await context.fs.readFile(absolute);
  } catch {
    // A document that cannot be read is written as a new one.
  }
  // Proof-receipt ingest supplies pre-patched bytes so unrelated frontmatter
  // keeps its authored formatting (and the workspace snapshot stays stable).
  // Only valid when the document already exists; a new document still needs
  // the canonical render.
  assertIdlessDocumentHeld(context, input, existing, absolute, before);
  const after =
    before !== undefined && sourceDocumentOverride !== undefined
      ? sourceDocumentOverride
      : renderSourceDocument(input, entity, before, relative);
  return { absolute, relative, before, after };
}

export async function writeSourceForUpsert(
  input: UpsertInput,
  entity: Readonly<Record<string, unknown>>,
  existing?: Readonly<Record<string, unknown>>,
  context?: OperationContext,
  sourceDocumentOverride?: string,
): Promise<{
  receipt: SourceWriteReceipt;
  rollback: () => Promise<void>;
} | null> {
  const fsPort = context?.fs;
  if (!fsPort) return null;
  const { absolute, relative, before, after } = await renderSourceWrite(
    input,
    entity,
    existing,
    { ...context, fs: fsPort },
    sourceDocumentOverride,
  );
  // Freshness compares file times with the compiled snapshot, so restoring
  // the bytes alone would still make an untouched entity read as stale after
  // a rolled-back write. Snapshot the times (null for a new file) before the
  // publication below.
  const priorTimes = readFileTimes(absolute);
  await fsPort.mkdir(path.dirname(absolute));
  const temporary = `${absolute}.kibi-source-${process.pid}-${randomUUID()}`;
  try {
    await fsPort.writeFile(temporary, after);
    if (fsPort.rename) {
      await fsPort.rename(temporary, absolute);
    } else {
      await fsPort.writeFile(absolute, after);
      await fsPort.unlink?.(temporary).catch(() => undefined);
    }
  } catch (error) {
    // A failed rename must not leak the unique temp file into the authored
    // tree; the published target (if any) is untouched at this point.
    await fsPort.unlink?.(temporary).catch(() => undefined);
    throw error;
  }
  const receipt = {
    path: relative,
    mode: "write" as const,
    beforeHash: before === undefined ? null : digest(before),
    afterHash: digest(after),
    created: before === undefined,
  } satisfies SourceWriteReceipt & { afterHash: string };
  const workspaceRoot = (context as OperationContext).workspaceRoot;
  const pendingReceipt = pendingReceiptPath(workspaceRoot, relative);
  // Snapshot the pending-source receipt before this write republishes it. A
  // commit-time refusal restores the authored bytes, so the receipt must go
  // back to the hash it bound before the write (or disappear again) or the
  // next sync reports hash drift against a file that never changed.
  const priorReceiptBytes = readPendingSourceReceiptBytes(pendingReceipt);
  const rollback = async (): Promise<void> => {
    // Compare before restore: a concurrent writer may have replaced the file
    // after our publication. Never clobber newer bytes; keep the recovery
    // receipt so the next sync reconciles deterministically instead.
    let current: string | undefined;
    try {
      current = await fsPort.readFile(absolute);
    } catch {
      // A vanished file has no newer bytes to protect.
    }
    if (current !== undefined && digest(current) !== digest(after)) {
      writePendingSourceReceipt(workspaceRoot, relative, receipt.afterHash);
      console.warn(
        `Skipped source rollback for ${relative}: file changed after the Kibi write; kept concurrent content and recorded recovery metadata.`,
      );
      return;
    }
    if (before === undefined) {
      if (fsPort.unlink) await fsPort.unlink(absolute);
      else await fsPort.writeFile(absolute, "");
      // A receipt that predates this write (its file was removed outside
      // Kibi) keeps binding the missing source so sync still reports it.
      try {
        if (priorReceiptBytes === null) fs.unlinkSync(pendingReceipt);
        else
          fs.writeFileSync(pendingReceipt, priorReceiptBytes, { mode: 0o600 });
      } catch {
        // The pending receipt is advisory recovery metadata.
      }
    } else {
      const rollbackTemp = `${absolute}.kibi-rollback-${process.pid}-${randomUUID()}`;
      try {
        await fsPort.writeFile(rollbackTemp, before);
        if (fsPort.rename) await fsPort.rename(rollbackTemp, absolute);
        else {
          await fsPort.writeFile(absolute, before);
          await fsPort.unlink?.(rollbackTemp).catch(() => undefined);
        }
      } catch (error) {
        await fsPort.unlink?.(rollbackTemp).catch(() => undefined);
        throw error;
      }
      // The authored bytes are back to `before`; rebind the pending receipt
      // and the file times to the same state they had before this write.
      try {
        if (priorReceiptBytes === null) fs.unlinkSync(pendingReceipt);
        else
          fs.writeFileSync(pendingReceipt, priorReceiptBytes, { mode: 0o600 });
      } catch {
        // The pending receipt is advisory recovery metadata.
      }
      restoreFileTimes(absolute, priorTimes);
    }
  };
  try {
    if (
      before === undefined ||
      fs.existsSync(pendingReceipt) ||
      isUntrackedByGit(workspaceRoot, relative)
    ) {
      writePendingSourceReceipt(workspaceRoot, relative, receipt.afterHash);
    }
  } catch (receiptError) {
    // The source bytes are already published but the caller has not received
    // the rollback handle yet. Unwind the publication here so no failed call
    // ever leaves a half-registered source write behind.
    try {
      await rollback();
    } catch (rollbackError) {
      throw new AggregateError(
        [receiptError, rollbackError],
        `Source published for ${relative}, but pending receipt publication and rollback both failed; recover from the pending-source receipt or restore the authored file manually`,
      );
    }
    throw receiptError;
  }
  return { receipt, rollback };
}

/** Resolve and normalize the canonical authored path for an entity. */
export function canonicalSourcePath(
  context: OperationContext,
  input: UpsertInput,
  entity: Readonly<Record<string, unknown>>,
  existing?: Readonly<Record<string, unknown>>,
): string {
  return path
    .relative(
      context.workspaceRoot,
      sourcePath(context, input, entity, existing),
    )
    .replaceAll(path.sep, "/");
}
