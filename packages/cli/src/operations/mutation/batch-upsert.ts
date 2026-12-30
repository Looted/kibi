import { InputError, KbRejection, prefixedFailure } from "../../cli-errors.js";
import type {
  OperationContext,
  PrologPort,
} from "../../public/operations/runtime-types.js";
import { buildWhatIfAnalysisGoal, upsertFailure } from "./contradictions.js";
import { preflightRelationshipRemovals } from "./delete.js";
import type { RelationshipRemovalPreflight } from "./delete.js";
import type { DerivedFieldReport } from "./derived-fields.js";
import type {
  PlannedFactInput,
  RelationshipInput,
  RelationshipSelectorInput,
  StagedUpsertState,
  UpsertInput,
  ValidateUpsertPayload,
} from "./types.js";
import { validateUpsertForCommit } from "./upsert.js";
import { isBlockingWitness, parseWhatIfAnalysis } from "./what-if.js";

/**
 * A batch upsert: the payload written together with the facts it is grounded
 * on (plannedFacts) and the relationships it removes (removeRelationships).
 * A dry run previews it; a write applies all of it or none of it. This module
 * holds what both share: the in-order staging of the facts, the removal
 * preflight, and the one joint contradiction preview over the whole batch.
 */
export function isBatchUpsert(input: UpsertInput): boolean {
  return (
    input.plannedFacts !== undefined || input.removeRelationships !== undefined
  );
}

export const SYMBOL_BATCH_ISSUE = {
  rule: "symbol_batch_unsupported",
  field: "plannedFacts",
} as const;

/**
 * A symbol write refreshes generated coordinates under its own lock, so it
 * is not part of an atomic batch: refused the same way by the dry run and
 * the write.
 */
export function assertBatchPayload(input: UpsertInput): void {
  if (!isBatchUpsert(input) || input.type !== "symbol") return;
  throw new KbRejection(
    "VALIDATION_FAILED",
    `Upsert of ${input.id} rejected: plannedFacts and removeRelationships batch the writes of a requirement, scenario, test or fact, not a symbol (a symbol write refreshes generated coordinates on its own). Upsert the symbol alone, and remove relationships with kb_delete or from the requirement's upsert.`,
    [SYMBOL_BATCH_ISSUE],
  );
}

export type StagedFacts = Readonly<{
  staged: StagedUpsertState;
  /** The values Kibi computed for the planned facts, each by its place. */
  derived: readonly DerivedFieldReport[];
  steps: readonly {
    entity: Readonly<Record<string, unknown>>;
    relationships: readonly RelationshipInput[];
    input: UpsertInput;
  }[];
}>;

/**
 * Validate the planned facts in order, each against the live store plus the
 * facts before it, exactly as kb_apply_plan validates a plan's steps. The
 * result is the staged state the payload's own validation reads: a planned
 * fact counts as a live relationship target and its claim_key is read from
 * the plan, so a requirement can be previewed or written with its facts as
 * one batch.
 */
export async function stagePlannedFacts(
  input: UpsertInput,
  context: OperationContext,
): Promise<StagedFacts | null> {
  const planned = input.plannedFacts;
  if (planned === undefined) return null;
  if (!Array.isArray(planned))
    throw new KbRejection(
      "ENTITY_VALIDATION_FAILED",
      "plannedFacts must be an array of fact upsert payloads",
    );
  const entities = new Map<string, Readonly<Record<string, unknown>>>();
  const relationships: RelationshipInput[] = [];
  const derived: DerivedFieldReport[] = [];
  const steps: {
    entity: Readonly<Record<string, unknown>>;
    relationships: readonly RelationshipInput[];
    input: UpsertInput;
  }[] = [];
  for (const [index, fact] of planned.entries()) {
    const id = typeof fact?.id === "string" ? fact.id : `#${index + 1}`;
    if (fact?.type !== "fact")
      throw new KbRejection(
        "ENTITY_VALIDATION_FAILED",
        `planned fact ${id} is invalid: plannedFacts stages fact entities only (got type '${String(fact?.type)}')`,
      );
    if (fact.id === input.id)
      throw new KbRejection(
        "ENTITY_VALIDATION_FAILED",
        `planned fact ${id} is invalid: it has the same id as the payload`,
      );
    if (entities.has(fact.id))
      throw new KbRejection(
        "ENTITY_VALIDATION_FAILED",
        `planned fact ${id} is invalid: plannedFacts lists it more than once`,
      );
    try {
      const factInput = plannedFactUpsert(fact);
      const { validated, derivedFields = [] } = await validateUpsertForCommit(
        factInput,
        context,
        { staged: { entities, relationships: [...relationships] } },
      );
      derived.push(
        ...derivedFields.map(({ field, action }) => ({
          field: `plannedFacts[${index}].${field}`,
          action,
        })),
      );
      entities.set(fact.id, validated.entity);
      relationships.push(...validated.relationships);
      steps.push({
        entity: validated.entity,
        relationships: validated.relationships,
        input: factInput,
      });
    } catch (error) {
      const prefix = `planned fact ${id} is invalid: `;
      // A refused key or shape keeps its class, as the payload's own would.
      if (error instanceof InputError) throw prefixedFailure(prefix, error);
      if (
        error instanceof KbRejection &&
        error.code === "ENTITY_VALIDATION_FAILED"
      )
        throw new KbRejection(
          error.code,
          `${prefix}${error.message}`,
          atPlace(error.issues, index),
          error.retry,
        );
      throw new KbRejection(
        "VALIDATION_FAILED",
        `${prefix}${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  return { staged: { entities, relationships }, derived, steps };
}

/** The refusals of a planned fact whose key the retry can derive. */
const KEY_RULES = new Set(["claim_key_mismatch", "canonical_key_mismatch"]);

/**
 * The issues of a planned fact's refusal. A refused key is named by the fact's
 * place, so the retry replaces the key of that fact.
 */
function atPlace(
  issues: KbRejection["issues"],
  index: number,
): KbRejection["issues"] {
  return issues.map((issue) =>
    KEY_RULES.has(issue.rule)
      ? { ...issue, field: `plannedFacts[${index}].${issue.field}` }
      : issue,
  );
}

function plannedFactUpsert(fact: PlannedFactInput): UpsertInput {
  return {
    type: fact.type,
    id: fact.id,
    properties: fact.properties,
    ...(fact.relationships !== undefined
      ? { relationships: fact.relationships }
      : {}),
    ...(fact.document !== undefined ? { document: fact.document } : {}),
  };
}

function selectorKey(selector: RelationshipSelectorInput): string {
  return `${selector.type}\0${selector.from}\0${selector.to}`;
}

/**
 * What removeRelationships would remove, read without writing: every
 * selector must name a relationship that exists (in the store, a
 * relationship shard or an authored document) once, and none may be added by
 * the same batch. Any problem refuses the whole batch with every cause
 * listed. Null when the input removes nothing.
 */
export async function planBatchRemovals(
  input: UpsertInput,
  context: OperationContext,
  added: readonly RelationshipInput[],
): Promise<RelationshipRemovalPreflight | null> {
  const selectors = input.removeRelationships;
  if (selectors === undefined) return null;
  if (!Array.isArray(selectors))
    throw new KbRejection(
      "VALIDATION_FAILED",
      "removeRelationships must be an array of {type, from, to} relationships",
    );
  const additions = new Set(
    added.map((relationship) =>
      selectorKey({
        type: String(relationship.type),
        from: String(relationship.from),
        to: String(relationship.to),
      }),
    ),
  );
  const conflicts = selectors
    .filter((selector) => additions.has(selectorKey(selector)))
    .map(
      (selector) =>
        `${selector.type} ${selector.from}->${selector.to} is also added by this batch`,
    );
  if (conflicts.length > 0)
    throw new KbRejection(
      "VALIDATION_FAILED",
      `Upsert of ${input.id} rejected: removeRelationships: ${conflicts.join("; ")}. Nothing was written.`,
    );
  const removal = await preflightRelationshipRemovals(selectors, context);
  if (removal.errors.length > 0)
    throw new KbRejection(
      "VALIDATION_FAILED",
      `Upsert of ${input.id} rejected: removeRelationships: ${removal.errors.join("; ")}. Nothing was written.`,
    );
  return removal;
}

/** The compiled edges a removal retracts, as relationship rows. */
export function retractedEdges(
  removal: RelationshipRemovalPreflight | null,
): RelationshipInput[] {
  if (removal === null) return [];
  return removal.preflight
    .filter((selector) => removal.liveByKey.get(selectorKey(selector)) === true)
    .map((selector) => ({
      type: selector.type,
      from: selector.from,
      to: selector.to,
    }));
}

/**
 * The one contradiction preview of a batch: the facts, the payload and the
 * removals are staged together in a rolled-back transaction and the
 * witnesses the KB would then hold are compared with the current KB's. A
 * blocking witness the batch introduces refuses it the way the commit would
 * refuse the last write of the batch, before anything is written; the full
 * split is returned so an agent sees the conflict before any fact exists.
 */
export async function previewBatchContradictions(
  prolog: PrologPort,
  input: UpsertInput,
  entity: Readonly<Record<string, unknown>>,
  relationships: readonly RelationshipInput[],
  facts: StagedFacts | null,
  removal: RelationshipRemovalPreflight | null,
): Promise<NonNullable<ValidateUpsertPayload["whatIf"]>> {
  const retracted = retractedEdges(removal);
  const result = await prolog.query(
    buildWhatIfAnalysisGoal([
      ...(facts?.steps ?? []).map((step) => ({
        entity: step.entity,
        relationships: step.relationships,
        skipContradictionCheck: true,
      })),
      { entity, relationships, skipContradictionCheck: true },
      ...(retracted.length > 0
        ? [
            {
              entity: { id: input.id, type: input.type },
              relationships: retracted,
              skipContradictionCheck: true,
              relationshipsRemoved: true,
            },
          ]
        : []),
    ]),
  );
  if (!result.success)
    throw upsertFailure(input.id, result.error, result.errorRecord);
  const analysis = parseWhatIfAnalysis(result.bindings.JsonString);
  if (analysis === null)
    throw new Error(
      `Failed to preview ${input.id} with planned facts: the staged contradiction analysis could not be read`,
    );
  const skip = input._skipContradictionCheck === true;
  const blocking = skip ? [] : analysis.introduced.filter(isBlockingWitness);
  if (blocking.length > 0) {
    const conflicts = blocking.map((witness) => {
      const others = witness.requirements.filter((id) => id !== input.id);
      return `  - Conflicts with ${others.join(", ") || witness.requirements.join(", ")}: ${witness.reason}`;
    });
    throw new KbRejection(
      "SEMANTIC_CONTRADICTION",
      `Contradiction detected for requirement ${input.id} once its planned facts are written:\n${conflicts.join("\n")}\n\nTo resolve:\n  1. Add a supersedes relationship from the new requirement to the conflicting one, OR\n  2. Deprecate the conflicting requirement before creating the new one. (stage=contradiction_check, plannedFacts staged)`,
    );
  }
  return {
    introduced: analysis.introduced,
    removed: analysis.removed,
    unchanged: analysis.unchanged,
  };
}
