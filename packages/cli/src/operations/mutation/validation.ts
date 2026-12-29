import path from "node:path";
import type { ErrorObject, ValidateFunction } from "ajv";
import Ajv from "ajv";
import { KbRejection } from "../../cli-errors.js";
import { unstorableNumber } from "../../prolog/codec.js";
import { shownValue } from "../../public/operations/input-forms.js";
import { quotable } from "../../public/operations/secret-echo.js";
import { proofReceiptHistoryErrors } from "../../public/proof-receipt.js";
import entitySchema from "../../public/schemas/entity.js";
import relationshipSchema from "../../public/schemas/relationship.js";
import {
  SYMBOL_ROLES,
  isAllowedGranularityReason,
} from "../../public/symbol-granularity.js";
import { schemaIssues } from "../../telemetry-details.js";
import { writeTimestampsInUtc } from "../../utils/entity-timestamps.js";
import {
  deriveFactClaimKey,
  semanticClaimKey,
} from "../semantic-advisor/clauses.js";
import { assertReasonFieldsPlaced } from "./reason-placement.js";
import {
  factKindShapeHints,
  validateFactModelingShape,
  valueFieldHint,
} from "./strict-fact.js";
import type { UpsertInput, ValidatedUpsert } from "./types.js";

// rationale: with Ajv's default options this schema compiles with logged
// strict-mode warnings only; it accepts and rejects exactly the same entities.
// Stryker disable next-line ObjectLiteral
const ajv = new Ajv({ strict: false, allErrors: true });
const schema = entitySchema as Record<string, unknown>;
const properties = schema.properties as Record<string, unknown>;
// Compiled on first mutation: every CLI command imports this module, and
// most never validate an upsert.
let entityValidator: ValidateFunction | undefined;
let relationshipValidator: ValidateFunction | undefined;
function entitySchemaValidator(): ValidateFunction {
  entityValidator ??= ajv.compile(upsertEntitySchema);
  return entityValidator;
}
function relationshipSchemaValidator(): ValidateFunction {
  relationshipValidator ??= ajv.compile(relationshipSchema);
  return relationshipValidator;
}
const upsertEntitySchema = {
  ...schema,
  properties: {
    ...properties,
    granularity_reason: {
      type: "string",
      enum: [
        "config-artifact",
        "module-level-behavior",
        "extractor-miss",
        "legacy-link",
        "test-suite",
      ],
    },
    symbol_role: { type: "string", enum: [...SYMBOL_ROLES] },
  },
};

/**
 * The shape of a semantic_inventory entry a writer sends for Kibi to
 * complete: the claim it classifies, by key, with its status and subjects.
 */
const PARTIAL_INVENTORY_ENTRY_SCHEMA = (() => {
  const entry = (
    properties.semantic_inventory as {
      items: { properties: Record<string, unknown> };
    }
  ).items.properties;
  return {
    type: "object",
    required: ["claim_key", "status"],
    properties: {
      claim_key: entry.claim_key,
      status: entry.status,
      subjects: entry.subjects,
    },
    additionalProperties: false,
  };
})();
let partialInventoryEntryValidator: ValidateFunction | undefined;

/**
 * Whether a semantic_inventory value holds only entries in the partial shape
 * ({claim_key, status, subjects}) a requirement write sends for Kibi to
 * derive the rest of the inventory from the prose.
 */
export function isPartialSemanticInventory(value: unknown): boolean {
  if (!Array.isArray(value) || value.length === 0) return false;
  partialInventoryEntryValidator ??= ajv.compile(
    PARTIAL_INVENTORY_ENTRY_SCHEMA,
  );
  const validate = partialInventoryEntryValidator;
  return value.every((entry) => validate(entry));
}

const ALIASES = new Map([
  ["subjectKey", "subject_key"],
  ["propertyKey", "property_key"],
  ["predicateName", "predicate_name"],
  ["predicateArgs", "predicate_args"],
  ["canonicalKey", "canonical_key"],
  ["closedWorld", "closed_world"],
]);

/** Property names agents use for entity prose that belongs in document.body. */
const DOCUMENT_TEXT_PROPERTIES = new Set([
  "body",
  "text",
  "description",
  "content",
  "markdown",
  "prose",
  "summary",
  "details",
]);

/** Whether the upsert entity schema defines `key` as an entity property. */
export function isUpsertEntityProperty(key: string): boolean {
  return Object.hasOwn(
    upsertEntitySchema.properties as Readonly<Record<string, unknown>>,
    key,
  );
}

/** Every top-level entity key the upsert entity schema does not define. */
function unknownEntityProperties(
  entity: Readonly<Record<string, unknown>>,
): string[] {
  const known = upsertEntitySchema.properties as Readonly<
    Record<string, unknown>
  >;
  return Object.keys(entity).filter((key) => !Object.hasOwn(known, key));
}

type TypeConditionalBranch = {
  if: { properties: { type: { const?: string; enum?: string[] } } };
  else: { not: TypeConditionalNot };
};
type TypeConditionalNot = { required?: string[]; anyOf?: TypeConditionalNot[] };

/**
 * The fields a type-conditional `else: { not: ... }` branch of the entity
 * schema forbids, and the types that may carry them. Every `not` in the
 * entity schema is such a branch, at `#/allOf/<n>/else/not`, so a `not`
 * error always names one.
 */
function typeRestrictedFields(schemaPath: string): {
  fields: string[];
  types: string[];
} {
  const allOf = (upsertEntitySchema as unknown as { allOf: unknown[] }).allOf;
  const branch = allOf[
    Number(schemaPath.split("/")[2])
  ] as TypeConditionalBranch;
  const typeRule = branch.if.properties.type;
  const types = typeRule.enum ?? [typeRule.const as string];
  const not = branch.else.not;
  const alternatives = not.anyOf ?? [not];
  const fields = alternatives.flatMap((entry) => entry.required as string[]);
  return { fields, types };
}

/**
 * The documented status vocabulary of each entity type (docs/entity-schema.md).
 * The schema accepts the union of every type's statuses for older sources, so
 * an invalid status names only the values that fit the entity being written.
 */
const STATUS_VALUES_BY_TYPE: ReadonlyMap<string, readonly string[]> = new Map([
  ["req", ["open", "in_progress", "closed", "retired"]],
  ["scenario", ["draft", "active", "deprecated"]],
  ["test", ["passing", "failing", "skipped", "pending"]],
  ["adr", ["proposed", "accepted", "deprecated", "superseded"]],
  ["flag", ["active", "inactive", "deprecated"]],
  ["event", ["active", "deprecated"]],
  ["symbol", ["active", "deprecated", "removed"]],
  ["fact", ["active", "deprecated"]],
]);

/**
 * The schema errors worth reporting, out of every error the validator finds.
 * An `if` error only repeats the failed branch reported beneath it; the first
 * unknown-property error at the root already lists every unknown property; a
 * value error on a field a type restriction says to remove is moot.
 */
export function reportedEntityErrors(
  errors: readonly ErrorObject[],
): ErrorObject[] {
  // Only a field the entity carries can have a value error, so listing every
  // field of every type restriction never hides an error that applies.
  const removed = new Set(
    errors
      .filter((error) => error.keyword === "not")
      .flatMap((error) => typeRestrictedFields(error.schemaPath).fields),
  );
  let unknownReported = false;
  return errors.filter((error) => {
    if (error.keyword === "if") return false;
    if (error.instancePath === "") {
      if (error.keyword !== "additionalProperties") return true;
      if (unknownReported) return false;
      unknownReported = true;
      return true;
    }
    return !removed.has(error.instancePath.split("/")[1] as string);
  });
}

const PAIR_REVIEW_ENTRY = /\/pair_reviews\/\d+(\/origin)?$/;

/**
 * Where an approval field a pair_reviews entry does not take belongs: the
 * entry's origin, which the pair review rules read.
 */
function pairReviewHint(path: string, property: string): string {
  if (!PAIR_REVIEW_ENTRY.test(path)) return "";
  if (property === "approval_ref")
    return " The person's words go in that entry's origin.ref.";
  if (property === "approved_by")
    return " A person's approval goes in that entry's origin.approved_by, set only when they confirmed the verdict; never approve it yourself.";
  return "";
}

function formatEntityErrors(
  entity: Readonly<Record<string, unknown>>,
  errors: readonly ErrorObject[],
): string {
  // A field only some entity types carry fails a type-conditional `not`
  // branch (AJV reports only that `not`, never the `if`). The type is always
  // set: validateUpsertInput requires it.
  const type = String(entity.type);
  const messages = errors.map((error) => {
    if (error.keyword === "not") {
      const restriction = typeRestrictedFields(error.schemaPath);
      // The `not` fails because at least one listed field is present.
      const named = restriction.fields.filter((field) =>
        Object.hasOwn(entity, field),
      );
      return `${named.join(", ")} ${named.length === 1 ? "is" : "are"} only valid on ${restriction.types.join(" and ")} entities; remove ${named.length === 1 ? "it" : "them"} from this ${type}`;
    }
    const path = error.instancePath || "root";
    if (error.keyword === "additionalProperties") {
      const property = (error.params as { additionalProperty: string })
        .additionalProperty;
      if (property === "value") {
        return `${path}: unknown property 'value'. ${valueFieldHint(entity.value)} Do not use generic value in kb_upsert.properties.`;
      }
      const canonical = ALIASES.get(property);
      if (canonical) {
        return `${path}: unknown property '${property}'. Did you mean '${canonical}'? kb_upsert.properties uses snake_case typed fact fields.`;
      }
      if (path === "root" && DOCUMENT_TEXT_PROPERTIES.has(property)) {
        const others = unknownEntityProperties(entity).filter(
          (key) => key !== property,
        );
        return `${path}: unknown property '${property}' (${error.message}). Entity prose (scenario, requirement, test, ADR or observation text) belongs in kb_upsert.document.body, not in kb_upsert.properties.${others.length > 0 ? ` Other unknown properties: ${others.map((key) => `'${key}'`).join(", ")}.` : ""}`;
      }
      if (path === "root") {
        // The reported property is one of the entity's unknown keys.
        const listed = unknownEntityProperties(entity);
        const proseHint = listed.some((key) =>
          DOCUMENT_TEXT_PROPERTIES.has(key),
        )
          ? " Entity prose belongs in kb_upsert.document.body."
          : "";
        return `${path}: unknown propert${listed.length === 1 ? "y" : "ies"} ${listed.map((key) => `'${key}'`).join(", ")} (${error.message}). Remove ${listed.length === 1 ? "it" : "them"} from kb_upsert.properties or use fields the ${type} schema defines.${proseHint}`;
      }
      return `${path}: unknown property '${property}' (${error.message}).${pairReviewHint(path, property)}`;
    }
    // An unknown field was handled above, so what is left at an entry's origin
    // is a value of the wrong type.
    if (PAIR_REVIEW_ENTRY.exec(path)?.[1] !== undefined) {
      return `${path}: ${error.message}. origin is {kind, ref, approved_by}: the person's words go in ref, and approved_by is set only when a person confirmed the verdict.`;
    }
    if (error.keyword === "enum") {
      const allowedValues = (error.params as { allowedValues: unknown[] })
        .allowedValues;
      const typed =
        path === "/status" ? STATUS_VALUES_BY_TYPE.get(type) : undefined;
      if (typed !== undefined)
        return `${path}: ${error.message}. Allowed values for ${type} entities: ${typed.join(", ")}`;
      return `${path}: ${error.message}. Allowed values: ${allowedValues.map(String).join(", ")}`;
    }
    return `${path}: ${error.message}`;
  });
  const hints = factKindShapeHints(entity);
  for (const [alias, canonical] of ALIASES) {
    if (Object.hasOwn(entity, alias)) {
      hints.push(
        `Unknown property '${alias}'. Use '${canonical}' in kb_upsert.properties.`,
      );
    }
  }
  if (Object.hasOwn(entity, "value")) hints.push(valueFieldHint(entity.value));
  // Either one already pushed a hint above.
  if (
    Object.hasOwn(entity, "value") ||
    [...ALIASES.keys()].some((key) => Object.hasOwn(entity, key))
  ) {
    hints.push(
      "Next action: if starting from prose, call kb_model_requirement and apply its sequential applyPlan instead of guessing field names.",
    );
  }
  return [...messages, ...hints].join("; ");
}

const NOTHING_CARRIED: ReadonlySet<string> = new Set();

/** The longest id whose `<id>.md` file and its temporary siblings fit a file name. */
export const MAX_ID_BYTES = 200;

/** The fact fields that hold a key, not text. */
const KEY_FIELDS = ["subject_key", "property_key"] as const;

// A key is one word, however it is dotted or cased: a blank, a control
// character or a "=value" part makes it text or an assignment.
const NOT_A_KEY_RE = /^$|[\s\p{Cc}=]/u;

/** The key fields of `properties` whose text is not shaped like a key. */
export function malformedKeyFields(
  // A link-only upsert sends none.
  properties: Readonly<Record<string, unknown>> = {},
): string[] {
  return KEY_FIELDS.filter((field) => {
    const value = properties[field];
    return typeof value === "string" && NOT_A_KEY_RE.test(value);
  });
}

/**
 * Refuse a malformed key the call sends. One sent as `stored` holds it was
 * written before keys were checked and is left to the write that changes it.
 * The message never repeats the value: it may be a secret pasted as a key.
 */
export function assertKeyShapes(
  properties: Readonly<Record<string, unknown>>,
  stored: Readonly<Record<string, unknown>> | undefined | null,
): void {
  const refused = malformedKeyFields(properties).filter(
    (field) => properties[field] !== stored?.[field],
  );
  if (refused.length === 0) return;
  throw new KbRejection(
    "VALIDATION_FAILED",
    `${refused.map((field) => `'properties.${field}'`).join(" and ")} must be a key, such as billing.invoice.retention: not empty, with no spaces, control characters or "=value" part. The value sent is not repeated here.`,
    refused.map((field) => ({
      rule: "key_format",
      field: `properties.${field}`,
    })),
  );
}

/**
 * `carried` names the properties the call did not send but took from the
 * stored entity (see `withStoredOmittedProperties`). A stored value is
 * written back as it is: the paths it names are neither judged nor rewritten.
 */
export function validateUpsertInput(
  input: UpsertInput,
  now: Date,
  carried: ReadonlySet<string> = NOTHING_CARRIED,
): ValidatedUpsert {
  if (!input.type || !input.id) {
    throw new KbRejection(
      "VALIDATION_FAILED",
      "'type' and 'id' are required for upsert",
      [{ rule: "required", field: input.type ? "id" : "type" }],
    );
  }
  assertReasonFieldsPlaced(input as unknown as Record<string, unknown>);
  // The id names the entity's authored file, so it must be a file-name-safe
  // token: no whitespace, control characters or path separators, not only
  // dots (`.` and `..` name directories), and short enough that `<id>.md`
  // and its temporary siblings fit a 255-byte file name.
  if (/[\s\p{Cc}/\\]/u.test(input.id) || /^\.+$/.test(input.id)) {
    throw new KbRejection(
      "VALIDATION_FAILED",
      `'id' must not contain whitespace, control characters or path separators, or be only dots: ${shownValue(input.id)}`,
      [{ rule: "id_format", field: "id" }],
    );
  }
  if (Buffer.byteLength(String(input.id)) > MAX_ID_BYTES) {
    throw new KbRejection(
      "VALIDATION_FAILED",
      `'id' must be at most ${MAX_ID_BYTES} bytes, since it names the entity's file: ${JSON.stringify(
        String(quotable(input.id)).slice(0, 40),
      )}...`,
      [{ rule: "id_length", field: "id" }],
    );
  }
  const entity: Record<string, unknown> = {
    id: input.id,
    type: input.type,
    ...input.properties,
  };
  entity.created_at ??= now.toISOString();
  entity.updated_at ??= now.toISOString();
  entity.source ??= "mcp://kibi/upsert";
  const validateEntity = entitySchemaValidator();
  if (!validateEntity(entity)) {
    const errors = reportedEntityErrors(validateEntity.errors as ErrorObject[]);
    throw new KbRejection(
      "ENTITY_VALIDATION_FAILED",
      `Entity validation failed: ${formatEntityErrors(entity, errors)}`,
      schemaIssues(errors),
    );
  }
  // The schema admits numbers the store cannot hold.
  for (const [field, value] of Object.entries(entity)) {
    const required = unstorableNumber(field, value);
    if (required !== undefined) {
      throw new KbRejection(
        "ENTITY_VALIDATION_FAILED",
        `Entity validation failed: ${field} must be ${required}, not ${String(value)}`,
        [{ rule: "unstorable_number", field }],
      );
    }
  }
  writeTimestampsInUtc(entity, carried);
  deriveFactClaimKey(entity);
  if (!carried.has("sourceFile")) validateSymbolSourceFile(entity);
  validateProofFilePaths(entity, carried);
  validateProofExemptionPairing(entity);
  validateRetiredReason(entity);
  validateSemanticInventorySubjects(entity);
  // The schema admits proof_receipts only on a test, as an array of objects.
  if (entity.proof_receipts !== undefined) {
    const receiptErrors = proofReceiptHistoryErrors(
      input.id,
      entity.verification_scope,
      entity.proof_receipts as Record<string, unknown>[],
    );
    if (receiptErrors.length > 0) {
      throw new KbRejection(
        "ENTITY_VALIDATION_FAILED",
        `Entity validation failed: ${receiptErrors.join("; ")}`,
        [{ rule: "proof_receipt_history", field: "proof_receipts" }],
      );
    }
  }
  validateFactModelingShape(entity);
  // The schema admits claim_key only on a fact, and only with claim_text.
  if (entity.claim_key !== undefined) {
    const expectedClaimKey = semanticClaimKey(entity.claim_text as string);
    if (entity.claim_key !== expectedClaimKey) {
      throw new KbRejection(
        "ENTITY_VALIDATION_FAILED",
        `Entity validation failed: claim_key must equal the stable key derived from claim_text (expected '${expectedClaimKey}')`,
        [{ rule: "claim_key_mismatch", field: "claim_key" }],
      );
    }
  }
  const relationships = input.relationships ?? [];
  const validateRelationship = relationshipSchemaValidator();
  relationships.forEach((relationship, index) => {
    if (!validateRelationship(relationship)) {
      // AJV stops at the first error of this flat schema.
      const error = (
        validateRelationship.errors as ErrorObject[]
      )[0] as ErrorObject;
      const details = `${error.instancePath || "root"}: ${error.message}`;
      throw new KbRejection(
        "RELATIONSHIP_VALIDATION_FAILED",
        `Relationship validation failed at index ${index}: ${details}`,
        schemaIssues(validateRelationship.errors, ["relationships", "0"]),
      );
    }
  });
  return { entity, relationships };
}

export { isAllowedGranularityReason };

/**
 * A symbol whose sourceFile points into .kb/ can publish coordinates to the
 * artifact, but the engine never merges coordinates for KB-internal paths —
 * coverage then reports missing_symbol_coordinates forever with no signal.
 * Reject the configuration at upsert time instead.
 *
 * Also reject absolute paths and `..` escapes so coordinate refresh cannot be
 * used as a workspace-escape oracle against files outside the repository.
 */
export function validateSymbolSourceFile(
  entity: Record<string, unknown>,
): void {
  if (entity.type !== "symbol") return;
  // The schema types sourceFile as a string; a blank one passes both checks.
  const sourceFile = entity.sourceFile;
  if (typeof sourceFile !== "string") return;
  const slashed = sourceFile.replaceAll("\\", "/").trim();
  if (slashed === "") return;
  // `./a.ts`, `a//b.ts` and `a\b.ts` name the file the plain path names, so
  // the record holds the plain path and a `./.kb/x` is the knowledge base.
  const normalized = path.posix.normalize(slashed);
  if (normalized === ".kb" || normalized.startsWith(".kb/")) {
    throw new KbRejection(
      "ENTITY_VALIDATION_FAILED",
      `Entity validation failed: symbol sourceFile must point at a real code file in the workspace, not into the knowledge base ('${sourceFile}'). Coordinates for .kb/ paths are never merged into the engine, so coverage would report missing_symbol_coordinates permanently. Point the symbol at the implementing or verifying code file instead.`,
      [{ rule: "symbol_source_in_kb", field: "sourceFile" }],
    );
  }
  // Lexical confinement (no workspace root needed): absolute paths and `..`
  // segments are never valid authored sourceFile values.
  if (
    slashed.startsWith("/") ||
    /^[A-Za-z]:\//.test(slashed) ||
    slashed.split("/").includes("..")
  ) {
    throw new KbRejection(
      "ENTITY_VALIDATION_FAILED",
      `Entity validation failed: symbol sourceFile must be a workspace-relative path ('${sourceFile}'). Absolute paths and '..' escapes are rejected so coordinate refresh cannot read files outside the repository.`,
      [{ rule: "symbol_source_outside_workspace", field: "sourceFile" }],
    );
  }
  entity.sourceFile = normalized;
}

/**
 * The workspace-relative POSIX spelling of a file a test's proof names (a
 * typecheck witness, a binding's source file): `./a.ts` and `a\\b.ts` are
 * the plain path. An absolute path or a `..` escape names a file the proof
 * would read outside the repository, so it is refused.
 */
function proofFilePath(value: string, label: string, field: string): string {
  const slashed = value.replaceAll("\\", "/").trim();
  if (
    slashed.startsWith("/") ||
    /^[A-Za-z]:\//.test(slashed) ||
    slashed.split("/").includes("..")
  ) {
    throw new KbRejection(
      "ENTITY_VALIDATION_FAILED",
      `Entity validation failed: ${label} must be a workspace-relative path ('${value}'). Absolute paths and '..' escapes are rejected so a proof cannot name a file outside the repository.`,
      [{ rule: "proof_path_outside_workspace", field }],
    );
  }
  return slashed === "" ? slashed : path.posix.normalize(slashed);
}

/**
 * Canonicalize the files a test's `proof_contract.witness` and
 * `proof_bindings[*].source_file` name, and refuse one outside the workspace.
 */
export function validateProofFilePaths(
  entity: Record<string, unknown>,
  carried: ReadonlySet<string> = NOTHING_CARRIED,
): void {
  // The schema admits both only on a test, as an object and an array of
  // objects. They are copied: the caller's input is never edited.
  const contract = entity.proof_contract as
    | { witness?: { path: string } }
    | undefined;
  if (contract?.witness !== undefined && !carried.has("proof_contract"))
    entity.proof_contract = {
      ...contract,
      witness: {
        ...contract.witness,
        path: proofFilePath(
          contract.witness.path,
          "proof_contract.witness.path",
          "proof_contract.witness.path",
        ),
      },
    };
  const bindings = entity.proof_bindings as
    | Array<{ source_file?: string }>
    | undefined;
  if (bindings !== undefined && !carried.has("proof_bindings"))
    entity.proof_bindings = bindings.map((binding, index) =>
      binding.source_file === undefined
        ? binding
        : {
            ...binding,
            source_file: proofFilePath(
              binding.source_file,
              `proof_bindings[${index}].source_file`,
              "proof_bindings.source_file",
            ),
          },
    );
}

/**
 * A retired requirement no longer governs, so the status only exists with the
 * reason the behavior is gone (mirrored by the retired-reason-missing check
 * rule for hand-edited sources).
 */
function validateRetiredReason(
  entity: Readonly<Record<string, unknown>>,
): void {
  if (entity.type !== "req" || entity.status !== "retired") return;
  // The schema admits retired_reason only as a non-blank string.
  if (entity.retired_reason === undefined) {
    throw new KbRejection(
      "ENTITY_VALIDATION_FAILED",
      "Entity validation failed: status retired requires retired_reason saying why the behavior no longer exists (with the date or change that retired it)",
      [{ rule: "required", field: "retired_reason" }],
    );
  }
}

/**
 * Reject template placeholders such as `<subject_key>` copied literally from
 * `nextActions` into `semantic_inventory[*].subjects`.
 */
function validateSemanticInventorySubjects(
  entity: Readonly<Record<string, unknown>>,
): void {
  const inventory = entity.semantic_inventory;
  if (!Array.isArray(inventory)) return;
  // The entity schema has already accepted the inventory: every entry is an
  // object whose optional subjects are an array of strings.
  for (const [index, entry] of inventory.entries()) {
    const subjects = (entry as { subjects?: string[] }).subjects;
    if (subjects === undefined) continue;
    for (const subject of subjects) {
      if (/[<>]/.test(subject)) {
        throw new KbRejection(
          "ENTITY_VALIDATION_FAILED",
          `Entity validation failed: semantic_inventory[${index}].subjects contains placeholder '${subject}'. Replace it with a defined subject key (e.g. 'component.aspect'), or define the subject fact first.`,
          [{ rule: "subject_placeholder", field: "semantic_inventory" }],
        );
      }
    }
  }
}

/**
 * proof_exempt parks a current requirement or ADR outside E2E-proof scope. Without a
 * reason the requirement would disappear from the proof ladder silently, so
 * the exemption only exists with its justification attached (mirrored in
 * requirement_proof.pl, which ignores an exemption without a reason).
 */
function validateProofExemptionPairing(
  entity: Readonly<Record<string, unknown>>,
): void {
  // The schema admits proof_exempt only on a req or adr, as a boolean.
  if (entity.proof_exempt !== true) return;
  const reason = entity.proof_exempt_reason;
  if (typeof reason !== "string" || reason.trim() === "") {
    throw new KbRejection(
      "ENTITY_VALIDATION_FAILED",
      `Entity validation failed: proof_exempt requires a non-empty proof_exempt_reason explaining why the ${entity.type === "adr" ? "ADR" : "requirement"} is outside E2E-proof scope`,
      [{ rule: "required", field: "proof_exempt_reason" }],
    );
  }
}
