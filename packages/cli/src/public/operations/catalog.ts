import {
  OPERATION_DATA_SCHEMAS,
  type OperationJsonSchema,
  declaredEffects,
} from "./contracts.js";
import { planBootstrapSpec } from "./specs/bootstrap.js";
import { checkSpec } from "./specs/check.js";
import { modelSpec, skillsSpec } from "./specs/composite.js";
import { querySpec, searchSpec, statusSpec } from "./specs/discovery.js";
import { reviewFirmEditSpec } from "./specs/firm-edit-review.js";
import { authorImpactReviewSpec } from "./specs/impact-review-authoring.js";
import { prepareImpactReviewSpec } from "./specs/impact-review-preparation.js";
import {
  modelRequirementSpec,
  suggestPredicatesSpec,
} from "./specs/modeling.js";
import {
  deleteSpec,
  upsertSpec,
  validateUpsertSpec,
} from "./specs/mutation.js";
import { applyPlanSpec, compileIntentSpec } from "./specs/planning.js";
import { ingestProofSpec } from "./specs/proof.js";
import { recordSpec } from "./specs/record.js";
import { coverageSpec, findGapsSpec, graphSpec } from "./specs/reporting.js";
import { semanticAdvisorSpec } from "./specs/semantic.js";
import {
  skillsListSpec,
  skillsLoadSpec,
  skillsReadSpec,
} from "./specs/skills.js";
import { sparqlRemoteSpec } from "./specs/sparql.js";
import { supersedeSpec } from "./specs/supersede.js";
import type {
  AnyOperationSpec,
  AnyResolvedOperationSpec,
  OperationName,
  OperationSpec,
  ResolvedOperationSpec,
} from "./types.js";

export const OPERATION_CATALOG = [
  skillsListSpec,
  skillsLoadSpec,
  skillsReadSpec,
  skillsSpec,
  querySpec,
  searchSpec,
  statusSpec,
  findGapsSpec,
  coverageSpec,
  graphSpec,
  semanticAdvisorSpec,
  modelRequirementSpec,
  suggestPredicatesSpec,
  modelSpec,
  planBootstrapSpec,
  validateUpsertSpec,
  upsertSpec,
  recordSpec,
  deleteSpec,
  supersedeSpec,
  checkSpec,
  prepareImpactReviewSpec,
  authorImpactReviewSpec,
  reviewFirmEditSpec,
  sparqlRemoteSpec,
  compileIntentSpec,
  applyPlanSpec,
  ingestProofSpec,
] as const satisfies readonly AnyOperationSpec[];

export type OperationCatalogTuple = typeof OPERATION_CATALOG;

export type OperationSpecByName = {
  readonly [S in OperationCatalogTuple[number] as S["name"]]: S;
};

export type OperationInputOf<K extends OperationName> =
  OperationSpecByName[K] extends OperationSpec<infer I, unknown> ? I : never;

export type OperationOutputOf<K extends OperationName> =
  OperationSpecByName[K] extends OperationSpec<never, infer O> ? O : never;

export type OperationRegistry = {
  readonly [K in OperationName]: ResolvedOperationSpec<
    OperationInputOf<K>,
    OperationOutputOf<K>
  >;
};

function envelopeSchema(
  spec: AnyOperationSpec,
  resultVersion: string,
): OperationJsonSchema {
  const data = OPERATION_DATA_SCHEMAS[spec.name];
  if (!data) throw new Error(`Missing output contract for ${spec.name}`);
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    type: "object",
    additionalProperties: false,
    required: [
      "kibiProtocol",
      "operation",
      "resultVersion",
      "status",
      "data",
      "effects",
      "diagnostics",
      "nextActions",
    ],
    properties: {
      kibiProtocol: { const: 1 },
      operation: { const: spec.name },
      resultVersion: { const: resultVersion },
      status: { enum: ["success", "committed_with_repairs", "error"] },
      data,
      effects: {
        type: "array",
        minItems: spec.effects.length,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["kind", "status"],
          properties: {
            kind: { type: "string" },
            status: { enum: ["completed", "failed", "not_applicable"] },
            detail: {},
            errorCode: { type: "string" },
          },
        },
      },
      diagnostics: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["message"],
          properties: {
            code: { type: "string" },
            severity: { enum: ["info", "warning", "error"] },
            message: { type: "string" },
            detail: {},
            category: { type: "string" },
            suggestion: { type: "string" },
            file: { type: "string" },
          },
        },
      },
      nextActions: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["operation", "reason", "required"],
          properties: {
            operation: { type: "string" },
            input: {},
            reason: { type: "string" },
            required: { type: "boolean" },
          },
        },
      },
      error: {
        type: "object",
        additionalProperties: false,
        required: ["code", "message", "retryable"],
        properties: {
          code: { type: "string" },
          message: { type: "string" },
          retryable: { type: "boolean" },
          details: {},
        },
      },
    },
  };
}

export function withContractDefaults<S extends AnyOperationSpec>(
  spec: S,
): S extends OperationSpec<infer I, infer O>
  ? ResolvedOperationSpec<I, O>
  : AnyResolvedOperationSpec {
  const resultVersion = spec.resultVersion ?? `kibi.${spec.name}.v1`;
  // Resolve the generated contract on the canonical spec object itself. The
  // implementation loader and the public catalog must share one identity so
  // adapters cannot accidentally execute an uncontracted compatibility copy.
  const resolved = spec as unknown as AnyResolvedOperationSpec;
  if (resolved.resultVersion === undefined) {
    Object.defineProperty(resolved, "resultVersion", {
      value: resultVersion,
      enumerable: true,
      configurable: false,
      writable: false,
    });
  }
  if (resolved.outputSchema === undefined) {
    Object.defineProperty(resolved, "outputSchema", {
      value: envelopeSchema(spec, resultVersion),
      enumerable: true,
      configurable: false,
      writable: false,
    });
  }
  if (resolved.declaredEffects === undefined) {
    Object.defineProperty(resolved, "declaredEffects", {
      value: declaredEffects(spec.name, spec.effects),
      enumerable: true,
      configurable: false,
      writable: false,
    });
  }
  return resolved as S extends OperationSpec<infer I, infer O>
    ? ResolvedOperationSpec<I, O>
    : AnyResolvedOperationSpec;
}

const SPECS_BY_NAME: ReadonlyMap<OperationName, AnyResolvedOperationSpec> =
  new Map(
    OPERATION_CATALOG.map((spec) => [spec.name, withContractDefaults(spec)]),
  );

export function requireKnownSpec(
  spec: AnyResolvedOperationSpec | undefined,
  name: OperationName,
): AnyResolvedOperationSpec {
  if (!spec) {
    throw new RangeError(`Unknown Kibi operation: ${name}`);
  }
  return spec;
}

/**
 * The catalog spec for one operation.
 *
 * The type follows the argument. A literal name such as `"kb_status"` gives
 * that operation's spec with its own input and output types. A name typed as
 * `OperationName` (or a union of all of them) gives
 * {@link AnyResolvedOperationSpec}, whose `execute` takes `never`: a caller
 * that dispatches at run time must validate the input against
 * `businessInputSchema` and cast it.
 */
export function getSpec<K extends OperationName>(
  name: K,
): [K] extends [never]
  ? AnyResolvedOperationSpec
  : OperationName extends K
    ? AnyResolvedOperationSpec
    : OperationRegistry[K] {
  return requireKnownSpec(SPECS_BY_NAME.get(name), name) as unknown as [
    K,
  ] extends [never]
    ? AnyResolvedOperationSpec
    : OperationName extends K
      ? AnyResolvedOperationSpec
      : OperationRegistry[K];
}

/**
 * Every catalog spec. The elements are {@link AnyResolvedOperationSpec}, so
 * `execute` takes `never`; use {@link getSpec} with a literal name for a typed
 * input.
 */
export function listSpecs(): readonly AnyResolvedOperationSpec[] {
  return OPERATION_CATALOG.map(withContractDefaults);
}
