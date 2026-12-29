import { isDeepStrictEqual } from "node:util";
import type { OperationContext } from "../../public/operations/runtime-types.js";
import {
  canonicalPredicateKey,
  semanticClaimKey,
} from "../semantic-advisor/clauses.js";
import { CONTRACT_FIELDS } from "./requirement-semantics.js";
import type { StoredEntityLookup } from "./stored-entity.js";
import type { StagedUpsertState, UpsertInput } from "./types.js";
import { readUncompiledAuthoredSource } from "./uncompiled-source.js";

/**
 * Values of a write that Kibi computes from the entity itself, so a caller
 * never has to send them and a wrong one is replaced, not refused:
 *
 * - `semantic_inventory_version`: a constant of the inventory contract.
 * - `semantic_source_field`: which of the requirement's prose fields anchors
 *   the inventory, decided by which prose the entity has.
 * - `semantic_source_hash`: the SHA-256 of that prose.
 * - `logic_claims`: the claim keys of the prose's assertive propositions.
 * - `title` and `status` of an update that leaves them out: the stored
 *   values (an update keeps what it does not change).
 *
 * Not derived: a claim's `status` in `semantic_inventory` (modeled, missing,
 * ambiguous ... is the writer's judgment), `why` and `origin` (the person's
 * words), `firmness` and `approval_ref`, and every other property.
 */
export type DerivedFieldReport = Readonly<{
  field: string;
  /**
   * `filled`: the write left it out; `replaced`: the write sent another
   * value; `ignored`: the write sent one the requirement does not need.
   */
  action: "filled" | "replaced" | "ignored";
}>;

/** Fact kinds that quote a claim as a review note and never own a claim_key. */
const KEYLESS_FACT_KINDS = new Set(["observation", "meta"]);

/**
 * Derive or replace deterministic fact keys (`claim_key` from `claim_text` on
 * grounding facts, `canonical_key` from `predicate_name` + `predicate_args` on
 * predicate facts) and report each filled or replaced field.
 */
export function withDerivedFactFields(input: UpsertInput): {
  input: UpsertInput;
  derived: readonly DerivedFieldReport[];
} {
  if (input.type !== "fact") return { input, derived: [] };
  const properties = (input.properties ?? {}) as Record<string, unknown>;
  const updates: Record<string, unknown> = {};
  const derived: DerivedFieldReport[] = [];

  if (
    typeof properties.claim_text === "string" &&
    properties.claim_text.trim() !== "" &&
    !KEYLESS_FACT_KINDS.has(properties.fact_kind as string)
  ) {
    const expected = semanticClaimKey(properties.claim_text);
    if (properties.claim_key === undefined) {
      updates.claim_key = expected;
      derived.push({ field: "claim_key", action: "filled" });
    } else if (properties.claim_key !== expected) {
      updates.claim_key = expected;
      derived.push({ field: "claim_key", action: "replaced" });
    }
  }

  if (
    properties.fact_kind === "predicate" &&
    typeof properties.predicate_name === "string" &&
    properties.predicate_name.trim() !== "" &&
    Array.isArray(properties.predicate_args) &&
    properties.predicate_args.length > 0 &&
    properties.predicate_args.every(
      (arg): arg is string => typeof arg === "string",
    )
  ) {
    const expected = canonicalPredicateKey(
      properties.predicate_name,
      properties.predicate_args,
    );
    if (properties.canonical_key === undefined) {
      updates.canonical_key = expected;
      derived.push({ field: "canonical_key", action: "filled" });
    } else if (properties.canonical_key !== expected) {
      updates.canonical_key = expected;
      derived.push({ field: "canonical_key", action: "replaced" });
    }
  }

  if (derived.length === 0) return { input, derived: [] };
  return {
    input: {
      ...input,
      properties: { ...properties, ...updates },
    } as UpsertInput,
    derived,
  };
}

/** A requirement write without the derived contract fields it sent. */
export function withoutDerivedContract(input: UpsertInput): {
  input: UpsertInput;
  sent: Readonly<Record<string, unknown>>;
} {
  const properties = (input.properties ?? {}) as Record<string, unknown>;
  if (input.type !== "req") return { input, sent: {} };
  const sent: Record<string, unknown> = {};
  const kept: Record<string, unknown> = { ...properties };
  for (const field of CONTRACT_FIELDS) {
    if (properties[field] === undefined) continue;
    sent[field] = properties[field];
    delete kept[field];
  }
  if (Object.keys(sent).length === 0) return { input, sent };
  return { input: { ...input, properties: kept } as UpsertInput, sent };
}

/** The fields an entity update inherits by name when it leaves them out. */
const IDENTITY_FIELDS = ["title", "status"] as const;

/**
 * An update that leaves out `title` or `status` gets the stored entity's. A
 * create has nothing to inherit, so a missing one is still refused.
 */
export function withStoredIdentity(
  input: UpsertInput,
  stored: Readonly<Record<string, unknown>> | null | undefined,
): { input: UpsertInput; filled: readonly string[] } {
  if (stored === undefined || stored === null) return { input, filled: [] };
  if (stored.type !== undefined && stored.type !== input.type)
    return { input, filled: [] };
  const properties = (input.properties ?? {}) as Record<string, unknown>;
  const inherited: Record<string, unknown> = {};
  for (const field of IDENTITY_FIELDS) {
    const value = stored[field];
    if (
      properties[field] === undefined &&
      typeof value === "string" &&
      value !== ""
    )
      inherited[field] = value;
  }
  if (Object.keys(inherited).length === 0) return { input, filled: [] };
  return {
    input: {
      ...input,
      properties: { ...inherited, ...properties },
    } as UpsertInput,
    filled: Object.keys(inherited),
  };
}

/**
 * What Kibi filled in or replaced, as the result reports it: the stored title
 * and status, and each derived contract field whose written value is not the
 * one sent (or that was sent and not needed). A field the write sent right is not reported. The contract
 * fields count as filled only when Kibi derived the inventory
 * (`inventoryDerived`); otherwise the stored ledger kept them.
 */
export function derivedFieldReport(
  sentContract: Readonly<Record<string, unknown>>,
  written: Readonly<Record<string, unknown>>,
  identityFilled: readonly string[],
  inventoryDerived: boolean,
): readonly DerivedFieldReport[] {
  const report: DerivedFieldReport[] = identityFilled.map((field) => ({
    field,
    action: "filled" as const,
  }));
  for (const field of CONTRACT_FIELDS) {
    const value = written[field];
    if (value === undefined) {
      if (sentContract[field] !== undefined)
        report.push({ field, action: "ignored" });
      continue;
    }
    if (sentContract[field] === undefined) {
      if (inventoryDerived) report.push({ field, action: "filled" });
    } else if (!isDeepStrictEqual(sentContract[field], value)) {
      report.push({ field, action: "replaced" });
    }
  }
  return report;
}

/**
 * An update that leaves out title or status takes the stored entity's, read
 * only then (a payload that sends both never reads the store here). The
 * entity may be one an earlier plan step stages, a stored one, or one whose
 * authored file the store does not hold yet.
 */
export async function inheritStoredIdentity(
  input: UpsertInput,
  context: OperationContext,
  lookup: StoredEntityLookup,
  staged: StagedUpsertState | undefined,
): Promise<{ input: UpsertInput; filled: readonly string[] }> {
  const properties = input.properties ?? {};
  // A write without an id or type is refused by validation; it reads nothing.
  if (
    !input.id ||
    !input.type ||
    (properties.title !== undefined && properties.status !== undefined)
  )
    return { input, filled: [] };
  const known = staged?.entities.get(input.id) ?? (await lookup.entity());
  // An entity the store holds but cannot read (null) has nothing to inherit.
  if (known !== undefined) return withStoredIdentity(input, known);
  const source = await readUncompiledAuthoredSource(context, input);
  if (source === null) return { input, filled: [] };
  return withStoredIdentity(input, source.stored);
}
