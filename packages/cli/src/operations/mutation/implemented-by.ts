import { readFileSync } from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { describeCodeOrigin } from "@getkibi/agent-core/code-drift";
import {
  codePredatingRecord,
  readEntitySummary,
  workspaceKnowledgeIndex,
} from "@getkibi/agent-core/knowledge-index";
import {
  InputError,
  KbRejection,
  OperationError,
  codedErrorOf,
} from "../../cli-errors.js";
import {
  credentialValueFields,
  credentialValueRefusal,
} from "../../credential-values.js";
import { readMigrationSchema } from "../../plugins/schema-sources.js";
import { loadEntitiesPaged } from "../../public/operations/discovery-entities.js";
import {
  leftOutOfRetry,
  settledInput,
  textsOf,
  withReadings,
} from "../../public/operations/input-forms.js";
import {
  RETRY_REASON,
  type RetryAction,
  placeholder,
  redactedInput,
  retryAction,
} from "../../public/operations/input-recovery.js";
import { distinctActions } from "../../public/operations/result-envelope.js";
import type {
  FilesystemPort,
  OperationContext,
} from "../../public/operations/runtime-types.js";
import type { PrologPort } from "../../public/operations/runtime-types.js";
import { quotable } from "../../public/operations/secret-echo.js";
import type { OperationResult } from "../../public/operations/types.js";
import { matchWorkspaceFiles } from "../../public/proof-sources.js";
import {
  type GranularSymbolCandidate,
  getSymbolRole,
  isAllowedGranularityReason,
} from "../../public/symbol-granularity.js";
import { mintSymbolId } from "../../traceability/symbol-id.js";
import {
  normalizeRepoRelativePath,
  resolveWorkspaceSourceAbsolute,
} from "../../utils/repo-relative-path.js";
import { parseFrontmatter } from "../../utils/yaml-frontmatter.js";
import { noteActions } from "./assumptions.js";
import {
  type CaptureReads,
  captureFollowUp,
  prologCaptureReads,
  relatedCurrentRequirements,
  withRequirementCapture,
} from "./capture.js";
import { configurationOnlyNote } from "./config-links.js";
import {
  BUILT_IN_SOURCE,
  type FileReading,
  type LinkableDeclarations,
  type PluginDeclarations,
  meaningOf,
  pluginDeclarations,
  readContent,
} from "./declarations.js";
import { quantityWarnings } from "./quantity-warnings.js";
import { reasonFieldsMisplacedRefusal } from "./reason-placement.js";
import {
  type MigrationSchema,
  lookupObject,
  objectNames,
  recordsSchemaFile,
} from "./schema-links.js";
import {
  SUPERSEDE_REASON_ISSUE,
  carriedReason,
  supersedeReasons,
} from "./supersede-reason.js";
import type {
  ImplementedByInput,
  ImplementedByLink,
  UpsertInput,
  UpsertPayload,
} from "./types.js";
import {
  RELATIONSHIP_SHAPE_ISSUE,
  normalizeUpsertInput,
  unsourcedRelationships,
} from "./upsert-input.js";
import { buildUpsertRetryForIssues } from "./upsert-retries.js";
import {
  executeUpsert,
  refusedDryRun,
  validateUpsertForCommit,
} from "./upsert.js";

export {
  declaresExactly,
  type PluginDeclarations,
  pluginDeclarations,
} from "./declarations.js";

type ValidatedRequirement = Awaited<
  ReturnType<typeof validateUpsertForCommit>
>["validated"];

const ISSUE = { rule: "implemented_by_unresolved", field: "implementedBy" };

/** A schema that cannot be read: no other symbol would help, so no retry. */
export const SCHEMA_ISSUE = {
  rule: "implemented_by_schema_unreadable",
  field: "implementedBy",
};

function refuse(message: string): never {
  throw new KbRejection("VALIDATION_FAILED", message, [ISSUE]);
}

export function listed(names: readonly string[]): string {
  const shown = names.slice(0, 10);
  const hidden = names.length - shown.length;
  return names.length === 0
    ? "none"
    : `${shown.join(", ")}${hidden > 0 ? `, and ${hidden} more` : ""}`;
}

function entries(input: UpsertInput): readonly ImplementedByInput[] {
  const raw = input.implementedBy as unknown;
  if (!Array.isArray(raw) || raw.length === 0)
    refuse(
      `Upsert of ${input.id} rejected: implementedBy must be a non-empty array of {sourceFile, symbol} entries.`,
    );
  if (input.type !== "req")
    refuse(
      `Upsert of ${input.id} rejected: implementedBy is accepted only on a requirement; link a ${input.type} from its symbol with a relationship instead.`,
    );
  return raw.map((entry, index) => {
    const record = (entry ?? {}) as Record<string, unknown>;
    const sourceFile = record.sourceFile;
    const symbol = record.symbol;
    if (
      typeof sourceFile !== "string" ||
      sourceFile.trim() === "" ||
      typeof symbol !== "string" ||
      symbol.trim() === ""
    )
      refuse(
        `Upsert of ${input.id} rejected: implementedBy[${index}] must name a sourceFile and the symbol declared in it; a whole file is never an implements link.`,
      );
    const coveredBy = record.coveredBy;
    if (
      coveredBy !== undefined &&
      (!Array.isArray(coveredBy) ||
        coveredBy.some((id) => typeof id !== "string" || id.trim() === ""))
    )
      refuse(
        `Upsert of ${input.id} rejected: implementedBy[${index}].coveredBy must be an array of test ids.`,
      );
    const planned = record.planned;
    if (planned !== undefined && typeof planned !== "boolean")
      refuse(
        `Upsert of ${input.id} rejected: implementedBy[${index}].planned must be a boolean.`,
      );
    return {
      sourceFile: sourceFile.trim(),
      symbol: symbol.trim(),
      ...(planned === true ? { planned: true } : {}),
      ...(coveredBy !== undefined
        ? {
            coveredBy: [
              ...new Set((coveredBy as string[]).map((id) => id.trim())),
            ],
          }
        : {}),
    };
  });
}

function similarityScore(requested: string, candidate: string): number {
  const req = requested.toLowerCase();
  const cand = candidate.toLowerCase();
  if (cand === req) return 100;
  if (cand.startsWith(req) || req.startsWith(cand)) return 80;
  if (cand.includes(req) || req.includes(cand)) return 60;
  // Neither name starts the other, so they differ before either ends.
  let shared = 0;
  while (req[shared] === cand[shared]) shared += 1;
  return shared;
}

/**
 * Rank candidate names by similarity to `requested` while preserving the
 * behavioral-first / non-behavioral-second partition.
 */
function rankCandidates(
  names: readonly string[],
  requested: string | undefined,
  behavioralCount?: number,
): readonly string[] {
  if (!requested) return names;
  const sortSlice = (slice: readonly string[]) =>
    [...slice].sort((a, b) => {
      const diff =
        similarityScore(requested, b) - similarityScore(requested, a);
      return diff !== 0 ? diff : a.localeCompare(b);
    });
  if (behavioralCount === undefined) return sortSlice(names);
  return [
    ...sortSlice(names.slice(0, behavioralCount)),
    ...sortSlice(names.slice(behavioralCount)),
  ];
}

/**
 * Every name a declaration goes by: its canonical name, and a bare method
 * name. The canonical name is a key of byName like the others.
 */
function namesOf(
  declaration: GranularSymbolCandidate,
  linkable: LinkableDeclarations,
): Set<string> {
  const names = new Set<string>();
  for (const [name, target] of linkable.byName)
    if (target === declaration) names.add(name);
  return names;
}

type Resolved = Readonly<{
  sourceFile: string;
  /** The declaration's canonical name. */
  symbol: string;
  /** Every name the declaration goes by, to match stored symbols. */
  names: ReadonlySet<string>;
  /** Absent for a schema object, which no extractor declares. */
  candidate?: GranularSymbolCandidate;
  coveredBy: readonly string[];
  pending: boolean;
  /** For a schema object, the schema it is in. */
  schema?: SchemaFile["schema"];
}>;

type SchemaFile = Readonly<{
  relative: string;
  schema: Extract<MigrationSchema, { ok: true }>;
}>;

/** The schema an entry's file is a migration of; nothing for a code file. */
async function schemaFile(
  sourceFile: string,
  requirementId: string,
  context: OperationContext,
  deps: ImplementedByDeps,
): Promise<SchemaFile | undefined> {
  // A path outside the workspace is refused where the file is read.
  if (
    resolveWorkspaceSourceAbsolute(context.workspaceRoot, sourceFile) === null
  )
    return undefined;
  const relative = normalizeRepoRelativePath(
    context.workspaceRoot,
    sourceFile,
  ) as string;
  const schema = await deps.schemaObjects(context.workspaceRoot, relative);
  if (schema === undefined) return undefined;
  if (!schema.ok)
    throw new KbRejection(
      "VALIDATION_FAILED",
      `Upsert of ${requirementId} rejected: implementedBy names ${relative}, a migration of a configured SQL schema, and that schema cannot be read: ${schema.reason}`,
      [SCHEMA_ISSUE],
    );
  return { relative, schema };
}

/** Resolve one entry to exactly one object its schema holds. */
function resolveSchemaObject(
  entry: ImplementedByInput,
  requirementId: string,
  { relative, schema }: SchemaFile,
): Resolved {
  if (entry.planned === true)
    refuse(
      `Upsert of ${requirementId} rejected: implementedBy names ${relative}, a migration of a configured SQL schema, and a schema object cannot be planned. Write the migration that creates ${entry.symbol}, then link it without planned.`,
    );
  const found = lookupObject(schema.objects, entry.symbol);
  if (found.kind !== "object")
    refuse(
      found.kind === "several"
        ? `Upsert of ${requirementId} rejected: implementedBy symbol ${entry.symbol} names ${found.names.length} objects of the schema of ${relative}; name one by its kind too: ${listed(found.names)}.`
        : `Upsert of ${requirementId} rejected: implementedBy symbol ${entry.symbol} is not an object the migrations leave in the schema of ${relative}. Nearest names: ${listed(found.names)}.`,
    );
  const { name, file } = found.object;
  return {
    // The record points at the migration that last changed the object, unless
    // another schema runs that one too: then the named one says which schema.
    sourceFile: schema.shared.has(file) ? relative : file,
    symbol: name,
    names: new Set([name]),
    coveredBy: entry.coveredBy ?? [],
    pending: false,
    schema,
  };
}

/** Reads the file's declarations; a file Kibi cannot read is refused. */
async function readDeclarations(
  sourceFile: string,
  requirementId: string,
  context: OperationContext,
  deps: ImplementedByDeps,
): Promise<FileReading> {
  const absolute = resolveWorkspaceSourceAbsolute(
    context.workspaceRoot,
    sourceFile,
  );
  if (absolute === null)
    refuse(
      `Upsert of ${requirementId} rejected: implementedBy names ${sourceFile}, which is not a file inside the workspace.`,
    );
  // resolveWorkspaceSourceAbsolute resolved it, so the path normalizes.
  const relative = normalizeRepoRelativePath(
    context.workspaceRoot,
    sourceFile,
  ) as string;
  let content: string;
  try {
    const fs = context.fs as FilesystemPort;
    content = await fs.readFile(absolute);
  } catch {
    refuse(
      `Upsert of ${requirementId} rejected: implementedBy names ${relative}, which cannot be read.`,
    );
  }
  return readContent(context.workspaceRoot, relative, content, deps);
}

/**
 * Whether a planned link may wait for `symbol` in a file that exists: its
 * extractor read the file and found no declaration by that name.
 */
function notWrittenYet(read: FileReading, symbol: string): boolean {
  return (
    meaningOf(read, symbol).kind === "absent" && read.plugin?.note === undefined
  );
}

/**
 * The path a planned entry names when nothing is there yet, with the reason
 * no extractor will read it, if there is one. Anything already at the path
 * is read like any implementedBy file.
 */
async function unwrittenTarget(
  sourceFile: string,
  context: OperationContext,
  deps: ImplementedByDeps,
): Promise<
  Readonly<{ relative: string; note?: string | undefined }> | undefined
> {
  const absolute = resolveWorkspaceSourceAbsolute(
    context.workspaceRoot,
    sourceFile,
  );
  // rationale: a path outside the workspace resolves to null, and reading
  // null fails for a reason other than absence, so the answer is the same.
  // Stryker disable next-line ConditionalExpression
  if (absolute === null) return undefined;
  try {
    await (context.fs as FilesystemPort).readFile(absolute);
    return undefined;
  } catch (error) {
    // A directory or an unreadable file is there; only absence is expected.
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") return undefined;
  }
  const relative = normalizeRepoRelativePath(
    context.workspaceRoot,
    sourceFile,
  ) as string;
  if (BUILT_IN_SOURCE.test(relative)) return { relative };
  const { note } = await deps.pluginDeclarations(
    context.workspaceRoot,
    relative,
    "",
  );
  return { relative, note };
}

/** Whether a workspace-relative path lies in the knowledge base directory. */
function inKnowledgeBase(relative: string): boolean {
  return relative === ".kb" || relative.startsWith(".kb/");
}

/** What a file offers an implements link: its names, and whether one resolves. */
export type FileDeclarations = Readonly<{
  /** The workspace-relative path. */
  file: string;
  /** The canonical names an entry may use, behavioral ones first. */
  names: readonly string[];
  /** Whether the symbol resolves to a declaration the link accepts. */
  resolves: (symbol: string) => boolean;
  /** How many leading `names` are behavioral; they rank ahead of the rest. */
  behavioralCount?: number;
  /** A planned entry cannot wait for this path, whatever it names. */
  unplannable?: true;
  /** The names a retry offers for `symbol`, when not all of `names`. */
  choices?: (symbol: string) => readonly string[];
}>;

/**
 * The declarations of `file` that kb_upsert accepts as implementedBy
 * symbols. A file that is not in the workspace or cannot be read is refused
 * as kb_upsert refuses it. For a planned entry, a symbol also resolves when
 * the link may wait for it, and a path it cannot wait for is reported.
 */
export async function fileDeclarations(
  file: string,
  requirementId: string,
  context: OperationContext,
  deps: ImplementedByDeps = IMPLEMENTED_BY_DEPS,
  planned = false,
): Promise<FileDeclarations> {
  const unplannable = (relative: string): FileDeclarations => ({
    file: relative,
    names: [],
    resolves: () => false,
    unplannable: true,
  });
  const migration = await schemaFile(file, requirementId, context, deps);
  if (migration !== undefined) {
    const { objects } = migration.schema;
    return {
      file: migration.relative,
      names: objectNames(objects),
      resolves: (symbol) => lookupObject(objects, symbol).kind === "object",
      choices: (symbol) => {
        const found = lookupObject(objects, symbol);
        return found.kind === "object" ? [found.object.name] : found.names;
      },
    };
  }
  if (planned) {
    const target = await unwrittenTarget(file, context, deps);
    if (target !== undefined)
      return target.note !== undefined || inKnowledgeBase(target.relative)
        ? unplannable(target.relative)
        : { file: target.relative, names: [], resolves: () => true };
  }
  let read: FileReading;
  try {
    read = await readDeclarations(file, requirementId, context, deps);
  } catch (error) {
    if (planned && error instanceof KbRejection) return unplannable(file);
    throw error;
  }
  if (
    planned &&
    (inKnowledgeBase(read.relative) || read.plugin?.note !== undefined)
  )
    return unplannable(read.relative);
  return {
    file: read.relative,
    names: read.linkable.names,
    behavioralCount: read.linkable.behavioralCount,
    resolves: (symbol) =>
      read.linkable.byName.has(symbol) ||
      (planned && notWrittenYet(read, symbol)),
  };
}

/** At most this many declarations a retry's placeholder names. */
const MAX_CHOICES = 8;

/**
 * The symbol a retry names: always a placeholder listing the file's
 * declarations, even when there is one, because Kibi never picks the
 * declaration that implements a rule.
 */
export function symbolChoice(
  names: readonly string[],
  requested?: string,
  behavioralCount?: number,
): string {
  const ranked = rankCandidates(names, requested, behavioralCount);
  return placeholder(
    ranked.length === 0
      ? "a declaration in that file that implements it"
      : `one of ${ranked.slice(0, MAX_CHOICES).join(", ")}`,
  );
}

/** Whether a refusal is kb_upsert's, for an implementedBy symbol that does not resolve. */
export function isUnresolvedSymbol(error: unknown): boolean {
  return error instanceof KbRejection && namesUnresolvedSymbol(error.issues);
}

function namesUnresolvedSymbol(issues: KbRejection["issues"]): boolean {
  return issues.some((issue) => issue.rule === ISSUE.rule);
}

/**
 * Resolve one entry to exactly one granular declaration of its file: the
 * declaration must exist under that name, and must not be coarse (a class
 * whose behavior lives in its methods is refused with the methods to link).
 */
export async function resolveEntry(
  entry: ImplementedByInput,
  requirementId: string,
  context: OperationContext,
  deps: ImplementedByDeps,
): Promise<Resolved> {
  const pending = (relative: string): Resolved => ({
    sourceFile: relative,
    symbol: entry.symbol,
    names: new Set([entry.symbol]),
    candidate: { name: entry.symbol, kind: "function" },
    coveredBy: entry.coveredBy ?? [],
    pending: true,
  });
  const migration = await schemaFile(
    entry.sourceFile,
    requirementId,
    context,
    deps,
  );
  if (migration !== undefined)
    return resolveSchemaObject(entry, requirementId, migration);
  if (entry.planned === true) {
    const absolute = resolveWorkspaceSourceAbsolute(
      context.workspaceRoot,
      entry.sourceFile,
    );
    if (absolute !== null) {
      const relative = normalizeRepoRelativePath(
        context.workspaceRoot,
        entry.sourceFile,
      ) as string;
      if (inKnowledgeBase(relative))
        refuse(
          `Upsert of ${requirementId} rejected: implementedBy names ${relative}, which is inside .kb/ rather than a source file.`,
        );
      const target = await unwrittenTarget(entry.sourceFile, context, deps);
      if (target !== undefined) {
        if (target.note !== undefined)
          refuse(
            `Upsert of ${requirementId} rejected: implementedBy names ${relative}, which no symbol extractor reads. ${target.note}`,
          );
        return pending(relative);
      }
    }
  }
  const read = await readDeclarations(
    entry.sourceFile,
    requirementId,
    context,
    deps,
  );
  const { relative, linkable, plugin } = read;
  const meaning = meaningOf(read, entry.symbol);
  if (meaning.kind === "declaration")
    return {
      sourceFile: relative,
      symbol: meaning.declaration.name,
      names: namesOf(meaning.declaration, linkable),
      candidate: meaning.declaration,
      coveredBy: entry.coveredBy ?? [],
      pending: false,
    };
  if (entry.planned === true && notWrittenYet(read, entry.symbol))
    return pending(relative);
  if (meaning.kind === "coarse")
    refuse(
      `Upsert of ${requirementId} rejected: implementedBy symbol ${entry.symbol} in ${relative} is a coarse link; link the declarations that implement the requirement instead. Candidates: ${listed(meaning.candidates)}.`,
    );
  refuse(
    meaning.kind === "several"
      ? `Upsert of ${requirementId} rejected: implementedBy symbol ${entry.symbol} names ${meaning.candidates.length} declarations in ${relative}; name one as Class.method. Candidates: ${listed(meaning.candidates)}.`
      : `Upsert of ${requirementId} rejected: implementedBy symbol ${entry.symbol} resolves to no declaration in ${relative}. Candidates: ${listed(rankCandidates(linkable.names, entry.symbol, linkable.behavioralCount))}.${plugin?.note === undefined ? "" : ` ${plugin.note}`}${/\.sql$/i.test(relative) ? " To link an object of a SQL schema, such as a table or a policy, list its migrations in an entry of package.json#kibi.schemas." : ""}`,
  );
}

/** kb_upsert always returns its payload; a result without one is a fault. */
function payloadOf(result: OperationResult<UpsertPayload>): UpsertPayload {
  const payload = result.structuredContent;
  if (payload === undefined) throw new Error("kb_upsert returned no payload");
  return payload;
}

type SymbolStep = Readonly<{ link: ImplementedByLink; input: UpsertInput }>;

/**
 * Whether a stored record's file is where `entry` was resolved: the same file,
 * or for a schema object any migration of its schema.
 */
function sameDeclarationFile(
  stored: string,
  entry: Resolved,
  workspaceRoot: string,
): boolean {
  const file = normalizeRepoRelativePath(workspaceRoot, stored);
  return entry.schema === undefined
    ? file === entry.sourceFile
    : // rationale: equivalent, a path outside the workspace records nothing.
      // Stryker disable next-line ConditionalExpression
      file !== null && recordsSchemaFile(workspaceRoot, file, entry.schema);
}

/**
 * The symbol upsert each resolved entry needs: the stored symbol entity of
 * that declaration gets the implements link added, and a declaration the KB
 * has no symbol for gets a new symbol entity named after its file and name.
 */
async function symbolSteps(
  requirementId: string,
  resolved: readonly Resolved[],
  context: OperationContext,
  deps: ImplementedByDeps,
): Promise<SymbolStep[]> {
  const stored = await deps.storedSymbols(context);
  const taken = new Set(stored.map((entity) => String(entity.id)));
  const steps: SymbolStep[] = [];
  for (const entry of resolved) {
    const matches = stored.filter(
      (entity) =>
        entry.names.has(entity.title as string) &&
        typeof entity.sourceFile === "string" &&
        sameDeclarationFile(entity.sourceFile, entry, context.workspaceRoot),
    );
    if (matches.length > 1)
      refuse(
        `Upsert of ${requirementId} rejected: implementedBy symbol ${entry.symbol} in ${entry.sourceFile} has several symbol entities (${matches.map((entity) => String(entity.id)).join(", ")}); link the one that implements the requirement with a relationship.`,
      );
    // Every link starts at the symbol, whose id is known below.
    const links = [
      { type: "implements", to: requirementId },
      ...entry.coveredBy.map((test) => ({ type: "covered_by", to: test })),
    ];
    const existing = matches[0];
    if (existing !== undefined) {
      const id = String(existing.id);
      // A stored record whose declaration is gone waits for it again, like a
      // new one. A record with a granularity reason names the file on purpose.
      const awaits =
        entry.pending &&
        !isAllowedGranularityReason(existing.granularity_reason);
      const status = awaits ? "pending" : existing.status;
      // A schema object's record follows the object to the migration that
      // last changed it, so its file does not tell when it was linked.
      // A code record is only found in the file its entry names.
      const moved =
        normalizeRepoRelativePath(
          context.workspaceRoot,
          existing.sourceFile as string,
        ) !== entry.sourceFile;
      steps.push({
        link: {
          sourceFile: entry.sourceFile,
          symbol: entry.symbol,
          symbolId: id,
          created: false,
          ...(status === "pending" ? { pending: true as const } : {}),
        },
        input: {
          type: "symbol",
          id,
          properties: {
            title: String(existing.title),
            ...(typeof status === "string" ? { status } : {}),
            ...(moved ? { sourceFile: entry.sourceFile } : {}),
          },
          relationships: links.map((link) => ({
            type: link.type,
            from: id,
            to: link.to,
          })),
        },
      });
      continue;
    }
    const id = mintSymbolId(entry.sourceFile, entry.symbol, taken);
    const role =
      entry.candidate === undefined
        ? "unknown"
        : getSymbolRole(entry.candidate);
    steps.push({
      link: {
        sourceFile: entry.sourceFile,
        symbol: entry.symbol,
        symbolId: id,
        created: true,
        ...(entry.pending ? { pending: true as const } : {}),
      },
      input: {
        type: "symbol",
        id,
        properties: {
          title: entry.symbol,
          sourceFile: entry.sourceFile,
          status: entry.pending ? "pending" : "active",
          ...(role !== "unknown" ? { symbol_role: role } : {}),
        },
        relationships: links.map((link) => ({
          type: link.type,
          from: id,
          to: link.to,
        })),
      },
    });
  }
  return steps;
}

type SourceWrite = NonNullable<UpsertPayload["sourceWrites"]>[number];

/**
 * The result of the requirement write with a symbol write folded in: the
 * counts add up, and each written file is reported once, from its state
 * before the first write to its state after the last.
 */
function mergedPayload(
  into: UpsertPayload,
  symbol: UpsertPayload,
): UpsertPayload {
  const writes = new Map<string, SourceWrite>();
  for (const write of [
    ...(into.sourceWrites ?? []),
    ...(symbol.sourceWrites ?? []),
  ]) {
    const earlier = writes.get(write.path);
    writes.set(
      write.path,
      earlier === undefined
        ? write
        : {
            ...write,
            beforeHash: earlier.beforeHash,
            created: earlier.created,
          },
    );
  }
  return {
    ...into,
    created: into.created + symbol.created,
    updated: into.updated + symbol.updated,
    relationships_created:
      into.relationships_created + symbol.relationships_created,
    warnings: [...into.warnings, ...symbol.warnings],
    ...(writes.size > 0 ? { sourceWrites: [...writes.values()] } : {}),
  };
}

/** The property a partial failure names the requirement it already wrote by. */
export const WRITTEN_REQUIREMENT = "writtenRequirement";

/** The requirement a failed write already wrote, if the failure says so. */
export function writtenRequirementOf(error: unknown): string | undefined {
  const value =
    error !== null && typeof error === "object"
      ? (error as Record<string, unknown>)[WRITTEN_REQUIREMENT]
      : undefined;
  return typeof value === "string" ? value : undefined;
}

/**
 * A symbol write that failed after the requirement was written, reported
 * with what is left to do. A coded failure keeps its code and whether a
 * retry may succeed, and a refusal stays a refusal; each carries the id it
 * wrote (writtenRequirementOf), so a caller that would write a new
 * requirement on a retry, such as kb_record, does not offer one.
 */
function partialFailure(id: string, message: string, error: unknown): Error {
  const coded = codedErrorOf(error);
  let failure: Error;
  if (error instanceof KbRejection)
    failure = new KbRejection(error.code, message, error.issues);
  else if (coded === null) failure = new Error(message, { cause: error });
  else {
    failure =
      (error as Error).name === "InputError"
        ? new InputError(coded.code, message)
        : new OperationError(coded.code, message, coded.retryable);
    failure.cause = error;
  }
  Object.defineProperty(failure, WRITTEN_REQUIREMENT, { value: id });
  return failure;
}

/** The writes and reads executeUpsertRequest composes, replaceable in tests. */
export type ImplementedByDeps = Readonly<{
  execute: typeof executeUpsert;
  validate: typeof validateUpsertForCommit;
  storedSymbols: (
    context: OperationContext,
  ) => Promise<readonly Record<string, unknown>[]>;
  /** What the capture steps read; none without a store. */
  captureReads: (context: OperationContext) => CaptureReads | undefined;
  /** The requirement's quantity-duplicate warnings once its code is linked. */
  quantityWarnings: typeof quantityWarnings;
  /** Declarations of a non-TypeScript file, read by the project's plugin. */
  pluginDeclarations: typeof pluginDeclarations;
  /** The schema a file is a migration of, read by the SQL plugin. */
  schemaObjects: (
    workspaceRoot: string,
    file: string,
  ) => Promise<MigrationSchema | undefined>;
}>;

export const IMPLEMENTED_BY_DEPS: ImplementedByDeps = {
  execute: executeUpsert,
  validate: validateUpsertForCommit,
  quantityWarnings,
  pluginDeclarations,
  schemaObjects: (workspaceRoot, file) =>
    readMigrationSchema(
      workspaceRoot,
      file,
      matchWorkspaceFiles.bind(null, workspaceRoot),
    ),
  // kb_upsert requires Prolog, so the operation runtime always supplies it.
  storedSymbols: (context) =>
    loadEntitiesPaged(context.prolog as PrologPort, "symbol"),
  captureReads: (context) =>
    context.prolog === undefined
      ? undefined
      : prologCaptureReads(context.prolog),
};

/**
 * The corrected call for a refusal, where Kibi can make the fix itself: a
 * firm decision gets a placeholder for the human words it needs, and an
 * implementedBy symbol that does not resolve gets a placeholder listing
 * the file's declarations. Any other failure,
 * and a refusal that already carries a retry, has none.
 */
export async function upsertRetry(
  error: KbRejection,
  input: UpsertInput,
  context: OperationContext,
  deps: ImplementedByDeps,
): Promise<RetryAction | undefined> {
  return retryForIssues(error.issues, input, context, deps);
}

/** The corrected call for the issues a refusal names. */
async function retryForIssues(
  issues: KbRejection["issues"],
  input: UpsertInput,
  context: OperationContext,
  deps: ImplementedByDeps,
): Promise<RetryAction | undefined> {
  return buildUpsertRetryForIssues(issues, {
    input,
    context,
    resolveFileDeclarations: (sourceFile, requirementId, planned) =>
      fileDeclarations(sourceFile, requirementId, context, deps, planned).catch(
        () => undefined,
      ),
    symbolChoice,
  });
}

/**
 * `action`, judged against what was sent, less what a rewrite moved whole to
 * another place of the retry: a fact upsert carried into its requirement's
 * plannedFacts, and reversed implements rows carried into implementedBy.
 */
function judgedRetry(
  input: UpsertInput,
  action: RetryAction | undefined,
  message: string,
): { retry: RetryAction | undefined; line: string | undefined } {
  // Only the source-mismatch retry turns a fact upsert into a requirement
  // upsert holding plannedFacts, and it does so only when it carries all of it.
  if (
    input.type === "fact" &&
    action?.input.type === "req" &&
    action.input.plannedFacts !== undefined
  )
    return { retry: action, line: undefined };
  return leftOutOfRetry(sentBeyondRewrite(input, action), action, message);
}

const ROW_FIELDS = new Set(["type", "from", "to"]);

/**
 * The call as sent, without the relationship rows a retry carries as
 * implementedBy. A row holding anything beside type, from and to stays, so
 * what implementedBy has no place for is named.
 */
function sentBeyondRewrite(
  input: UpsertInput,
  action: RetryAction | undefined,
): Record<string, unknown> {
  const sent = input as unknown as Record<string, unknown>;
  const links = (value: unknown) => (Array.isArray(value) ? value.length : 0);
  if (links(action?.input.implementedBy) <= links(input.implementedBy))
    return sent;
  // Only a call that sent relationships is rewritten into implementedBy.
  const rows = input.relationships as NonNullable<UpsertInput["relationships"]>;
  const beyond = rows.filter((row) =>
    Object.keys(row).some((key) => !ROW_FIELDS.has(key)),
  );
  // An empty list would itself be named as left out.
  return { ...sent, relationships: beyond.length ? beyond : undefined };
}

/**
 * A refusal whose own retry is a firm requirement's kb_supersede: the inner
 * write never saw implementedBy, and kb_supersede takes no code links, so
 * that retry cannot carry it. The refusal names it instead of dropping it silently.
 */
function withImplementedByNamed(
  error: KbRejection,
  input: UpsertInput,
): KbRejection {
  const retry = error.retry as RetryAction;
  const sent = (input as { implementedBy?: unknown }).implementedBy;
  // An empty implementedBy is refused before the write, so any array here
  // names code.
  if (retry.operation !== "kb_supersede" || !Array.isArray(sent)) return error;
  const note =
    "It leaves out implementedBy, which you sent: link the code to the new requirement after superseding.";
  return new KbRejection(error.code, `${error.message} ${note}`, error.issues, {
    ...retry,
    reason: `${retry.reason} ${note}`,
  });
}

/** A refusal with its corrected call, or the refusal as it is. */
async function withUpsertRetry(
  error: unknown,
  input: UpsertInput,
  context: OperationContext,
  deps: ImplementedByDeps,
): Promise<unknown> {
  if (!(error instanceof KbRejection)) return error;
  if (error.retry !== undefined) return withImplementedByNamed(error, input);
  const candidate = await upsertRetry(error, input, context, deps);
  const { retry: action, line } = judgedRetry(input, candidate, error.message);
  if (action === undefined) return error;
  return new KbRejection(
    error.code,
    line === undefined ? error.message : `${error.message} ${line}`,
    error.issues,
    action,
  );
}

/**
 * A dry run that finds the payload invalid lists the corrected call as its
 * next action, so a preview refuses with the same retry the write would.
 */
export async function withDryRunRetry(
  result: OperationResult<UpsertPayload>,
  input: UpsertInput,
  context: OperationContext,
  deps: ImplementedByDeps,
): Promise<OperationResult<UpsertPayload>> {
  const payload = result.structuredContent as unknown as
    | {
        valid?: boolean;
        rejection?: { issues: KbRejection["issues"] };
      }
    | undefined;
  if (payload?.valid !== false || payload.rejection === undefined)
    return result;
  const candidate = await retryForIssues(
    payload.rejection.issues,
    input,
    context,
    deps,
  );
  const { retry: action, line } = judgedRetry(
    input,
    candidate,
    textsOf([result.content, result.structuredContent]),
  );
  return action === undefined
    ? result
    : {
        ...result,
        structuredContent: {
          ...result.structuredContent,
          nextActions: [
            {
              operation: action.operation,
              input: action.input,
              reason:
                line === undefined ? action.reason : `${action.reason} ${line}`,
              required: true,
            },
          ],
        } as unknown as UpsertPayload,
      };
}

/** A requirement's properties Kibi derives: a value sent is replaced. */
const DERIVED_PROPERTIES = [
  "logic_claims",
  "semantic_inventory_version",
  "semantic_source_field",
  "semantic_source_hash",
];

/**
 * One line for each value of the call that this write alone puts nowhere: prose
 * sent with a symbol, which .kb/symbols.yaml holds no body for, and a derived
 * property sent with another value.
 */
function unwrittenValues(
  input: UpsertInput,
  result: OperationResult<UpsertPayload>,
  workspaceRoot: string,
): string[] {
  if (input.dryRun === true) return [];
  const document = result.structuredContent?.sourceWrites?.find((write) =>
    /\.mdx?$/i.test(write.path),
  )?.path;
  const lines: string[] = [];
  if (
    input.type === "symbol" &&
    input.document?.body !== undefined &&
    document === undefined
  )
    lines.push("document.body ignored: a symbol record holds no prose");
  if (input.type === "req" && document !== undefined) {
    const properties: Record<string, unknown> = input.properties ?? {};
    const sent = DERIVED_PROPERTIES.filter(
      (name) => properties[name] !== undefined,
    );
    // The front matter of the authored document the write left.
    const held: Record<string, unknown> =
      sent.length === 0
        ? {}
        : parseFrontmatter(
            readFileSync(path.resolve(workspaceRoot, document), "utf8"),
          ).data;
    for (const name of sent)
      if (!isDeepStrictEqual(held[name], properties[name]))
        lines.push(`properties.${name} ignored: Kibi derives it`);
  }
  return lines;
}

/**
 * kb_upsert as requested, with a relationship written as {type, target} (the
 * `.kb` manifests' shape) read as {from, to, type} when the entity can start
 * it, and refused with the {from, to, type} retry when it cannot. The result
 * lists each rewrite as aliasesApplied.
 */
export async function executeUpsertRequest(
  given: UpsertInput,
  context: OperationContext,
  deps: ImplementedByDeps = IMPLEMENTED_BY_DEPS,
): Promise<OperationResult<UpsertPayload>> {
  // Refused first, so no later answer repeats the value.
  const secrets = credentialValueFields(given);
  if (secrets.length > 0) {
    const secretRefusal = credentialValueRefusal(
      secrets,
      retryAction(
        "kb_upsert",
        given as unknown as Record<string, unknown>,
        RETRY_REASON,
      ),
    );
    if (given.dryRun === true) return refusedDryRun(secretRefusal);
    throw secretRefusal;
  }
  const normalized = normalizeUpsertInput(
    given as unknown as Record<string, unknown>,
  );
  const input = settledInput<UpsertInput>(normalized);
  const unreachable = unsourcedRelationships(normalized.input);
  // A reason sent inside properties is a placement error, judged on the input
  // as sent: the corrected input is that input with the field moved.
  let refusal = reasonFieldsMisplacedRefusal(normalized.input);
  if (refusal === undefined && unreachable.length > 0)
    refusal = new KbRejection(
      "VALIDATION_FAILED",
      `Upsert of ${input.id} rejected: ${unreachable.join("; ")}. Send each relationship as {from, to, type}.`,
      [RELATIONSHIP_SHAPE_ISSUE],
    );
  if (refusal !== undefined) {
    if (input.dryRun === true)
      return withDryRunRetry(refusedDryRun(refusal), input, context, deps);
    throw await withUpsertRetry(refusal, input, context, deps);
  }
  const result = await writeUpsertRequest(input, context, deps);
  return withReadings(
    result,
    [
      ...normalized.applied,
      ...unwrittenValues(input, result, context.workspaceRoot),
    ],
    input,
  );
}

/** The most predating-code warnings one write reports. */
const MAX_PREDATING_WARNINGS = 3;

/**
 * A warning for each current firm requirement related to the written one
 * (on its terms, or already implemented by a symbol it names) whose
 * implementing code got its current behaviour before that requirement was
 * recorded. The write's own contradiction outcome compares records, so two
 * records that agree can both disagree with the code.
 */
export function predatingCodeWarnings(
  workspaceRoot: string,
  input: UpsertInput,
  related: readonly string[],
): string[] {
  const linked = implementedRequirementsOfInput(workspaceRoot, input);
  return [...new Set([...related, ...linked])]
    .filter((id) => id !== input.id)
    .flatMap((id) => {
      const history = codePredatingRecord(
        workspaceRoot,
        readEntitySummary(workspaceRoot, id),
      );
      return history === undefined
        ? []
        : [
            `${id} is firm, and ${history.file} got its current behaviour in ${describeCodeOrigin(history)} before ${id} was recorded. A no-conflict outcome compares records, not code: that ${input.id} agrees with ${id} does not show the code does what either says. Name ${history.commit} when you tell the person about ${id}.`,
          ];
    })
    .slice(0, MAX_PREDATING_WARNINGS);
}

/** The requirements already implemented by the symbols a write names. */
function implementedRequirementsOfInput(
  workspaceRoot: string,
  input: UpsertInput,
): string[] {
  // rationale: the ids read here only choose which records to check, so an
  // id that names no requirement adds no warning.
  // Stryker disable ArrayDeclaration
  const named = Array.isArray(input.implementedBy)
    ? (input.implementedBy as { sourceFile?: unknown; symbol?: unknown }[])
    : [];
  return named.flatMap((entry) => {
    const relative = normalizeRepoRelativePath(
      workspaceRoot,
      String(entry.sourceFile),
    );
    // rationale: a path outside the workspace names no indexed file, so
    // looking it up finds nothing either.
    // Stryker disable next-line ConditionalExpression
    if (!relative) return [];
    const symbols =
      workspaceKnowledgeIndex(workspaceRoot)?.files[relative] ?? [];
    return symbols
      .filter((symbol) => symbol.title === String(entry.symbol))
      .flatMap((symbol) => symbol.implements);
  });
  // Stryker restore ArrayDeclaration
}

/**
 * The canonical kb_upsert: `why` and the statement applied to a requirement
 * (withRequirementCapture), its implementedBy links written with it, and a
 * written requirement's result completed with the steps left as nextActions
 * and the current requirements on the same terms.
 */
async function writeUpsertRequest(
  input: UpsertInput,
  context: OperationContext,
  deps: ImplementedByDeps,
): Promise<OperationResult<UpsertPayload>> {
  const reads = deps.captureReads(context);
  const captured = await withRequirementCapture(input, context, reads);
  const result = await executeLinkedUpsert(captured, context, deps).catch(
    async (error: unknown) => {
      throw await withUpsertRetry(error, input, context, deps);
    },
  );
  if (captured.dryRun === true)
    return withDryRunRetry(result, input, context, deps);
  if (captured.type !== "req") return result;
  const payload = payloadOf(result);
  // A write that needs repair already names its own next steps.
  if (payload.status === "committed_with_repairs") return result;
  // The write is committed: a store that fails a follow-up read leaves the
  // result as the write returned it.
  const followUp = await captureFollowUp(
    captured,
    payload,
    context,
    reads,
  ).catch(() => ({
    warnings: payload.warnings,
    nextActions: [],
    approvalsNeeded: [],
  }));
  const related = await relatedCurrentRequirements(captured, context, reads);
  // Linked only to settings: the code that reads them is named, so the one
  // that applies the rule gets linked too.
  const configNote = configurationOnlyNote(context.workspaceRoot, captured.id);
  const configActions =
    configNote === undefined ? [] : noteActions([configNote]);
  const predating = predatingCodeWarnings(context.workspaceRoot, captured, [
    ...related.map((requirement) => requirement.id),
  ]);
  return {
    ...result,
    content: [
      ...result.content,
      ...(followUp.nextActions.length > 0
        ? [
            {
              type: "text" as const,
              // Spelled out in the text: Cursor, Gemini CLI and other
              // text-only hosts never show the model structuredContent.
              text: [
                `Left before kb_check passes: ${followUp.nextActions.length} step(s), also in nextActions:`,
                ...followUp.nextActions.map(
                  (action, index) =>
                    `${index + 1}. ${action.operation} (${action.code}): ${action.reason} Input: ${JSON.stringify(redactedInput(action.input))}`,
                ),
              ].join("\n"),
            },
          ]
        : []),
      ...(followUp.approvalsNeeded.length > 0
        ? [
            {
              type: "text" as const,
              text: [
                "Only the person can settle these; put them to the person in one question, not one per check result (also in approvalsNeeded):",
                ...followUp.approvalsNeeded.map(
                  (approval, index) =>
                    `${index + 1}. ${approval.ask}${approval.alternative ? " (only instead of the step it replaces)" : ""}`,
                ),
              ].join("\n"),
            },
          ]
        : []),
      ...(related.length > 0
        ? [
            {
              type: "text" as const,
              text: `Current requirements on the same terms: ${related.map((requirement) => requirement.id).join(", ")}. If ${captured.id} replaces one, add a supersedes link to it and close it.`,
            },
          ]
        : []),
      ...(predating.length > 0
        ? [{ type: "text" as const, text: predating.join("\n") }]
        : []),
    ],
    structuredContent: {
      ...payload,
      warnings: [
        ...followUp.warnings,
        ...(configNote === undefined ? [] : [configNote]),
        ...predating,
      ],
      ...(followUp.nextActions.length +
        (payload.nextActions?.length ?? 0) +
        configActions.length >
      0
        ? {
            nextActions: distinctActions([
              ...(payload.nextActions ?? []),
              ...followUp.nextActions,
              ...configActions,
            ]),
          }
        : {}),
      ...(followUp.approvalsNeeded.length > 0
        ? { approvalsNeeded: followUp.approvalsNeeded }
        : {}),
      ...(related.length > 0 ? { relatedRequirements: related } : {}),
    },
  };
}

/**
 * kb_upsert with implementedBy: resolve every entry and validate the
 * requirement and each symbol write (the symbols against the requirement as
 * it will be) before anything is written, then write the requirement and
 * the symbols in order. A write without implementedBy is executeUpsert.
 */
async function executeLinkedUpsert(
  input: UpsertInput,
  context: OperationContext,
  deps: ImplementedByDeps,
): Promise<OperationResult<UpsertPayload>> {
  if (input.implementedBy === undefined) return deps.execute(input, context);
  const wanted = entries(input);
  const { implementedBy: _implementedBy, ...requirement } = input;
  const resolved: Resolved[] = [];
  const seen = new Map<string, number>();
  for (const entry of wanted) {
    const declaration = await resolveEntry(entry, input.id, context, deps);
    // Two entries naming one declaration (another spelling of the path or
    // of a method name) record one link. A schema object is one declaration
    // of its entry, whichever of its migrations was named.
    const key =
      declaration.schema === undefined
        ? `${declaration.sourceFile}\0${declaration.symbol}`
        : JSON.stringify([declaration.schema.entry, declaration.symbol]);
    const at = seen.get(key);
    if (at === undefined) {
      seen.set(key, resolved.length);
      resolved.push(declaration);
    } else if (declaration.schema !== undefined) {
      const first = resolved[at] as Resolved;
      const coveredBy = [...first.coveredBy, ...declaration.coveredBy];
      resolved[at] = { ...first, coveredBy: [...new Set(coveredBy)] };
    }
  }
  const steps = await symbolSteps(input.id, resolved, context, deps);

  const { dryRun: _dryRun, ...commitRequirement } = requirement;
  const links = steps.map((step) => step.link);
  // Set by validateSymbols, which every write runs before it executes.
  let checkedRequirement!: ValidatedRequirement;
  const validateSymbols = async () => {
    const checked = await deps.validate(commitRequirement, context);
    checkedRequirement = checked.validated;
    const staged = {
      entities: new Map([[input.id, checked.validated.entity]]),
      relationships: [...checked.validated.relationships],
    };
    for (const step of steps)
      await deps.validate(step.input, context, { staged });
  };

  if (input.dryRun === true) {
    // The requirement's own preview decides first; its symbol writes are
    // judged only against a requirement that would be accepted.
    const preview = await deps.execute(requirement, context);
    const previewed = payloadOf(preview) as UpsertPayload & { valid?: boolean };
    if (previewed.valid === false) return preview;
    await validateSymbols();
    return {
      ...preview,
      structuredContent: { ...previewed, implementedBy: links },
    };
  }
  await validateSymbols();
  const result = await deps.execute(requirement, context);
  const payload = payloadOf(result);
  const written: ImplementedByLink[] = [];
  let merged = payload;
  for (const step of steps) {
    try {
      merged = mergedPayload(
        merged,
        payloadOf(await deps.execute(step.input, context)),
      );
      written.push(step.link);
    } catch (error) {
      const remaining = steps.slice(written.length).map((left) => left.input);
      throw partialFailure(
        input.id,
        `${String(quotable(input.id))} was written, and ${written.length} of ${steps.length} implementedBy link(s) with it; linking ${step.link.symbol} in ${step.link.sourceFile} failed: ${error instanceof Error ? error.message : String(error)}. Upsert the remaining symbol payloads to finish: ${JSON.stringify(redactedInput(remaining))}`,
        error,
      );
    }
  }
  // The requirement's quantity warnings were read before its symbols linked
  // it to their code, so a twin that shares that code is named only now.
  const linkedWarnings = deps.quantityWarnings({
    type: input.type,
    id: input.id,
    entity: checkedRequirement.entity,
    relationships: checkedRequirement.relationships,
    workspaceRoot: context.workspaceRoot,
  });
  const added = linkedWarnings.filter(
    (warning) => !merged.warnings.includes(warning),
  );
  return {
    ...result,
    content: [
      ...result.content,
      {
        type: "text",
        text: `Linked ${written.length} implementing symbol(s): ${written.map((link) => `${link.symbolId}${link.created ? " (new)" : ""}`).join(", ")}.`,
      },
    ],
    structuredContent: {
      ...merged,
      warnings: [...merged.warnings, ...added],
      implementedBy: written,
    },
  };
}
