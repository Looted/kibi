import { isDeepStrictEqual } from "node:util";
import type { RejectionIssue } from "@getkibi/agent-core/usage-telemetry";
import { loadEntities } from "../../public/operations/discovery-entities.js";
import { leftOutLine } from "../../public/operations/input-forms.js";
import {
  LOSSY_RETRY_REASON,
  NOT_READY_PREFIX,
  RETRY_REASON,
  type RetryAction,
  placeholder,
  retryAction,
} from "../../public/operations/input-recovery.js";
import type { OperationContext } from "../../public/operations/runtime-types.js";
import entitySchema from "../../public/schemas/entity.js";
import {
  canonicalPredicateKey,
  semanticClaimKey,
} from "../semantic-advisor/clauses.js";
import { SYMBOL_BATCH_ISSUE } from "./batch-upsert.js";
import { inheritStoredIdentity } from "./derived-fields.js";
import {
  REASON_PLACEMENT_ISSUE,
  withReasonFieldsMoved,
} from "./reason-placement.js";
import { RELATIONSHIP_SOURCE_MISMATCH_ISSUE } from "./relationships.js";
import { retrySymbol, withoutSchemaPlanned } from "./schema-links.js";
import { storedEntityLookup } from "./stored-entity.js";
import {
  factKindShapeHints,
  fixTypedValueProperties,
  strayValueFields,
  typedValueCorrection,
} from "./strict-fact.js";
import {
  SUPERSEDE_REASON_ISSUE,
  carriedReason,
  supersedeReasons,
} from "./supersede-reason.js";
import type {
  ImplementedByInput,
  PlannedFactInput,
  RelationshipInput,
  UpsertInput,
} from "./types.js";
import {
  RELATIONSHIP_SHAPE_ISSUE,
  withRetryRelationships,
} from "./upsert-input.js";
import { FIRM_REF_ISSUE } from "./upsert.js";
import { isUpsertEntityProperty } from "./validation.js";

/**
 * Exhaustive structural retry registry for `kb_upsert` refusals.
 * Every known refusal issue rule maps to either a retry builder or an explicit
 * `no_retry` entry explaining why guessing a retry would be unsafe or moot.
 */

type UpsertRetryContext = Readonly<{
  input: UpsertInput;
  context: OperationContext;
  resolveFileDeclarations: (
    sourceFile: string,
    requirementId: string,
    planned?: boolean,
  ) => Promise<
    | Readonly<{
        names: readonly string[];
        behavioralCount?: number;
        resolves: (symbol: string) => boolean;
        unplannable?: true;
        /** A schema's offered names, nearest first, never reordered. */
        choices?: (symbol: string) => readonly string[];
      }>
    | undefined
  >;
  symbolChoice: (
    names: readonly string[],
    requested?: string,
    behavioralCount?: number,
  ) => string;
}>;

type UpsertRetryResult = Readonly<{
  retry: Record<string, unknown>;
  reason?: string;
}>;

type UpsertRetryHandler =
  | ((ctx: UpsertRetryContext) => Promise<UpsertRetryResult | undefined>)
  | Readonly<{ kind: "no_retry"; reason: string }>;

const GROUNDING_REL_TYPES = new Set([
  "requires_property",
  "requires_predicate",
  "requires_rule",
  "constrains",
]);

const ID_PREFIX_TYPES: Readonly<Record<string, string>> = {
  "REQ-": "req",
  "SCEN-": "scenario",
  "TEST-": "test",
  "SYM-": "symbol",
  "FACT-": "fact",
  "ADR-": "adr",
  "FLAG-": "flag",
  "EVT-": "event",
};

/** The fields of a fact upsert the plannedFacts form carries whole. */
const AGGREGATE_CARRIED_FIELDS = new Set([
  "type",
  "id",
  "properties",
  "document",
  "relationships",
  "dryRun",
]);

const GENERATED_COORDINATE_FIELDS = new Set([
  "sourceLine",
  "sourceColumn",
  "sourceEndLine",
  "sourceEndColumn",
]);

export { fixTypedValueProperties };

function inferEntityTypeFromId(id: string): string {
  for (const [prefix, type] of Object.entries(ID_PREFIX_TYPES)) {
    if (id.startsWith(prefix)) return type;
  }
  return placeholder("the source entity type");
}

/**
 * D3: Rewrite a `RELATIONSHIP_SOURCE_MISMATCH` into the owner's aggregate form:
 * - `SYM -> REQ` (`implements`) on a `req` upsert -> `implementedBy` (when symbol is known)
 * - `REQ -> FACT` (`requires_*` / `constrains`) on a `fact` upsert -> `req` upsert with `plannedFacts`
 * - any other reversed edge -> upsert of the owning `from` entity
 */
export async function buildSourceMismatchRetry(
  ctx: UpsertRetryContext,
): Promise<UpsertRetryResult | undefined> {
  const { input, context } = ctx;
  const relationships = input.relationships ?? [];
  const mismatched = relationships.filter((rel) => rel.from !== input.id);
  const first = mismatched[0];
  if (first === undefined || typeof first.from !== "string") return undefined;

  const sameOwner = mismatched.every((rel) => rel.from === first.from);
  if (!sameOwner) return undefined;

  const ownerId = first.from;
  const ownRelationships = relationships.filter((rel) => rel.from === input.id);

  // Case 1: `SYM -> REQ` (implements) on a `req` upsert -> `implementedBy`
  if (
    input.type === "req" &&
    mismatched.every(
      (rel) => rel.type === "implements" && rel.to === input.id,
    ) &&
    context.prolog !== undefined
  ) {
    const loaded = await loadEntities(context.prolog, {
      id: ownerId,
      type: "symbol",
    });
    const sym = loaded[0];
    // A title its file no longer declares would be refused as implementedBy.
    const declared =
      typeof sym?.sourceFile === "string" && typeof sym?.title === "string"
        ? await ctx.resolveFileDeclarations(sym.sourceFile, input.id)
        : undefined;
    if (
      typeof sym?.sourceFile === "string" &&
      typeof sym?.title === "string" &&
      declared?.resolves(sym.title) === true
    ) {
      const existingImpl = Array.isArray(input.implementedBy)
        ? input.implementedBy
        : [];
      const { relationships: _dropRels, ...restInput } = input;
      const next: Record<string, unknown> = {
        ...restInput,
        implementedBy: [
          ...existingImpl,
          { sourceFile: sym.sourceFile, symbol: sym.title },
        ],
        ...(ownRelationships.length > 0
          ? { relationships: ownRelationships }
          : {}),
      };
      return { retry: next };
    }
  }

  // Case 2: `REQ -> FACT` (`requires_*`/`constrains`) on a `fact` upsert -> `req` upsert with `plannedFacts`
  // A call holding anything the aggregate has no place for takes case 3, whose
  // refusal names what its retry leaves out.
  if (
    input.type === "fact" &&
    Object.keys(input).every((key) => AGGREGATE_CARRIED_FIELDS.has(key)) &&
    mismatched.every(
      (rel) =>
        typeof rel.type === "string" &&
        GROUNDING_REL_TYPES.has(rel.type) &&
        rel.to === input.id,
    )
  ) {
    const factKind = (input.properties as Record<string, unknown> | undefined)
      ?.fact_kind;
    const adjustedRelationships: RelationshipInput[] = [];
    let rewritten: string | undefined;
    for (const rel of mismatched) {
      if (rel.type === "constrains" && factKind !== "subject") {
        const mappedType =
          factKind === "property_value"
            ? "requires_property"
            : factKind === "predicate"
              ? "requires_predicate"
              : factKind === "rule"
                ? "requires_rule"
                : undefined;
        if (mappedType === undefined) return undefined;
        adjustedRelationships.push({ ...rel, type: mappedType });
        rewritten = mappedType;
      } else {
        adjustedRelationships.push(rel);
      }
    }
    const plannedFact: Record<string, unknown> = {
      type: "fact",
      id: input.id,
      properties: input.properties ?? {},
      ...(ownRelationships.length > 0
        ? { relationships: ownRelationships }
        : {}),
      ...(input.document !== undefined ? { document: input.document } : {}),
    };
    const created = await newOwnerProperties(ownerId, "req", context);
    return {
      retry: {
        type: "req",
        id: ownerId,
        ...created,
        plannedFacts: [plannedFact],
        relationships: adjustedRelationships,
        ...(input.dryRun === true ? { dryRun: true } : {}),
      },
      reason: `Rewritten into one atomic requirement upsert using plannedFacts so the requirement owns its grounding relationship.${rewritten === undefined ? "" : ` The constrains link sent is written as ${rewritten}, the grounding link a ${String(factKind)} fact takes.`}${created.properties === undefined ? "" : ` ${ownerId} is not stored yet: replace its placeholders too.`}`,
    };
  }

  // Case 3: Generic reversed edge -> upsert of the owning entity.
  let ownerType = inferEntityTypeFromId(ownerId);
  if (context.prolog !== undefined && ownerType.startsWith("<")) {
    const found = await loadEntities(context.prolog, { id: ownerId });
    if (typeof found[0]?.type === "string") ownerType = found[0].type;
  }
  const hasOwnPayload =
    Object.keys(input.properties ?? {}).length > 0 ||
    input.document !== undefined;
  // An owner whose type is still a placeholder cannot be looked up.
  const created = ownerType.startsWith("<")
    ? {}
    : await newOwnerProperties(ownerId, ownerType, context);
  return {
    retry: {
      type: ownerType,
      id: ownerId,
      ...created,
      relationships: mismatched as RelationshipInput[],
      ...(input.dryRun === true ? { dryRun: true } : {}),
    },
    ...(hasOwnPayload
      ? {
          reason: `${LOSSY_RETRY_REASON} Upsert ${input.id} first (without the reversed relationship), then attach the relationship on ${ownerId}.`,
        }
      : {}),
  };
}

/**
 * The properties an upsert of `id` has to send to create it: a placeholder for
 * the title and the status of an entity neither stored nor authored, which
 * would otherwise be refused when the retry is sent. Nothing for one that
 * exists, and nothing without a store to ask.
 */
async function newOwnerProperties(
  id: string,
  type: string,
  context: OperationContext,
): Promise<{ properties?: Record<string, string> }> {
  if (context.prolog === undefined) return {};
  const { filled } = await inheritStoredIdentity(
    { type, id, properties: {} } as unknown as UpsertInput,
    context,
    storedEntityLookup(context.prolog, id, type),
    undefined,
  );
  if (filled.length > 0) return {};
  return {
    properties: {
      title: placeholder(`${type} title`),
      status: placeholder(`${type} status`),
    },
  };
}

/** The key a fact's own text or predicate gives, or undefined. */
function derivedClaimKey(
  properties: Readonly<Record<string, unknown>>,
): string | undefined {
  return typeof properties.claim_text === "string" &&
    properties.claim_text.trim() !== ""
    ? semanticClaimKey(properties.claim_text)
    : undefined;
}

function derivedCanonicalKey(
  properties: Readonly<Record<string, unknown>>,
): string | undefined {
  const { predicate_name: name, predicate_args: args } = properties;
  return typeof name === "string" &&
    name.trim() !== "" &&
    Array.isArray(args) &&
    args.length > 0 &&
    args.every((arg): arg is string => typeof arg === "string")
    ? canonicalPredicateKey(name, args)
    : undefined;
}

/**
 * The call with every sent `field` that does not follow from its own fact
 * replaced by the key that does, in the payload and in each planned fact.
 * Undefined when there is none to replace.
 */
function withDerivedKeys(
  input: UpsertInput,
  field: "claim_key" | "canonical_key",
  derive: typeof derivedClaimKey,
): UpsertRetryResult | undefined {
  let replaced = false;
  const fixed = <Payload extends object>(payload: Payload): Payload => {
    const properties = (payload as { properties?: unknown }).properties;
    if (typeof properties !== "object" || properties === null) return payload;
    const sent = properties as Record<string, unknown>;
    const key = derive(sent);
    if (sent[field] === undefined || key === undefined || sent[field] === key)
      return payload;
    replaced = true;
    return { ...payload, properties: { ...sent, [field]: key } };
  };
  const own = fixed(input);
  const retry = Array.isArray(input.plannedFacts)
    ? { ...own, plannedFacts: input.plannedFacts.map(fixed) }
    : own;
  return replaced
    ? { retry: retry as Record<string, unknown>, reason: RETRY_REASON }
    : undefined;
}

/** The reason of a typed-value retry, naming each value it does not carry. */
function typedValueReason(
  input: UpsertInput,
  fixed: Readonly<Record<string, unknown>>,
): string {
  const properties = (input.properties ?? {}) as Properties;
  const replaced = replacedFields(properties, fixed);
  const strays = strayValueFields(properties);
  const lost =
    replaced.length === 0
      ? ""
      : replaced.every((name) => strays.includes(name))
        ? ` Not carried: ${replaced.join(", ")}, because value_${String(properties.value_type)} already holds a value of the declared value_type.`
        : ` Not carried: ${replaced.join(", ")}.`;
  const correction = typedValueCorrection(properties);
  return correction === undefined
    ? `${RETRY_REASON}${lost}`
    : `${notReadyOpening(input, { ...input, properties: fixed })} ${correction}${lost}`;
}

/** The place atPlace gives each issue of a refused planned fact. */
const PLANNED_PLACE = /^plannedFacts\[(\d+)\]/;

/** The rules whose planned-fact retry can be ready: Kibi derives the key. */
const DERIVABLE_KEY_RULES = new Set([
  "claim_key_mismatch",
  "canonical_key_mismatch",
]);

/** The rules whose payload handler rewrites typed value fields. */
const TYPED_VALUE_RULES = new Set(["fact_kind_shape", "additionalProperties"]);

/** A placeholder for `field`, listing the values the entity schema allows. */
function fieldPlaceholder(
  field: string,
  allowed: readonly string[] | undefined = enumOf(field),
): string {
  return placeholder(
    allowed === undefined ? field : `one of ${allowed.join(", ")}`,
  );
}

function enumOf(field: string): readonly string[] | undefined {
  const declared = entitySchema.properties as Readonly<
    Record<string, { enum?: readonly string[] }>
  >;
  return declared[field]?.enum;
}

/** Whether the fact's operator takes another value_type than the one it has. */
function refusesOperator(fact: Readonly<Record<string, unknown>>): boolean {
  return factKindShapeHints(fact).some((hint) => hint.startsWith("operator "));
}

/**
 * The fields the shape check still refuses in `fact`, each with the
 * placeholder to put there. Read from the check's own hints, so the two agree.
 */
function shapeGaps(
  fact: Readonly<Record<string, unknown>>,
): [string, string][] {
  return factKindShapeHints(fact).flatMap((hint): [string, string][] => {
    const missing = /^fact_kind '\w+' requires (\w+(?:, \w+)*)\.$/.exec(hint);
    if (missing !== null)
      return (missing[1] as string)
        .split(", ")
        .filter((field) => field !== "canonical_key")
        .map((field) => [field, fieldPlaceholder(field)]);
    if (hint.includes("equal lengths"))
      return [
        ["argument_types", placeholder("one type for each of argument_names")],
      ];
    if (!hint.startsWith("operator ")) return [];
    const allowed = enumOf("operator")?.filter(
      (operator) => !refusesOperator({ ...fact, operator }),
    );
    return [["operator", fieldPlaceholder("operator", allowed)]];
  });
}

function holdsPlaceholder(value: unknown): boolean {
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === "string" && /^<.*>$/.test(first);
}

type Properties = Readonly<Record<string, unknown>>;

/**
 * The sent fields `next` drops or holds another value in. The same value read
 * as its own type ("3" as 3, a text as a one-item list) is still held.
 */
function replacedFields(sent: Properties, next: Properties): string[] {
  return Object.keys(sent).filter(
    (name) =>
      !(name in next) ||
      (!isDeepStrictEqual(sent[name], next[name]) &&
        String(sent[name]) !== String(next[name])),
  );
}

/**
 * How a reason that is not ready begins. leftOutOfRetry puts the lossy opening
 * before any reason that lacks it, so one that leaves a value out starts so.
 */
function notReadyOpening(input: UpsertInput, retry: Properties): string {
  return leftOutLine(input as unknown as Properties, retry, "") === undefined
    ? NOT_READY_PREFIX
    : LOSSY_RETRY_REASON;
}

/**
 * One refused planned fact as the retry carries it: every issue listed for it
 * applied, with the fixes Kibi can make and a placeholder in each field it
 * cannot fix.
 */
async function fixedPlannedFact(
  context: OperationContext,
  fact: PlannedFactInput,
  issues: readonly RejectionIssue[],
): Promise<PlannedFactInput> {
  const sent = (fact.properties ?? {}) as Properties;
  const typed = issues.some((issue) => TYPED_VALUE_RULES.has(issue.rule));
  const next: Record<string, unknown> = {
    ...((typed ? fixTypedValueProperties(sent) : undefined) ?? sent),
  };
  // A lone value of the wrong kind is the caller's to give.
  const unfit = /^Correct (value_\w+): it must be (.+)\.$/.exec(
    (typed ? typedValueCorrection(sent) : undefined) ?? "",
  );
  if (unfit !== null)
    next[unfit[1] as string] = placeholder(unfit[2] as string);
  let { id } = fact;
  for (const issue of issues) {
    // The field of the issue, without the place atPlace gave it.
    const field = issue.field?.split(".")[1];
    if (issue.rule === "additionalProperties") {
      // The issue names no unknown key (telemetry reads it), so the fact does.
      for (const name of Object.keys(next))
        if (!isUpsertEntityProperty(name)) delete next[name];
    } else if (issue.rule === "fact_kind_shape") {
      // A stored fact lends the fields an update leaves out.
      const stored =
        context.prolog === undefined
          ? undefined
          : (await loadEntities(context.prolog, { id, type: "fact" }))[0];
      for (const [name, value] of shapeGaps({
        ...stored,
        ...next,
        type: "fact",
      }))
        next[name] = value;
    } else if (field === "id") {
      id = placeholder("id");
    } else if (
      field !== undefined &&
      (field in sent || issue.rule === "required")
    ) {
      next[field] = fieldPlaceholder(field);
    }
  }
  return { ...fact, id, properties: next };
}

/**
 * The retry for refused planned facts, built from all their issues at once.
 * The payload's handlers fix the payload's own fields, so only key rules that
 * replace the key of each refused fact are ready. Anything else is not ready.
 */
async function plannedFactsRetry(
  ctx: UpsertRetryContext,
  issues: readonly RejectionIssue[],
): Promise<UpsertRetryResult | undefined> {
  const planned = ctx.input.plannedFacts ?? [];
  const places = new Map<number, RejectionIssue[]>();
  for (const issue of issues) {
    const index = Number(PLANNED_PLACE.exec(issue.field ?? "")?.[1]);
    if (planned[index] !== undefined)
      places.set(index, [...(places.get(index) ?? []), issue]);
  }
  if (places.size === 0) return undefined;
  if (issues.every((issue) => DERIVABLE_KEY_RULES.has(issue.rule))) {
    let input = ctx.input;
    for (const rule of new Set(issues.map((issue) => issue.rule))) {
      const handler = UPSERT_RETRY_HANDLERS[rule] as Exclude<
        UpsertRetryHandler,
        { kind: "no_retry" }
      >;
      const keyed = await handler({ ...ctx, input });
      input = (keyed?.retry as UpsertInput | undefined) ?? input;
    }
    if (
      [...places.keys()].every((at) => input.plannedFacts?.[at] !== planned[at])
    )
      return {
        retry: input as unknown as Record<string, unknown>,
        reason: RETRY_REASON,
      };
  }
  const facts = [...planned];
  const replaced: string[] = [];
  for (const [index, own] of places) {
    const fact = planned[index] as PlannedFactInput;
    const fixed = await fixedPlannedFact(ctx.context, fact, own);
    facts[index] = fixed;
    replaced.push(
      ...[
        ...(fixed.id === fact.id ? [] : ["id"]),
        ...replacedFields(
          (fact.properties ?? {}) as Properties,
          fixed.properties as Properties,
        ),
      ].map((name) => `plannedFacts[${index}].${name}`),
    );
  }
  const retry = { ...ctx.input, plannedFacts: facts };
  const named = [...places.keys()]
    .map((at) => `plannedFacts[${at}]`)
    .join(", ");
  const toFill = [...places.keys()].some((at) => {
    const fact = facts[at] as PlannedFactInput;
    return [fact.id, ...Object.values(fact.properties ?? {})].some(
      holdsPlaceholder,
    );
  });
  return {
    retry,
    reason: [
      notReadyOpening(ctx.input, retry),
      `Correct ${named} as the message says${toFill ? " and replace each <placeholder>" : ""} before sending it again.`,
      // Several value fields are the caller's to choose between.
      ...[...places.keys()].map((at) => {
        const correction = typedValueCorrection(
          (planned[at]?.properties ?? {}) as Properties,
        );
        return correction?.startsWith("Several") ? correction : undefined;
      }),
      replaced.length > 0 ? `Not carried: ${replaced.join(", ")}.` : undefined,
    ]
      .filter((part) => part !== undefined)
      .join(" "),
  };
}

/**
 * Exhaustive registry of `kb_upsert` refusal rules -> retry strategy.
 */
export const UPSERT_RETRY_HANDLERS: Readonly<
  Record<string, UpsertRetryHandler>
> = {
  [RELATIONSHIP_SHAPE_ISSUE.rule]: async ({ input }) => ({
    retry: withRetryRelationships(input as unknown as Record<string, unknown>),
  }),
  [RELATIONSHIP_SOURCE_MISMATCH_ISSUE.rule]: buildSourceMismatchRetry,
  [REASON_PLACEMENT_ISSUE.rule]: async ({ input }) => ({
    retry: withReasonFieldsMoved(input as unknown as Record<string, unknown>),
  }),
  [FIRM_REF_ISSUE.rule]: async ({ input }) => {
    const properties = (input.properties ?? {}) as Record<string, unknown>;
    const origin = (properties.origin ?? {}) as Record<string, unknown>;
    return {
      retry: {
        ...input,
        properties: {
          ...properties,
          origin: { ...origin, ref: placeholder("the person's words") },
        },
      },
    };
  },
  [SUPERSEDE_REASON_ISSUE.rule]: async ({ input, context }) => {
    if (context.prolog === undefined) return undefined;
    const properties = (input.properties ?? {}) as Record<string, unknown>;
    const reasons = await supersedeReasons(input, {
      prolog: context.prolog,
      workspaceRoot: context.workspaceRoot,
    });
    if (reasons.gaps.length === 0) return undefined;
    const carried = carriedReason(reasons.reason, reasons.gaps);
    return {
      retry: {
        ...input,
        why: carried,
        ...(properties.rationale === undefined
          ? {}
          : { properties: { ...properties, rationale: carried } }),
      },
    };
  },
  implemented_by_unresolved: async ({
    input,
    context,
    resolveFileDeclarations,
    symbolChoice,
  }) => {
    if (!Array.isArray(input.implementedBy)) return undefined;
    const wanted = input.implementedBy as unknown[];
    const fixed = await Promise.all(
      wanted.map(async (given) => {
        const entry = given as Partial<ImplementedByInput> | null;
        if (
          typeof entry?.sourceFile !== "string" ||
          typeof entry.symbol !== "string"
        )
          return given;
        const declared = await resolveFileDeclarations(
          entry.sourceFile,
          input.id,
          entry.planned === true,
        );
        if (declared === undefined || declared.resolves(entry.symbol))
          return given;
        return {
          ...entry,
          ...(declared.unplannable
            ? {
                sourceFile: placeholder(
                  "a source file a symbol extractor reads",
                ),
              }
            : {}),
          symbol: retrySymbol(declared, entry.symbol, symbolChoice),
        };
      }),
    );
    // A refusal that no symbol explains (the wrong entity type) has no fix.
    // A planned schema object whose name is known only needs "planned" gone.
    const retry = { ...input, implementedBy: fixed };
    if (
      !fixed.some((entry, index) => entry !== wanted[index]) &&
      withoutSchemaPlanned(retry, context.workspaceRoot) === retry
    )
      return undefined;
    return { retry };
  },
  [SYMBOL_BATCH_ISSUE.rule]: async ({ input }) => {
    const {
      plannedFacts: _pf,
      removeRelationships: _rr,
      ...plain
    } = input as unknown as Record<string, unknown>;
    return {
      retry: plain,
      reason: `${LOSSY_RETRY_REASON} Upsert the symbol alone, then run kb_delete or attach plannedFacts on the requirement write.`,
    };
  },
  fact_kind_shape: async ({ input }) => {
    const fixed = fixTypedValueProperties(
      (input.properties ?? {}) as Record<string, unknown>,
    );
    if (fixed === undefined) return undefined;
    return {
      retry: { ...input, properties: fixed },
      reason: typedValueReason(input, fixed),
    };
  },
  claim_key_mismatch: async ({ input }) =>
    withDerivedKeys(input, "claim_key", derivedClaimKey),
  canonical_key_mismatch: async ({ input }) =>
    withDerivedKeys(input, "canonical_key", derivedCanonicalKey),
  additionalProperties: async ({ input }) => {
    const properties = (input.properties ?? {}) as Record<string, unknown>;
    const fixedValue = fixTypedValueProperties(properties);
    if (fixedValue !== undefined)
      return {
        retry: { ...input, properties: fixedValue },
        reason: typedValueReason(input, fixedValue),
      };
    if (input.type === "symbol") {
      const stripped = Object.fromEntries(
        Object.entries(properties).filter(
          ([key]) => !GENERATED_COORDINATE_FIELDS.has(key),
        ),
      );
      if (Object.keys(stripped).length < Object.keys(properties).length) {
        return {
          retry: { ...input, properties: stripped },
          reason:
            "Symbol coordinates (sourceLine, sourceColumn, sourceEndLine, sourceEndColumn) are derived by Kibi from source files; send the symbol without them.",
        };
      }
    }
    return undefined;
  },
  grounding_count: async ({ input }) => {
    // Only offer a placeholder plannedFacts retry when modeled > 0 and 0 grounding
    // links were sent. Never strip status: "modeled" to silently downgrade to missing.
    const relationships = input.relationships ?? [];
    const hasGrounding = relationships.some(
      (rel) =>
        rel.from === input.id &&
        typeof rel.type === "string" &&
        (rel.type === "requires_property" ||
          rel.type === "requires_predicate" ||
          rel.type === "requires_rule"),
    );
    if (hasGrounding || input.type !== "req") return undefined;
    const factId = placeholder("FACT-area-claim");
    // The facts sent stay: the placeholder and its link are added to them.
    return {
      retry: {
        ...input,
        plannedFacts: [
          ...(input.plannedFacts ?? []),
          {
            type: "fact",
            id: factId,
            properties: {
              title: placeholder("fact title"),
              status: "active",
              fact_kind: "property_value",
              subject_key: placeholder("component.aspect"),
              property_key: placeholder("property_name"),
              operator: "eq",
              value_type: placeholder("string | int | number | bool | set"),
              value_string: placeholder("value"),
              claim_text: placeholder("exact atomic clause from semantic_text"),
            },
          },
        ],
        relationships: [
          ...relationships,
          { type: "requires_property", from: input.id, to: factId },
        ],
      },
      reason: `${RETRY_REASON} Fill in the grounding fact (or use kb_model) so every modeled claim has one grounding link.`,
    };
  },
  // Explicit no-retry rules (documented so conformance tests verify coverage).
  relationship_self_reference: {
    kind: "no_retry",
    reason: "Caller must choose a different target entity id.",
  },
  wrong_target_fact_kind: {
    kind: "no_retry",
    reason:
      "Caller must point the relationship at a fact of the required kind.",
  },
  grounding_fact_missing: {
    kind: "no_retry",
    reason:
      "Caller must supply the missing fact via plannedFacts or write it first.",
  },
  grounding_claim_key_mismatch: {
    kind: "no_retry",
    reason:
      "Caller must align the fact's claim_text with the requirement's prose or supersede.",
  },
  grounding_claim_key_missing: {
    kind: "no_retry",
    reason: "Caller must add claim_text to the grounding fact.",
  },
  duplicate_grounding: {
    kind: "no_retry",
    reason: "Caller must split clauses or remove the duplicate grounding edge.",
  },
  predicate_vocabulary: {
    kind: "no_retry",
    reason: "Caller must choose a declared vocabulary constant.",
  },
  rule_ir_invalid: {
    kind: "no_retry",
    reason: "Caller must fix the typed kibi.logic.v1 rule IR.",
  },
  rule_hash_mismatch: {
    kind: "no_retry",
    reason: "Caller must recompute rule_hash via kb_model.",
  },
  semantic_key_mismatch: {
    kind: "no_retry",
    reason: "Caller must recompute semantic_key via kb_model.",
  },
  symbol_source_in_kb: {
    kind: "no_retry",
    reason: "Caller must point sourceFile at a code file outside .kb/.",
  },
  symbol_source_outside_workspace: {
    kind: "no_retry",
    reason: "Caller must pass a workspace-relative sourceFile.",
  },
  proof_path_outside_workspace: {
    kind: "no_retry",
    reason: "Caller must pass workspace-relative proof paths.",
  },
  subject_placeholder: {
    kind: "no_retry",
    reason: "Caller must replace template <subject_key> placeholders.",
  },
  unstorable_number: {
    kind: "no_retry",
    reason: "Caller must supply a finite/storable number.",
  },
  id_format: {
    kind: "no_retry",
    reason: "Caller must supply a file-name-safe entity id.",
  },
  id_length: {
    kind: "no_retry",
    reason: "Caller must supply a shorter entity id.",
  },
  proof_receipt_history: {
    kind: "no_retry",
    reason: "Proof receipt history is append-only.",
  },
};

/** Resolve the first matching retry action from `UPSERT_RETRY_HANDLERS`. */
export async function buildUpsertRetryForIssues(
  issues: readonly RejectionIssue[],
  ctx: UpsertRetryContext,
): Promise<RetryAction | undefined> {
  for (const issue of issues) {
    const handler = UPSERT_RETRY_HANDLERS[issue.rule];
    // The first planned issue builds the retry for all of them.
    const built = PLANNED_PLACE.test(issue.field ?? "")
      ? await plannedFactsRetry(
          ctx,
          issues.filter((other) => PLANNED_PLACE.test(other.field ?? "")),
        )
      : typeof handler === "function"
        ? await handler(ctx)
        : undefined;
    if (built !== undefined) {
      return retryAction(
        "kb_upsert",
        // No offered retry keeps "planned" on an entry of a schema.
        withoutSchemaPlanned(built.retry, ctx.context.workspaceRoot),
        built.reason ?? RETRY_REASON,
      );
    }
  }
  return undefined;
}
