import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { isCliTraceOrDebugEnabled } from "../env.js";

export function skipNonIntegerFactNumber(
  field: string,
  value: number,
): boolean {
  return field === "value_int" && !Number.isInteger(value);
}
import type {
  ExtractedEntity,
  ExtractedRelationship,
  ExtractionResult,
} from "../extractors/markdown.js";
import { PrologProcess } from "../prolog.js";
import {
  escapeAtom,
  toPrologAtom,
  toPrologNumber,
  toPrologString,
} from "../prolog/codec.js";
import {
  PROJECTION_CACHE_SNAPSHOT_FILE,
  type ProjectedEntity,
  type ProjectionCache,
  type ProjectionDelta,
  currentProjectionCacheKey,
  discardProjectionFile,
  ensurePrivateCacheDirectory,
  projectionDelta,
  projectionSnapshotTemporary,
  readProjectionCache,
  writeProjectionCache,
} from "./projection-cache.js";
import type { ExtractedSymbol } from "./symbol-extract";

export interface TempKbContext {
  tempDir: string;
  kbPath: string;
  overlayPath: string;
  prolog: PrologProcess;
}

const prologByTempDir = new Map<string, PrologProcess>();
const cleanupByTempDir = new Map<string, () => void>();
const cleanedTempDirs = new Set<string>();

/**
 * Reset module state - used by tests to clear state between test runs.
 * This is necessary because module-level Maps/Sets persist across tests.
 */
export function resetModuleState(): void {
  // Terminate all tracked prolog processes
  for (const prolog of prologByTempDir.values()) {
    void prolog.terminate().catch(() => {});
  }
  prologByTempDir.clear();
  cleanupByTempDir.clear();
  cleanedTempDirs.clear();
}

// Factory function for creating PrologProcess instances.
// Default uses the imported PrologProcess. Tests can override via _setPrologFactory
// to bypass mock.module() pollution from other test files.
const defaultPrologFactory = (opts: {
  timeout: number;
  oneShot: false;
  saveAfterWrites: false;
}) => new PrologProcess(opts);
let _createProlog = defaultPrologFactory;

/**
 * Override the PrologProcess factory — used by tests to inject the real constructor
 * when mock.module() has replaced the module-level binding. Without an
 * argument it restores the default.
 */
export function _setPrologFactory(
  factory: (opts: {
    timeout: number;
    oneShot: false;
    saveAfterWrites: false;
  }) => PrologProcess = defaultPrologFactory,
): void {
  _createProlog = factory;
}
const FACT_ATOM_FIELDS = new Set([
  "fact_kind",
  "operator",
  "value_type",
  "polarity",
]);
const FACT_STRING_FIELDS = new Set([
  "subject_key",
  "property_key",
  "value_string",
  "unit",
  "scope",
  "valid_from",
  "valid_to",
  "canonical_key",
  "claim_key",
  "claim_text",
  "dimension_waiver",
  "dimension_waiver_approved_by",
  "case_waiver",
  "case_waiver_approved_by",
  "predicate_name",
  "predicate_namespace",
  "rule_hash",
  "rule_schema_id",
  "rule_name",
  "semantic_key",
]);
const FACT_NUMBER_FIELDS = new Set([
  "value_int",
  "value_number",
  "predicate_arity",
  "claim_span_start",
  "claim_span_end",
]);
const FACT_BOOLEAN_FIELDS = new Set(["value_bool", "closed_world"]);
const FACT_STRING_ARRAY_FIELDS = new Set([
  "argument_names",
  "argument_types",
  "argument_descriptions",
  "key_arguments",
  "aliases",
  "examples",
  "predicate_args",
  "value_set",
  // The subject hierarchy claim-subject-undefined and the subject pairing
  // of related-requirement-unmodeled read.
  "part_of",
  "kind_of",
  "distinct_from",
]);

function isTraceEnabled(): boolean {
  return isCliTraceOrDebugEnabled();
}

function trace(message: string): void {
  if (isTraceEnabled()) {
    // eslint-disable-next-line no-console
    console.log(`[kibi-trace] ${message}`);
  }
}

function escapePrologAtom(value: string): string {
  return `'${escapeAtom(value)}'`;
}

function getEntityField(entity: ExtractedEntity, field: string): unknown {
  // ExtractedEntity declares all fact fields as optional properties, so indexing
  // via keyof is safe. The cast is confined to this single helper.
  return (entity as unknown as Record<string, unknown>)[field];
}

function serializeTypedFactFields(entity: ExtractedEntity): string[] {
  const fields: string[] = [];

  for (const field of FACT_STRING_FIELDS) {
    const value = getEntityField(entity, field);
    if (value !== undefined && value !== null) {
      fields.push(`${field}=${toPrologString(String(value))}`);
    }
  }

  const ruleIr = getEntityField(entity, "rule_ir");
  if (ruleIr !== undefined && ruleIr !== null) {
    fields.push(`rule_ir=${toPrologString(JSON.stringify(ruleIr))}`);
  }

  // Predicate-schema vocabularies are objects; like rule_ir they travel as
  // JSON strings and are decoded again at the public boundary.
  for (const field of ["argument_constants", "argument_aliases"]) {
    const value = getEntityField(entity, field);
    if (value !== undefined && value !== null) {
      fields.push(`${field}=${toPrologString(JSON.stringify(value))}`);
    }
  }

  for (const field of FACT_ATOM_FIELDS) {
    const value = getEntityField(entity, field);
    if (value !== undefined && value !== null) {
      fields.push(`${field}=${toPrologAtom(String(value))}`);
    }
  }

  for (const field of FACT_NUMBER_FIELDS) {
    const value = getEntityField(entity, field);
    if (typeof value === "number") {
      if (skipNonIntegerFactNumber(field, value)) {
        continue;
      }
      fields.push(`${field}=${toPrologNumber(value)}`);
    }
  }

  for (const field of FACT_BOOLEAN_FIELDS) {
    const value = getEntityField(entity, field);
    if (typeof value === "boolean") {
      fields.push(`${field}=${value}`);
    }
  }

  for (const field of FACT_STRING_ARRAY_FIELDS) {
    const value = getEntityField(entity, field);
    if (Array.isArray(value)) {
      fields.push(
        `${field}=[${value.map((item) => toPrologString(String(item))).join(",")}]`,
      );
    }
  }

  return fields;
}

function buildEntityAssertionGoal(
  entity: ExtractedEntity,
  sourceFile?: string,
): string {
  const props = [
    `id=${toPrologAtom(entity.id)}`,
    `title=${toPrologString(entity.title)}`,
    `status=${toPrologAtom(entity.status)}`,
    `created_at=${toPrologString(entity.created_at)}`,
    `updated_at=${toPrologString(entity.updated_at)}`,
    `source=${toPrologString(entity.source)}`,
  ];

  if (entity.tags && entity.tags.length > 0) {
    props.push(`tags=[${entity.tags.map(toPrologAtom).join(",")}]`);
  }
  if (entity.owner) props.push(`owner=${toPrologAtom(entity.owner)}`);
  if (entity.priority) props.push(`priority=${toPrologAtom(entity.priority)}`);
  if (entity.severity) props.push(`severity=${toPrologAtom(entity.severity)}`);
  if (entity.text_ref)
    props.push(`text_ref=${toPrologString(entity.text_ref)}`);
  if (entity.type === "req" && entity.semantic_text) {
    props.push(`semantic_text=${toPrologString(entity.semantic_text)}`);
  }
  if (entity.type === "req" && entity.logic_claims) {
    props.push(
      `logic_claims=[${entity.logic_claims.map(toPrologAtom).join(",")}]`,
    );
  }
  if (entity.type === "req" && entity.rests_on) {
    props.push(`rests_on=[${entity.rests_on.map(toPrologString).join(",")}]`);
  }
  if (entity.type === "req" && entity.semantic_clauses) {
    props.push(
      `semantic_clauses=[${entity.semantic_clauses.map(toPrologString).join(",")}]`,
    );
  }
  if (entity.type === "req" && entity.semantic_inventory_version) {
    props.push(
      `semantic_inventory_version=${toPrologString(entity.semantic_inventory_version)}`,
    );
  }
  if (entity.type === "req" && entity.semantic_source_field) {
    props.push(
      `semantic_source_field=${toPrologString(entity.semantic_source_field)}`,
    );
  }
  if (entity.type === "req" && entity.semantic_source_hash) {
    props.push(
      `semantic_source_hash=${toPrologString(entity.semantic_source_hash)}`,
    );
  }
  if (entity.type === "req" && entity.semantic_inventory) {
    props.push(
      `semantic_inventory=${toPrologString(JSON.stringify(entity.semantic_inventory))}`,
    );
  }
  if (entity.type === "req" && entity.pair_reviews) {
    props.push(
      `pair_reviews=${toPrologString(JSON.stringify(entity.pair_reviews))}`,
    );
  }
  // The floor fields, as sync stores them: the staged evidence floor reads
  // them from a projected requirement.
  if (entity.type === "req" && entity.proof_exempt !== undefined) {
    props.push(`proof_exempt=${entity.proof_exempt}`);
  }
  if (
    (entity.type === "req" || entity.type === "adr") &&
    entity.firmness !== undefined
  ) {
    props.push(`firmness=${toPrologAtom(entity.firmness)}`);
  }
  if (entity.type === "req" && entity.required_evidence !== undefined) {
    props.push(`required_evidence=${toPrologAtom(entity.required_evidence)}`);
  }
  if (entity.type === "req" && entity.proof_exempt_reason !== undefined) {
    props.push(
      `proof_exempt_reason=${toPrologString(entity.proof_exempt_reason)}`,
    );
  }
  for (const field of [
    "approved_by",
    "approval_ref",
    "failure_side_waiver",
    "failure_side_waiver_approved_by",
    "rationale",
    "retired_reason",
  ] as const) {
    const value = entity.type === "req" ? entity[field] : undefined;
    if (value !== undefined) props.push(`${field}=${toPrologString(value)}`);
  }
  if (entity.type === "req" && entity.exempts_claims) {
    props.push(
      `exempts_claims=[${entity.exempts_claims.map(toPrologAtom).join(",")}]`,
    );
  }
  // Scenario feasibility reads the intended outcome.
  if (entity.type === "scenario" && entity.expects !== undefined) {
    props.push(`expects=${toPrologAtom(entity.expects)}`);
  }
  if (entity.origin !== undefined) {
    props.push(`origin=${toPrologString(JSON.stringify(entity.origin))}`);
  }
  if (sourceFile) props.push(`sourceFile=${toPrologString(sourceFile)}`);

  if (entity.type === "symbol") {
    if (entity.symbol_role)
      props.push(`symbol_role=${toPrologAtom(entity.symbol_role)}`);
    if (entity.granularity_reason)
      props.push(
        `granularity_reason=${toPrologAtom(entity.granularity_reason)}`,
      );
    for (const key of [
      "sourceLine",
      "sourceColumn",
      "sourceEndLine",
      "sourceEndColumn",
    ] as const) {
      const value = entity[key];
      if (typeof value === "number") props.push(`${key}=${value}`);
    }
  }

  if (entity.type === "fact") {
    props.push(...serializeTypedFactFields(entity));
  }

  if (entity.type === "test") {
    if (entity.verification_scope !== undefined) {
      props.push(
        `verification_scope=${toPrologAtom(entity.verification_scope)}`,
      );
    }
    if (entity.verification_perspective !== undefined) {
      props.push(
        `verification_perspective=${toPrologAtom(entity.verification_perspective)}`,
      );
    }
    if (entity.proof_contract !== undefined) {
      props.push(
        `proof_contract=${toPrologString(JSON.stringify(entity.proof_contract))}`,
      );
    }
    if (entity.proof_bindings !== undefined) {
      props.push(
        `proof_bindings=${toPrologString(JSON.stringify(entity.proof_bindings))}`,
      );
    }
    if (entity.proof_receipts !== undefined) {
      props.push(
        `proof_receipts=${toPrologString(JSON.stringify(entity.proof_receipts))}`,
      );
    }
  }

  return `kb_assert_entity_no_audit(${entity.type}, [${props.join(", ")}])`;
}

function buildRelationshipAssertionGoal(
  relationship: ExtractedRelationship,
): string {
  return `kb_assert_relationship_no_audit(${toPrologAtom(relationship.type)}, ${toPrologAtom(relationship.from)}, ${toPrologAtom(relationship.to)}, [])`;
}

function createCleanupHandler(tempDir: string): () => void {
  // cleanupTempKb marks the directory before its first await, so a repeated
  // signal finds it cleaned and does nothing.
  return () => {
    void cleanupTempKb(tempDir).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      trace(`cleanup on signal/exit failed for ${tempDir}: ${message}`);
    });
  };
}

function registerCleanupHandlers(tempDir: string): void {
  const handler = createCleanupHandler(tempDir);

  process.once("exit", handler);
  process.once("SIGINT", handler);
  process.once("SIGTERM", handler);

  cleanupByTempDir.set(tempDir, () => {
    process.off("exit", handler);
    process.off("SIGINT", handler);
    process.off("SIGTERM", handler);
  });
}

export async function consultOverlay(ctx: TempKbContext): Promise<void> {
  const prolog = prologByTempDir.get(ctx.tempDir);
  if (!prolog) {
    throw new Error(`No Prolog session found for temp dir: ${ctx.tempDir}`);
  }

  // The scratch store is only queried in memory; saving it to disk after the
  // overlay wrote the whole projected store again for nothing.
  const consultResult = await prolog.query([
    `consult(${escapePrologAtom(ctx.overlayPath)})`,
  ]);

  if (!consultResult.success) {
    throw new Error(
      `Failed to consult overlay facts ${ctx.overlayPath}: ${consultResult.error || "unknown error"}`,
    );
  }
}

const PROJECTION_BATCH_SIZE = 128;

function contextualProjectionGoal(goal: string, context: string): string {
  const label = toPrologString(context);
  // A failed goal must abort the transaction just like an exception. Keep the
  // individual record in the error even when it belongs to a larger batch.
  // Use the existing structured validation-error transport; unrecognized error
  // terms can lose their record context during generic error classification.
  return `catch((${goal} -> true ; throw(staged_goal_failed)), ProjectionError, (message_to_string(ProjectionError, ProjectionDetail), format(atom(ProjectionMessage), '~s: ~s', [${label}, ProjectionDetail]), throw(error(validation_error(ProjectionMessage), context(projectStagedEntities, ${label})))))`;
}

export async function projectStagedEntities(
  prolog: PrologProcess,
  results: ExtractionResult[],
  /**
   * True when the store holds no relationship of these entities yet (a
   * scratch store that only this projection fills), so there is none to
   * replace and the retraction is skipped.
   */
  fresh = false,
): Promise<void> {
  for (
    let offset = 0;
    offset < results.length;
    offset += PROJECTION_BATCH_SIZE
  ) {
    const batch = results.slice(offset, offset + PROJECTION_BATCH_SIZE);
    const goals = batch.flatMap(({ entity, sourceFile }) => [
      // Upserts preserve relationships, so replace them with snapshot edges.
      ...(fresh
        ? []
        : [
            contextualProjectionGoal(
              `kb_retract_entity_relationships(${toPrologAtom(entity.id)})`,
              `retract staged relationships for entity ${entity.id}`,
            ),
          ]),
      contextualProjectionGoal(
        buildEntityAssertionGoal(entity, sourceFile),
        `assert staged entity ${entity.id}`,
      ),
    ]);
    // query(array) wraps the batch in an RDF transaction and saves once.
    const result = await prolog.query(goals);
    if (!result.success) {
      const label = batch.map(({ entity }) => entity.id).join(", ");
      throw new Error(
        `Failed to assert staged entity ${label}: ${result.error || "unknown error"}`,
      );
    }
  }

  // Finish every entity before adding any relationships, including endpoints
  // in later batches. Keep only one bounded batch of relationship goals.
  let relationshipGoals: string[] = [];
  let relationshipLabels: string[] = [];
  const flushRelationships = async (): Promise<void> => {
    if (relationshipGoals.length === 0) return;
    const result = await prolog.query(relationshipGoals);
    if (!result.success) {
      const label = relationshipLabels.join(", ");
      throw new Error(
        `Failed to assert staged relationship ${label}: ${result.error || "unknown error"}`,
      );
    }
    relationshipGoals = [];
    relationshipLabels = [];
  };
  for (const { relationships } of results) {
    for (const relationship of relationships) {
      const label = `${relationship.type} ${relationship.from} -> ${relationship.to}`;
      relationshipLabels.push(label);
      relationshipGoals.push(
        contextualProjectionGoal(
          buildRelationshipAssertionGoal(relationship),
          `assert staged relationship ${label}`,
        ),
      );
      if (relationshipGoals.length === PROJECTION_BATCH_SIZE)
        await flushRelationships();
    }
  }
  await flushRelationships();
}

/**
 * The staged symbol rules read only a changed symbol, its own links and the
 * requirements and tests they reach; no rule walks from one symbol to
 * another. A scratch store therefore needs every entity that is not a symbol,
 * the symbols a relationship of those names (a flag guards one), and only the
 * symbols the check names: the rest is thousands of records no rule opens.
 * `base` is what can be projected before the check knows its symbols;
 * `select` returns the records still to project for those it names.
 */
export function symbolProjection(entities: readonly ExtractionResult[]): {
  readonly base: ExtractionResult[];
  select(symbolIds: Iterable<string>): ExtractionResult[];
} {
  const symbols = new Map<string, ExtractionResult>();
  const base: ExtractionResult[] = [];
  for (const result of entities) {
    if (result.entity.type === "symbol") symbols.set(result.entity.id, result);
    else base.push(result);
  }
  const taken = new Set<string>();
  // Adding a symbol adds the symbols its own relationships name, until none
  // is left, so no assertion finds a missing endpoint.
  const take = (results: readonly ExtractionResult[]): ExtractionResult[] => {
    const added: ExtractionResult[] = [];
    const queue = [...results];
    for (let next = queue.shift(); next; next = queue.shift()) {
      for (const { to } of next.relationships) {
        const target = symbols.get(to);
        if (target === undefined || taken.has(to)) continue;
        taken.add(to);
        added.push(target);
        queue.push(target);
      }
    }
    return added;
  };
  base.push(...take(base));
  return {
    base,
    select(symbolIds) {
      const chosen: ExtractionResult[] = [];
      for (const id of symbolIds) {
        const symbol = symbols.get(id);
        if (symbol === undefined || taken.has(id)) continue;
        taken.add(id);
        chosen.push(symbol);
      }
      return [...chosen, ...take(chosen)];
    },
  };
}

/**
 * An entity without authored timestamps is stamped with the time it was
 * extracted, which differs on every run and says nothing about the entity
 * (the rules judge age from authored data only). A timestamp from this
 * process's lifetime therefore stands for "now" in an entity's hash, and a
 * cached entity keeps the stamp it was projected with.
 */
const EXTRACTION_STAMP = "extraction-time";
const PROCESS_STARTED_AT = Date.now() - process.uptime() * 1000;

function hashableStamp(stamp: string, processStartedMs: number): string {
  return Date.parse(stamp) >= processStartedMs ? EXTRACTION_STAMP : stamp;
}

/**
 * What an entity's projection is made of: its assertion goal and its
 * relationship goals, hashed per entity id. Two results with one id are one
 * entity here, as they are in the store.
 */
export function projectionEntities(
  results: readonly ExtractionResult[],
  processStartedMs: number = PROCESS_STARTED_AT,
): Map<string, ProjectedEntity> {
  const open = new Map<
    string,
    { hash: ReturnType<typeof createHash>; targets: Set<string> }
  >();
  for (const { entity, sourceFile, relationships } of results) {
    const known = open.get(entity.id);
    const entry = known ?? { hash: createHash("sha256"), targets: new Set() };
    open.set(entity.id, entry);
    // rationale: two results of one id hash as one entity, and no entity
    // goal can be built that reads as the concatenation of two others, so
    // the separator between them never changes which results hash alike.
    // Stryker disable next-line ConditionalExpression, EqualityOperator, StringLiteral, CallExpression
    if (known !== undefined) entry.hash.update("\u0001");
    entry.hash.update(
      buildEntityAssertionGoal(
        {
          ...entity,
          created_at: hashableStamp(entity.created_at, processStartedMs),
          updated_at: hashableStamp(entity.updated_at, processStartedMs),
        },
        sourceFile,
      ),
    );
    for (const relationship of relationships) {
      // rationale: a relationship goal is a complete term, so no run of goals
      // reads as another entity's goal followed by a relationship, and the
      // separator never changes which results hash alike.
      // Stryker disable StringLiteral
      entry.hash
        .update("\0")
        .update(buildRelationshipAssertionGoal(relationship));
      // Stryker restore StringLiteral
      entry.targets.add(relationship.to);
    }
  }
  return new Map(
    [...open].map(([id, { hash, targets }]) => [
      id,
      { hash: hash.digest("hex"), targets: [...targets].sort() },
    ]),
  );
}

/** Remove the projection of an entity: its triples and those pointing at it. */
function buildEntityRemovalGoal(id: string): string {
  const atom = toPrologAtom(id);
  // The goals of kb_retract_entity/3 without its audit record, which a
  // scratch store that projects with the no-audit assertions never holds.
  // The goals of a batch run as one query, so a variable bound by one removal
  // would stay bound in the next: the double negation frees them again
  // without undoing the removal.
  return `\\+ \\+ (kb:kb_graph(Graph), kb:entity_id_to_uri(${atom}, EntityURI), kb:with_kb_mutex((forall((rdf_db:rdf(SubjectURI, RelURI, EntityURI, Graph), kb:entity_uri_to_id(SubjectURI, _)), rdf_db:rdf_retractall(SubjectURI, RelURI, EntityURI, Graph)), rdf_db:rdf_retractall(EntityURI, _, _, Graph))), kb:kb_remove_entity_index(${atom}))`;
}

export type ProjectionMiss = {
  kind: "miss";
  reason: "uncached" | "no-cache" | "delta-too-large" | "unusable";
};

/** How a scratch store came by its projected base. */
export type ProjectionOutcome =
  | { kind: "hit" }
  | { kind: "delta"; reprojected: number; removed: number }
  | ProjectionMiss;

/**
 * Load the cached snapshot into the fresh scratch store `ctx` and project
 * only what `delta` names. A miss leaves `ctx` holding part of either, to be
 * thrown away.
 */
async function restoreProjection(
  ctx: TempKbContext,
  cache: ProjectionCache,
  delta: ProjectionDelta,
  results: readonly ExtractionResult[],
): Promise<ProjectionOutcome> {
  try {
    const snapshot = path.join(ctx.tempDir, PROJECTION_CACHE_SNAPSHOT_FILE);
    await writeFile(snapshot, cache.snapshot);
    // The snapshot names the graph it was saved from, and the store adopts it
    // in place of the one kb_attach/1 named after its own directory.
    const loaded = await ctx.prolog.query(
      `rdf_db:rdf_load_db(${escapePrologAtom(snapshot)}), findall(Graph, (rdf_db:rdf_graph(Graph), rdf_db:rdf_graph_property(Graph, triples(Held)), Held > 0), [Loaded]), retractall(kb:kb_graph(_)), assertz(kb:kb_graph(Loaded)), rdf_db:rdf_statistics(triples(Triples)), kb:kb_rebuild_indexes`,
    );
    if (
      !loaded.success ||
      Number(loaded.bindings.Triples) !== cache.manifest.snapshot.triples
    )
      return { kind: "miss", reason: "unusable" };
    const removal = delta.removed.map((id) =>
      contextualProjectionGoal(
        buildEntityRemovalGoal(id),
        `remove cached entity ${id}`,
      ),
    );
    for (let at = 0; at < removal.length; at += PROJECTION_BATCH_SIZE) {
      const removed = await ctx.prolog.query(
        removal.slice(at, at + PROJECTION_BATCH_SIZE),
      );
      if (!removed.success) return { kind: "miss", reason: "unusable" };
    }
    await projectStagedEntities(
      ctx.prolog,
      results.filter(({ entity }) => delta.reproject.has(entity.id)),
    );
    return delta.removed.length + delta.reproject.size > 0
      ? {
          kind: "delta",
          reprojected: delta.reproject.size,
          removed: delta.removed.length,
        }
      : { kind: "hit" };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    trace(`projection cache unusable: ${message}`);
    return { kind: "miss", reason: "unusable" };
  }
}

/** Save the scratch store's projected base as the cache of `cacheDir`. */
async function saveProjection(
  ctx: TempKbContext,
  cacheDir: string,
  key: string,
  entities: ReadonlyMap<string, ProjectedEntity>,
): Promise<void> {
  const temporary = projectionSnapshotTemporary(cacheDir);
  try {
    const saved = await ctx.prolog.query(
      `kb:kb_graph(Graph), rdf_db:rdf_save_db(${escapePrologAtom(temporary)}, Graph), rdf_db:rdf_statistics(triples(Triples))`,
    );
    if (!saved.success) throw new Error(saved.error ?? "snapshot not saved");
    writeProjectionCache(
      cacheDir,
      key,
      temporary,
      Number(saved.bindings.Triples),
      entities,
    );
  } catch (error) {
    // The cache only saves time; a run that cannot write it goes without.
    const message = error instanceof Error ? error.message : String(error);
    trace(`projection cache not saved: ${message}`);
    discardProjectionFile(temporary);
  }
}

/**
 * A scratch store holding `entities` and how it came by them. With the
 * cache directory `cacheDir`, the projection of an earlier run is
 * loaded and only the entities that differ from it are projected; the cache
 * is rewritten whenever the projection was not the cached one. A failed
 * projection removes the store again, so the caller owns it only when this
 * resolves.
 */
export async function projectBase(
  entities: Parameters<typeof projectStagedEntities>[1],
  cacheDir?: string,
): Promise<{ ctx: TempKbContext; outcome: ProjectionOutcome }> {
  const fresh = async (): Promise<{
    ctx: TempKbContext;
    outcome: ProjectionOutcome;
  }> => ({
    ctx: await projectFresh(entities),
    outcome: { kind: "miss", reason: "uncached" },
  });
  if (cacheDir === undefined || !ensurePrivateCacheDirectory(cacheDir))
    return fresh();
  const key = currentProjectionCacheKey();
  if (key === null) return fresh();
  const manifest = projectionEntities(entities);
  let outcome: ProjectionOutcome = { kind: "miss", reason: "no-cache" };
  const cache = readProjectionCache(cacheDir, key);
  if (cache !== undefined) {
    const delta = projectionDelta(
      new Map(Object.entries(cache.manifest.entities)),
      manifest,
    );
    if (delta === undefined)
      outcome = { kind: "miss", reason: "delta-too-large" };
    else {
      const attempt = await createTempKb();
      outcome = await restoreProjection(attempt, cache, delta, entities);
      if (outcome.kind === "delta")
        await saveProjection(attempt, cacheDir, key, manifest);
      if (outcome.kind !== "miss") {
        trace(
          `projection cache ${outcome.kind}${outcome.kind === "delta" ? ` (${outcome.reprojected} projected again, ${outcome.removed} removed)` : ""}`,
        );
        return { ctx: attempt, outcome };
      }
      // The store of a failed attempt may hold part of a snapshot or delta.
      await cleanupTempKb(attempt.tempDir);
    }
  }
  trace(`projection cache miss (${outcome.reason})`);
  const ctx = await projectFresh(entities);
  await saveProjection(ctx, cacheDir, key, manifest);
  return { ctx, outcome };
}

async function projectFresh(
  entities: Parameters<typeof projectStagedEntities>[1],
): Promise<TempKbContext> {
  const ctx = await createTempKb();
  try {
    await projectStagedEntities(ctx.prolog, entities, true);
  } catch (error) {
    await cleanupTempKb(ctx.tempDir);
    throw error;
  }
  return ctx;
}

/**
 * A scratch store holding `entities`; a failed projection removes it again,
 * so the caller owns the store only when this resolves.
 */
export async function projectedTempKb(
  entities: Parameters<typeof projectStagedEntities>[1],
  cacheDir?: string,
): Promise<TempKbContext> {
  return (await projectBase(entities, cacheDir)).ctx;
}

export async function createTempKb(
  baseKbPath?: string,
): Promise<TempKbContext> {
  if (baseKbPath !== undefined && !existsSync(baseKbPath)) {
    throw new Error(`Base KB path does not exist: ${baseKbPath}`);
  }

  // Use crypto.randomUUID() for uniqueness across concurrent calls
  const tempDir = path.join(
    tmpdir(),
    `kibi-precommit-${process.pid}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
  );
  const kbPath = path.join(tempDir, "kb");
  const overlayPath = path.join(tempDir, "changed_symbols.pl");

  trace(`creating temp KB directory ${tempDir}`);
  await mkdir(tempDir, { recursive: true });

  trace(`copying base KB ${baseKbPath} -> ${kbPath}`);
  if (baseKbPath !== undefined)
    await cp(baseKbPath, kbPath, { recursive: true });
  else await mkdir(kbPath);

  await writeFile(overlayPath, "");

  // A scratch store queried only here: nothing reads it back from disk.
  const prolog = _createProlog({
    timeout: 120000,
    oneShot: false,
    saveAfterWrites: false,
  });
  await prolog.start();
  prologByTempDir.set(tempDir, prolog);

  // ctx includes prolog so callers can use it directly
  const ctx: TempKbContext = { tempDir, kbPath, overlayPath, prolog };

  registerCleanupHandlers(tempDir);

  const attachResult = await prolog.query(
    `kb_attach(${escapePrologAtom(kbPath)})`,
  );
  if (!attachResult.success) {
    await cleanupTempKb(tempDir);
    throw new Error(
      `Failed to attach temporary KB at ${kbPath}: ${attachResult.error || "unknown error"}`,
    );
  }

  // Caller is expected to write overlay facts and then call consultOverlay(ctx).
  trace(`temporary KB ready at ${kbPath}`);

  return ctx;
}

export function createOverlayFacts(symbols: ExtractedSymbol[]): string {
  const lines: string[] = [];

  for (const symbol of symbols) {
    lines.push(`kb:changed_symbol(${escapePrologAtom(symbol.id)}).`);
    lines.push(
      `kb:changed_symbol_loc(${escapePrologAtom(symbol.id)}, ${escapePrologAtom(symbol.location.file)}, ${symbol.location.startLine}, 0, ${escapePrologAtom(symbol.name)}).`,
    );
    // The extracted kind lets the link rule refuse a non-behavioral role on
    // a function, class, method, property or accessor.
    lines.push(
      `kb:changed_symbol_kind(${escapePrologAtom(symbol.id)}, ${escapePrologAtom(symbol.kind)}).`,
    );
    if (symbol.callable) {
      lines.push(`kb:changed_symbol_callable(${escapePrologAtom(symbol.id)}).`);
    }

    // Emit overlay facts for the requirement links the symbol manifest gives
    // the changed symbol; source comments are never a link.
    for (const reqId of symbol.reqLinks) {
      lines.push(
        `kb:changed_symbol_req(${escapePrologAtom(symbol.id)}, ${escapePrologAtom(reqId)}).`,
      );
    }
  }

  return lines.join("\n");
}

export async function cleanupTempKb(tempDir: string): Promise<void> {
  if (cleanedTempDirs.has(tempDir)) {
    return;
  }
  cleanedTempDirs.add(tempDir);

  const unregister = cleanupByTempDir.get(tempDir);
  if (unregister) {
    unregister();
    // rationale: only frees the entry; cleanedTempDirs keeps every later
    // cleanup of this directory from reading it again.
    // Stryker disable next-line CallExpression
    cleanupByTempDir.delete(tempDir);
  }

  const prolog = prologByTempDir.get(tempDir);
  if (prolog) {
    try {
      await prolog.query("kb_detach");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      trace(`kb_detach failed during cleanup for ${tempDir}: ${message}`);
    }

    await prolog.terminate();
    prologByTempDir.delete(tempDir);
  }

  await rm(tempDir, { recursive: true, force: true });
  trace(`removed temporary KB directory ${tempDir}`);
}
