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

import * as path from "node:path";
import type {
  ExtractedEntity,
  ExtractedRelationship,
  ExtractionResult,
} from "../../extractors/markdown.js";
import type { PrologProcess } from "../../prolog.js";
import { toPrologAtom, toPrologString } from "../../prolog/codec.js";
import { loadEntities } from "../../public/operations/discovery-entities.js";
import { appendOnlyProofReceiptHistoryErrors } from "../../public/proof-receipt.js";
import { findUntrackedDocumentMatches } from "./untracked-targets.js";

// Field categorization for typed fact serialization
// NOTE: base entity fields (status, owner, priority, severity) are NOT listed here —
// they are emitted in the base props block above. Only fact-specific atom fields go here.
const ATOM_FIELDS = new Set([
  "fact_kind",
  "operator",
  "value_type",
  "polarity",
]);
// Typed fact fields only (exclude base entity fields like id, title, etc.)
const STRING_FIELDS = new Set([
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
const NUMBER_FIELDS = new Set([
  "value_int",
  "value_number",
  "predicate_arity",
  "claim_span_start",
  "claim_span_end",
]);
const BOOLEAN_FIELDS = new Set(["value_bool", "closed_world"]);
const STRING_ARRAY_FIELDS = new Set([
  "argument_names",
  "argument_types",
  "argument_descriptions",
  "key_arguments",
  "aliases",
  "examples",
  "predicate_args",
  "value_set",
  "part_of",
  "kind_of",
  "distinct_from",
]);

function getEntityField(entity: ExtractedEntity, field: string): unknown {
  // ExtractedEntity declares all fact fields as optional properties, so indexing
  // via keyof is safe. The cast is confined to this single helper.
  return (entity as unknown as Record<string, unknown>)[field];
}

// Serialize typed fact fields from entity
function serializeTypedFactFields(entity: ExtractedEntity): string[] {
  const fields: string[] = [];

  // String fields (safely escaped double-quoted Prolog strings)
  for (const field of STRING_FIELDS) {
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

  // Atom fields (possibly unquoted if simple)
  for (const field of ATOM_FIELDS) {
    const value = getEntityField(entity, field);
    if (value !== undefined && value !== null) {
      fields.push(`${field}=${toPrologAtom(String(value))}`);
    }
  }

  // Number fields (unquoted); value_int must be a true integer
  for (const field of NUMBER_FIELDS) {
    const value = getEntityField(entity, field);
    if (typeof value === "number") {
      if (field === "value_int" && !Number.isInteger(value)) {
        continue; // silently drop non-integer value_int
      }
      fields.push(`${field}=${value}`);
    }
  }

  // Boolean fields (true/false atoms)
  for (const field of BOOLEAN_FIELDS) {
    const value = getEntityField(entity, field);
    if (typeof value === "boolean") {
      fields.push(`${field}=${value}`);
    }
  }

  for (const field of STRING_ARRAY_FIELDS) {
    const value = getEntityField(entity, field);
    if (Array.isArray(value)) {
      fields.push(
        `${field}=[${value.map((item) => toPrologString(String(item))).join(",")}]`,
      );
    }
  }

  return fields;
}

export interface PersistenceResult {
  entityCount: number;
  relationshipCount: number;
  kbModified: boolean;
}

function parsePrologList(value: unknown): string[] {
  if (typeof value !== "string") return [];
  const text = value.trim();
  if (!text.startsWith("[") || !text.endsWith("]")) return [];
  const decodeAtom = (raw: string): string | null => {
    const valuePart = raw.trim();
    if (/^'(?:[^'\\]|''|\\.)+'$/.test(valuePart)) {
      return valuePart
        .slice(1, -1)
        .replaceAll("''", "'")
        .replace(/\\(.)/gs, "$1");
    }
    if (/^[A-Za-z0-9_.:/@+-]+$/.test(valuePart)) {
      return valuePart;
    }
    return null;
  };
  const inner = text.slice(1, -1);
  const values: string[] = [];
  let current = "";
  let inQuote = false;
  let escaped = false;
  for (const ch of inner) {
    if (inQuote) {
      current += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === "'") {
        inQuote = false;
      }
      continue;
    }
    if (ch === "'") {
      inQuote = true;
      current += ch;
      continue;
    }
    if (ch === ",") {
      const decoded = decodeAtom(current);
      if (decoded !== null) values.push(decoded);
      current = "";
    } else {
      current += ch;
    }
  }
  if (inQuote) return [];
  const last = decodeAtom(current);
  if (last !== null) values.push(last);
  return values;
}

/**
 * Assert a batch of relationships, keeping each one that succeeds, and return
 * the 1-based positions of those that failed. Null when the store could not
 * run the batch at all, so the caller retries every relationship.
 */
async function assertRelationshipsReporting(
  prolog: PrologProcess,
  chunk: ReadonlyArray<{
    readonly rel: ExtractedRelationship;
    readonly fromId: string;
    readonly toId: string;
  }>,
): Promise<Set<number> | null> {
  try {
    const rels = chunk.map(
      ({ rel, fromId, toId }) =>
        `rel(${toPrologAtom(rel.type)}, ${toPrologAtom(fromId)}, ${toPrologAtom(toId)})`,
    );
    const result = await prolog.query(
      `kb_assert_relationships_reporting([${rels.join(", ")}], Failed)`,
    );
    // rationale: a non-string answer fails to parse below and the catch
    // returns null too; the type test only narrows for the parser.
    // Stryker disable next-line ConditionalExpression
    if (!result.success || typeof result.bindings.Failed !== "string") {
      return null;
    }
    const failed = parsePrologList(result.bindings.Failed).map(Number);
    if (failed.some((position) => !Number.isInteger(position))) return null;
    return new Set(failed);
  } catch {
    return null;
  }
}

function sourceLookupCandidates(sourceFile: string): string[] {
  return [
    ...new Set([
      sourceFile,
      path.relative(process.cwd(), sourceFile),
      path.basename(sourceFile),
    ]),
  ];
}

async function entityIdsForCandidate(
  prolog: PrologProcess,
  candidate: string,
  ids: Set<string>,
): Promise<void> {
  const result = await prolog.query(
    `kb_entities_by_source(${toPrologString(candidate)}, Ids)`,
  );
  if (result.success) {
    for (const id of parsePrologList(result.bindings?.Ids)) ids.add(id);
  }
}

/**
 * Source lookups per round trip. One engine round trip per candidate made a
 * cold sync of ~1,600 sources spend minutes in socket and poll latency; the
 * lookups are pure reads, so a bounded batch returns the same id union.
 */
const SOURCE_LOOKUP_BATCH_SIZE = 200;

async function entityIdsForSources(
  prolog: PrologProcess,
  sourceFiles: readonly string[],
): Promise<Set<string>> {
  const candidates = [
    ...new Set(sourceFiles.flatMap((file) => sourceLookupCandidates(file))),
  ];
  const ids = new Set<string>();
  for (
    let offset = 0;
    offset < candidates.length;
    offset += SOURCE_LOOKUP_BATCH_SIZE
  ) {
    const chunk = candidates.slice(offset, offset + SOURCE_LOOKUP_BATCH_SIZE);
    const sources = chunk.map((candidate) => toPrologString(candidate));
    const batched = await prolog.query(
      `findall(Id, (member(Source, [${sources.join(",")}]), kb_entities_by_source(Source, SourceIds), member(Id, SourceIds)), Ids)`,
    );
    if (batched.success) {
      for (const id of parsePrologList(batched.bindings?.Ids)) ids.add(id);
      continue;
    }
    // A failed batch must not hide the ids a single lookup would still find:
    // retry this chunk one candidate at a time, as before batching.
    for (const candidate of chunk) {
      await entityIdsForCandidate(prolog, candidate, ids);
    }
  }
  return ids;
}

/** Remove entities owned by changed/deleted source files before re-upserting. */
export async function retractEntitiesForSources(
  prolog: PrologProcess,
  sourceFiles: readonly string[],
): Promise<number> {
  const ids = await entityIdsForSources(prolog, sourceFiles);
  if (ids.size === 0) return 0;

  const goals = [...ids].map((id) => `kb_retract_entity(${toPrologAtom(id)})`);
  const batchRunner = (
    prolog as unknown as {
      queryBatch?: (goals: readonly string[]) => Promise<{
        readonly success: boolean;
        readonly error?: string;
      }>;
    }
  ).queryBatch?.bind(prolog);
  if (batchRunner) {
    const result = await batchRunner(goals);
    if (!result.success) {
      throw new Error(
        result.error ?? "Failed to retract changed source entities",
      );
    }
  } else {
    for (const goal of goals) {
      const result = await prolog.query(goal);
      if (!result.success) {
        throw new Error(
          result.error ?? "Failed to retract changed source entity",
        );
      }
    }
  }
  return ids.size;
}

/** Remove an exact entity delta without scanning every indexed source. */
export async function retractEntitiesById(
  prolog: PrologProcess,
  entityIds: readonly string[],
): Promise<number> {
  const ids = [...new Set(entityIds)];
  if (ids.length === 0) return 0;
  const goals = ids.map((id) => `kb_retract_entity(${toPrologAtom(id)})`);
  const batchRunner = (
    prolog as unknown as {
      queryBatch?: (goals: readonly string[]) => Promise<{
        readonly success: boolean;
        readonly error?: string;
      }>;
    }
  ).queryBatch?.bind(prolog);
  const result = batchRunner
    ? await batchRunner(goals)
    : await prolog.query(`rdf_transaction((${goals.join(", ")}))`);
  if (!result.success) {
    throw new Error(result.error ?? "Failed to retract entity delta");
  }
  return ids.length;
}

/** Clear outgoing inline relationships for entities whose payload changed. */
export async function retractEntityRelationshipsById(
  prolog: PrologProcess,
  entityIds: readonly string[],
): Promise<void> {
  const ids = [...new Set(entityIds)];
  if (ids.length === 0) return;
  const goals = ids.map(
    (id) => `kb_retract_entity_relationships(${toPrologAtom(id)})`,
  );
  const batchRunner = (
    prolog as unknown as {
      queryBatch?: (goals: readonly string[]) => Promise<{
        readonly success: boolean;
        readonly error?: string;
      }>;
    }
  ).queryBatch?.bind(prolog);
  const result = batchRunner
    ? await batchRunner(goals)
    : await prolog.query(`rdf_transaction((${goals.join(", ")}))`);
  if (!result.success) {
    throw new Error(result.error ?? "Failed to retract relationship delta");
  }
}

export async function retractRelationships(
  prolog: PrologProcess,
  relationships: readonly ExtractedRelationship[],
): Promise<number> {
  if (relationships.length === 0) return 0;
  const goals = relationships.map(
    (relationship) =>
      `kb_retract_relationship(${toPrologAtom(relationship.type)}, ${toPrologAtom(relationship.from)}, ${toPrologAtom(relationship.to)})`,
  );
  const batchRunner = (
    prolog as unknown as {
      queryBatch?: (goals: readonly string[]) => Promise<{
        readonly success: boolean;
        readonly error?: string;
      }>;
    }
  ).queryBatch?.bind(prolog);
  const result = batchRunner
    ? await batchRunner(goals)
    : await prolog.query(`rdf_transaction((${goals.join(", ")}))`);
  if (!result.success) {
    throw new Error(
      result.error ?? "Failed to retract relationship shard delta",
    );
  }
  return relationships.length;
}

function isQueryFailedError(error: string): boolean {
  const lowered = error.toLowerCase();
  // Only match session-corruption errors that might benefit from a Prolog process restart.
  // Data errors (entity missing, invalid relationship) are deterministic and should NOT
  // trigger a restart — the error would persist and the restart would lose kb_attach state.
  return (
    lowered.includes("query failed") ||
    lowered.includes("query returned false") ||
    lowered.includes("predicate or file not found")
  );
}

async function tryResetPrologProcess(prolog: PrologProcess): Promise<void> {
  // A process without terminate() fails the first call below and is left
  // as it is; one that cannot start again is never stopped.
  const maybe = prolog as unknown as {
    terminate: () => Promise<void>;
    start?: () => Promise<void>;
  };
  if (typeof maybe.start !== "function") return;
  try {
    await maybe.terminate();
    await maybe.start();
  } catch {
    // Best-effort; the next retry pass reports what still fails.
  }
}

/** What the store holds after a sync, by entity type, plus relationships. */
export type StoreTotals = Readonly<{
  entities: Record<string, number>;
  relationships: number;
}>;

/**
 * Count what the store holds after this sync. Undefined when the store
 * cannot be counted; the summary then shows only what was imported.
 */
export async function queryStoreTotals(
  prolog: Pick<PrologProcess, "query">,
): Promise<StoreTotals | undefined> {
  const result = await prolog
    .query(
      // kb_entity and kb_relationship need the type bound.
      "findall(Type-Count, (member(Type, [req,scenario,test,adr,flag,event,symbol,fact]), aggregate_all(count, kb_entity(_, Type, _), Count), Count > 0), Counts), aggregate_all(count, (kibi_relationships:relationship_type(Rel), kb_relationship(Rel, _, _)), Relationships)",
    )
    .catch(() => undefined);
  const counts = result?.success ? result.bindings?.Counts : undefined;
  const relationships = result?.success
    ? Number(result.bindings?.Relationships)
    : Number.NaN;
  if (typeof counts !== "string" || !Number.isInteger(relationships))
    return undefined;
  const entities: Record<string, number> = {};
  // Both groups always take part in a match.
  for (const [, type, count] of counts.matchAll(/([a-z]+)-(\d+)/g))
    entities[String(type)] = Number(count);
  return { entities, relationships };
}

export async function persistEntities(
  prolog: PrologProcess,
  results: ExtractionResult[],
  entityIds: Set<string>,
  options: { loadExistingEntityIds?: boolean } = {},
): Promise<{ entityCount: number; kbModified: boolean }> {
  let entityCount = 0;
  let kbModified = false;
  const existingEntityIds = new Set<string>();
  const pendingEntityGoals: Array<{
    readonly entity: ExtractedEntity;
    readonly sourceFile: string;
    readonly goal: string;
  }> = [];

  if (options.loadExistingEntityIds !== false) {
    // Generation rebuilds need the complete endpoint inventory for local
    // relationship validation. Journal deltas rely on Prolog's authoritative
    // endpoint checks and must not materialize 10,000 IDs for one upsert.
    const existingIdsResult = await prolog.query(
      "findall(Id, kb_entity(Id, _, _), ExistingIds)",
    );
    if (existingIdsResult.success && existingIdsResult.bindings?.ExistingIds) {
      for (const id of parsePrologList(
        existingIdsResult.bindings.ExistingIds,
      )) {
        entityIds.add(id);
        existingEntityIds.add(id);
      }
    }
  }
  for (const { entity } of results) {
    entityIds.add(entity.id);
  }

  for (const { entity, sourceFile, searchTokens } of results) {
    try {
      if (
        entity.type === "test" &&
        (options.loadExistingEntityIds === false ||
          existingEntityIds.has(entity.id))
      ) {
        const existing = await loadEntities(prolog, {
          id: entity.id,
          type: "test",
        });
        const previous = Array.isArray(existing[0]?.proof_receipts)
          ? existing[0].proof_receipts.filter(
              (receipt): receipt is Readonly<Record<string, unknown>> =>
                receipt !== null &&
                typeof receipt === "object" &&
                !Array.isArray(receipt),
            )
          : [];
        const next = Array.isArray(entity.proof_receipts)
          ? entity.proof_receipts
          : undefined;
        const receiptErrors = appendOnlyProofReceiptHistoryErrors(
          previous,
          next,
        );
        if (receiptErrors.length > 0) {
          throw new Error(receiptErrors.join("; "));
        }
      }
      const props = [
        `id=${toPrologAtom(entity.id)}`,
        `title=${toPrologString(entity.title)}`,
        `status=${toPrologAtom(entity.status)}`,
        `created_at=${toPrologString(entity.created_at)}`,
        `updated_at=${toPrologString(entity.updated_at)}`,
        `source=${toPrologString(entity.source)}`,
      ];

      if (entity.tags && entity.tags.length > 0) {
        const tagsList = entity.tags.map(toPrologAtom).join(",");
        props.push(`tags=[${tagsList}]`);
      }
      if (entity.owner) props.push(`owner=${toPrologAtom(entity.owner)}`);
      if (entity.priority)
        props.push(`priority=${toPrologAtom(entity.priority)}`);
      if (entity.severity)
        props.push(`severity=${toPrologAtom(entity.severity)}`);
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
        props.push(
          `rests_on=[${entity.rests_on.map(toPrologString).join(",")}]`,
        );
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
        props.push(
          `required_evidence=${toPrologAtom(entity.required_evidence)}`,
        );
      }
      if (entity.type === "scenario" && entity.expects !== undefined) {
        props.push(`expects=${toPrologAtom(entity.expects)}`);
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
        if (value !== undefined)
          props.push(`${field}=${toPrologString(value)}`);
      }
      if (entity.type === "req" && entity.exempts_claims) {
        props.push(
          `exempts_claims=[${entity.exempts_claims.map(toPrologAtom).join(",")}]`,
        );
      }
      // Provenance travels as a JSON object string, like proof_contract.
      if (entity.origin !== undefined) {
        props.push(`origin=${toPrologString(JSON.stringify(entity.origin))}`);
      }
      if (sourceFile) props.push(`sourceFile=${toPrologString(sourceFile)}`);
      if (searchTokens !== undefined && searchTokens.length > 0) {
        props.push(`search_tokens=${toPrologString(searchTokens)}`);
      }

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

      // Add typed fact fields for fact entities
      if (entity.type === "fact") {
        const factFields = serializeTypedFactFields(entity);
        props.push(...factFields);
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

      const propsList = `[${props.join(", ")}]`;
      const goal = `kb_assert_entity(${entity.type}, ${propsList})`;
      pendingEntityGoals.push({
        entity,
        sourceFile: sourceFile ?? entity.source,
        goal,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(
        `Failed to upsert entity ${entity.id}: ${message}${semanticEntityContext(entity, sourceFile ?? entity.source)}`,
      );
    }
  }

  // Persist a changed source as a bounded set of RDF edits.  This retains the
  // per-entity fallback diagnostics while avoiding one Prolog round-trip and
  // journal flush for every symbol/document in the common case.
  const batchRunner = (
    prolog as unknown as {
      queryBatch?: (goals: readonly string[]) => Promise<{
        readonly success: boolean;
        readonly error?: string;
      }>;
    }
  ).queryBatch?.bind(prolog);
  const batchSize = 250;
  for (
    let offset = 0;
    offset < pendingEntityGoals.length;
    offset += batchSize
  ) {
    const chunk = pendingEntityGoals.slice(offset, offset + batchSize);
    const result = batchRunner
      ? await batchRunner(chunk.map(({ goal }) => goal))
      : undefined;
    if (result?.success) {
      entityCount += chunk.length;
      kbModified = true;
      continue;
    }
    // A malformed entity should retain the precise existing error.  The batch
    // transaction has rolled back, so retrying sequentially is safe.
    for (const item of chunk) {
      try {
        const single = await prolog.query(item.goal);
        if (!single.success) {
          const detail =
            single.error ||
            result?.error ||
            `kb_assert_entity failed for ${item.entity.id}`;
          throw new Error(
            `Failed to upsert entity ${item.entity.id}: ${detail}${semanticEntityContext(item.entity, item.sourceFile)}`,
          );
        }
        entityCount++;
        kbModified = true;
      } catch (error) {
        if (
          error instanceof Error &&
          error.message.startsWith("Failed to upsert entity ")
        ) {
          throw error;
        }
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(
          `Failed to upsert entity ${item.entity.id}: ${message}${semanticEntityContext(item.entity, item.sourceFile)}`,
        );
      }
    }
  }

  return { entityCount, kbModified };
}

function semanticEntityContext(
  entity: ExtractedEntity,
  sourceFile: string,
): string {
  const displaySource = path.isAbsolute(sourceFile)
    ? path.relative(process.cwd(), sourceFile)
    : sourceFile;
  const details = [`source=${displaySource}`];
  if (entity.type === "fact") {
    const factKind = getEntityField(entity, "fact_kind");
    if (factKind !== undefined && factKind !== null) {
      details.push(`fact_kind=${String(factKind)}`);
    }
    if (
      factKind === "property_value" &&
      getEntityField(entity, "value_string") === undefined &&
      getEntityField(entity, "value_int") === undefined &&
      getEntityField(entity, "value_number") === undefined &&
      getEntityField(entity, "value_bool") === undefined
    ) {
      details.push("missing value field");
    }
  }
  return ` (${details.join("; ")})`;
}

export function relationshipFailureMessage(
  singleError: string | undefined,
  batchError: string | undefined,
): string {
  return singleError || batchError || "Unknown error";
}

export async function persistRelationships(
  prolog: PrologProcess,
  results: ExtractionResult[],
  shardRelationships: ExtractedRelationship[],
  options: { workspaceRoot?: string } = {},
): Promise<{
  relationshipCount: number;
  kbModified: boolean;
  /**
   * Source files whose own (front-matter) relationships could not be
   * asserted. The caller keeps them out of the sync cache so the next sync
   * extracts them again: an edge whose target failed to compile is otherwise
   * never retried once only the target is fixed.
   */
  retrySources: string[];
}> {
  // Distinct edges asserted: an edge stated in an entity's front matter and in
  // a relationship shard, or extracted twice, is asserted more than once but
  // stored once, so counting assert calls overstates what this sync added.
  const assertedEdges = new Set<string>();
  const countEdge = (type: string, fromId: string, toId: string) => {
    assertedEdges.add(`${type}|${fromId}|${toId}`);
  };
  let kbModified = false;

  // Build ID lookup for relationship resolution
  const idLookup = new Map<string, string>();
  for (const { entity } of results) {
    const filename = path.basename(entity.source, ".md");
    idLookup.set(filename, entity.id);
    idLookup.set(entity.id, entity.id);
  }

  // Collect all relationships from results and shards
  const failedRelationships: Array<{
    rel: ExtractedRelationship;
    fromId: string;
    toId: string;
    error: string;
    sourcePath?: string | undefined;
  }> = [];
  const pendingRelationships: Array<{
    readonly rel: ExtractedRelationship;
    readonly fromId: string;
    readonly toId: string;
    readonly goal: string;
    readonly sourcePath?: string | undefined;
  }> = [];

  for (const { entity, relationships } of results) {
    const sourcePath = entity.source;
    for (const rel of relationships) {
      const fromId = idLookup.get(rel.from) || rel.from;
      const toId = idLookup.get(rel.to) || rel.to;
      try {
        const goal = `kb_assert_relationship(${toPrologAtom(rel.type)}, ${toPrologAtom(fromId)}, ${toPrologAtom(toId)}, [])`;
        pendingRelationships.push({ rel, fromId, toId, goal, sourcePath });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        failedRelationships.push({
          rel,
          fromId,
          toId,
          error: message,
          sourcePath,
        });
      }
    }
  }

  // Assert relationships from shards
  for (const rel of shardRelationships) {
    try {
      const goal = `kb_assert_relationship(${toPrologAtom(rel.type)}, ${toPrologAtom(rel.from)}, ${toPrologAtom(rel.to)}, [])`;
      pendingRelationships.push({
        rel,
        fromId: rel.from,
        toId: rel.to,
        goal,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failedRelationships.push({
        rel,
        fromId: rel.from,
        toId: rel.to,
        error: message,
      });
    }
  }

  const relationshipBatchRunner = (
    prolog as unknown as {
      queryBatch?: (goals: readonly string[]) => Promise<{
        readonly success: boolean;
        readonly error?: string;
      }>;
    }
  ).queryBatch?.bind(prolog);
  const relationshipBatchSize = 250;
  for (
    let offset = 0;
    offset < pendingRelationships.length;
    offset += relationshipBatchSize
  ) {
    const chunk = pendingRelationships.slice(
      offset,
      offset + relationshipBatchSize,
    );
    const batch = relationshipBatchRunner
      ? await relationshipBatchRunner(chunk.map(({ goal }) => goal))
      : undefined;
    if (batch?.success) {
      for (const item of chunk)
        countEdge(item.rel.type, item.fromId, item.toId);
      kbModified = true;
      continue;
    }
    // One failing relationship (a dangling link is enough) rolls the whole
    // batch back. Keep the ones that do assert in one more round trip and
    // retry only the failures one by one for their exact errors, instead of
    // one round trip per relationship of the batch.
    const failedPositions = relationshipBatchRunner
      ? await assertRelationshipsReporting(prolog, chunk)
      : null;
    const retried =
      failedPositions === null
        ? chunk
        : chunk.filter((_, index) => failedPositions.has(index + 1));
    if (failedPositions !== null) {
      chunk.forEach((item, index) => {
        if (failedPositions.has(index + 1)) return;
        countEdge(item.rel.type, item.fromId, item.toId);
        kbModified = true;
      });
    }
    for (const item of retried) {
      try {
        const single = await prolog.query(item.goal);
        if (single.success) {
          countEdge(item.rel.type, item.fromId, item.toId);
          kbModified = true;
        } else {
          failedRelationships.push({
            rel: item.rel,
            fromId: item.fromId,
            toId: item.toId,
            error: relationshipFailureMessage(single.error, batch?.error),
            sourcePath: item.sourcePath,
          });
        }
      } catch (error) {
        failedRelationships.push({
          rel: item.rel,
          fromId: item.fromId,
          toId: item.toId,
          error: error instanceof Error ? error.message : String(error),
          sourcePath: item.sourcePath,
        });
      }
    }
  }

  // Retry failed relationships
  const retryCount = 3;
  let resetAttempted = false;
  // A pass with nothing left to retry does nothing.
  for (let pass = 0; pass < retryCount; pass++) {
    const remainingFailed: typeof failedRelationships = [];

    for (const failure of failedRelationships) {
      const { rel, fromId, toId, sourcePath } = failure;
      try {
        const goal = `kb_assert_relationship(${toPrologAtom(rel.type)}, ${toPrologAtom(fromId)}, ${toPrologAtom(toId)}, [])`;
        const result = await prolog.query(goal);
        if (result.success) {
          countEdge(rel.type, fromId, toId);
          kbModified = true;
        } else {
          remainingFailed.push({
            rel,
            fromId,
            toId,
            // An attempt without detail keeps the earlier explanation.
            error: result.error || failure.error,
            sourcePath,
          });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        remainingFailed.push({ rel, fromId, toId, error: message, sourcePath });
      }
    }

    failedRelationships.length = 0;
    failedRelationships.push(...remainingFailed);

    const allLookLikeSessionFailures =
      remainingFailed.length > 0 &&
      remainingFailed.every(({ error }) => isQueryFailedError(error));

    // If every pending relationship fails with generic query errors, attempt one
    // best-effort Prolog restart before the next retry pass to recover from a
    // potentially poisoned interactive session.
    if (
      allLookLikeSessionFailures &&
      !resetAttempted &&
      pass + 1 < retryCount
    ) {
      resetAttempted = true;
      await tryResetPrologProcess(prolog);
    }
  }

  // Log remaining failures
  if (failedRelationships.length > 0) {
    console.warn(
      `\nWarning: ${failedRelationships.length} relationship(s) failed to sync:`,
    );
    const seen = new Set<string>();
    for (const { rel, fromId, toId, error } of failedRelationships) {
      const key = `${rel.type}:${fromId}->${toId}`;
      if (!seen.has(key)) {
        seen.add(key);
        console.warn(`  - ${rel.type}: ${fromId} -> ${toId}`);
        console.warn(`    Error: ${error}`);
      }
    }
    const missingEntities = failedRelationships.filter(({ error }) =>
      error.toLowerCase().includes("entity does not exist"),
    );
    const invalidRels = failedRelationships.filter(({ error }) =>
      error.includes("Invalid relationship"),
    );
    if (missingEntities.length > 0) {
      // Collect unique missing entity IDs from error messages
      const missingIds = new Set<string>();
      for (const { error } of missingEntities) {
        const match = error.match(/does not exist: (.+)/);
        const missingId = match?.[1];
        if (missingId !== undefined) {
          missingIds.add(missingId.trim());
        }
      }
      const idList = [...missingIds].sort().join(", ");
      console.warn(
        `\nTip: ${missingEntities.length} relationship(s) reference ${missingIds.size} missing entity/ies: ${idList}.`,
      );
      console.warn(
        "  Create the missing docs (e.g., docs/requirements/REQ-*.md) or remove stale relationships.",
      );
      const untrackedMatches =
        options.workspaceRoot !== undefined
          ? findUntrackedDocumentMatches(options.workspaceRoot, [...missingIds])
          : new Map<string, string>();
      for (const [id, docPath] of untrackedMatches) {
        console.warn(
          `  Note: document for ${id} exists at ${docPath} but is untracked, so sync ignores it. Stage it with \`git add ${docPath}\` (staging is enough; no commit required) and sync again.`,
        );
      }
    } else if (invalidRels.length > 0) {
      console.warn(
        "\nTip: Check that relationship types and directions match the allowed schema (e.g., implements symbol→req, verified_by req→test).",
      );
    } else {
      console.warn(
        "\nTip: Ensure target entities exist before creating relationships.",
      );
    }
  }

  const retrySources = [
    ...new Set(
      failedRelationships.flatMap(({ sourcePath }) =>
        sourcePath ? [sourcePath] : [],
      ),
    ),
  ].sort();
  return { relationshipCount: assertedEdges.size, kbModified, retrySources };
}
