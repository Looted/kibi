import { KbRejection } from "../../cli-errors.js";
import { validateLogicIr } from "../../logic/ir.js";
import { quotable } from "../../public/operations/secret-echo.js";
import { predicateVocabularyErrors } from "../modeling/predicate-vocabulary.js";

const PROPERTY_VALUE_FIELDS = [
  "value_string",
  "value_int",
  "value_number",
  "value_bool",
  "value_set",
] as const;

export function valueFieldHint(value: unknown): string {
  const said = () => JSON.stringify(quotable(value));
  if (typeof value === "boolean") {
    return `Use value_type: "bool" plus value_bool: ${String(value)}.`;
  }
  if (typeof value === "number") {
    return Number.isInteger(value)
      ? `Use value_type: "int" plus value_int: ${String(value)}.`
      : `Use value_type: "number" plus value_number: ${String(value)}.`;
  }
  if (typeof value === "string") {
    return `Use value_type: "string" plus value_string: ${said()}.`;
  }
  if (Array.isArray(value)) {
    return `Use value_type: "set" plus value_set: ${said()}.`;
  }
  return "Use value_type plus exactly one of value_string, value_int, value_number, value_bool, or value_set.";
}

export function factKindShapeHints(
  entity: Readonly<Record<string, unknown>>,
): string[] {
  if (entity.type !== "fact") return [];
  if (entity.fact_kind === "subject" && entity.subject_key === undefined) {
    return ["fact_kind 'subject' requires subject_key."];
  }
  if (entity.fact_kind === "property_value") {
    const missing = [
      "subject_key",
      "property_key",
      "operator",
      "value_type",
    ].filter((field) => entity[field] === undefined);
    const present = PROPERTY_VALUE_FIELDS.filter(
      (field) => entity[field] !== undefined,
    );
    const hints: string[] = [];
    if (missing.length > 0) {
      hints.push(`fact_kind 'property_value' requires ${missing.join(", ")}.`);
    }
    const only = present.length === 1 ? present[0] : undefined;
    const goesWith = only?.slice("value_".length);
    const mismatched =
      goesWith !== undefined &&
      entity.value_type !== undefined &&
      entity.value_type !== goesWith;
    if (present.length !== 1 || mismatched) {
      hints.push(
        "fact_kind 'property_value' requires exactly one typed value field: value_string, value_int, value_number, value_bool, or value_set.",
      );
    }
    if (mismatched) {
      hints.push(
        `value_type '${String(entity.value_type)}' goes with value_${String(entity.value_type)}, and ${only} goes with value_type '${goesWith}'.`,
      );
    }
    const needs =
      entity.operator === "matches"
        ? "string"
        : ["includes", "subset_of", "excludes"].includes(
              String(entity.operator),
            )
          ? "set"
          : undefined;
    if (
      needs !== undefined &&
      ![undefined, needs].includes(entity.value_type as string | undefined)
    ) {
      hints.push(
        `operator '${String(entity.operator)}' requires value_type '${needs}'.`,
      );
    }
    if (hints.length > 0) {
      hints.push(
        "Next action: use kb_model_requirement for prose claims, or provide subject_key, property_key, operator, value_type, and one value_* field in kb_upsert.properties.",
      );
    }
    return hints;
  }
  if (entity.fact_kind === "rule_schema") {
    const missing = ["rule_name", "argument_names", "argument_types"].filter(
      (field) => entity[field] === undefined,
    );
    const equalLengths =
      Array.isArray(entity.argument_names) &&
      Array.isArray(entity.argument_types) &&
      entity.argument_names.length === entity.argument_types.length;
    const hints =
      missing.length > 0
        ? [`fact_kind 'rule_schema' requires ${missing.join(", ")}.`]
        : equalLengths
          ? []
          : [
              "fact_kind 'rule_schema' requires argument_names and argument_types with equal lengths.",
            ];
    return hints.length > 0
      ? [
          ...hints,
          "Next action: define the kibi.logic.v1 schema before creating rule facts.",
        ]
      : [];
  }
  if (entity.fact_kind === "rule") {
    const missing = [
      "rule_ir",
      "rule_hash",
      "rule_schema_id",
      "rule_name",
      "semantic_key",
    ].filter((field) => entity[field] === undefined);
    return missing.length > 0
      ? [
          `fact_kind 'rule' requires ${missing.join(", ")}.`,
          "Next action: call kb_model_requirement with typed kibi.logic.v1 IR; raw Prolog is not accepted.",
        ]
      : [];
  }
  if (entity.fact_kind !== "predicate") return [];
  const args = entity.predicate_args;
  const missing = [
    ...(entity.predicate_name === undefined ? ["predicate_name"] : []),
    ...(!Array.isArray(args) || args.length === 0 ? ["predicate_args"] : []),
    ...(entity.canonical_key === undefined ? ["canonical_key"] : []),
  ];
  if (missing.length !== 0)
    return [
      `fact_kind 'predicate' requires ${missing.join(", ")}.`,
      "Next action: call kb_model with mode predicates (CLI: kibi suggest-predicates) and apply its planned fact instead of hand-writing ontology predicate facts.",
    ];
  return [];
}

export function validateFactModelingShape(
  entity: Readonly<Record<string, unknown>>,
): void {
  const hints = factKindShapeHints(entity);
  if (hints.length > 0) {
    throw new KbRejection(
      "ENTITY_VALIDATION_FAILED",
      `Entity validation failed: ${hints.join("; ")}`,
      [{ rule: "fact_kind_shape", field: "fact_kind" }],
    );
  }
  const vocabularyErrors = predicateVocabularyErrors(entity);
  if (vocabularyErrors.length > 0) {
    throw new KbRejection(
      "ENTITY_VALIDATION_FAILED",
      `Entity validation failed: ${vocabularyErrors.join("; ")}`,
      [{ rule: "predicate_vocabulary", field: "predicate_name" }],
    );
  }
  if (entity.type === "fact" && entity.fact_kind === "rule") {
    const validation = validateLogicIr(entity.rule_ir);
    // A valid IR always carries its semantic key.
    if (!validation.valid) {
      throw new KbRejection(
        "ENTITY_VALIDATION_FAILED",
        `Entity validation failed: rule_ir is unsafe or malformed (${validation.errors.join("; ")})`,
        [{ rule: "rule_ir_invalid", field: "rule_ir" }],
      );
    }
    // The shape hints above already require rule_hash and semantic_key.
    if (entity.rule_hash !== validation.ruleHash) {
      throw new KbRejection(
        "ENTITY_VALIDATION_FAILED",
        `Entity validation failed: rule_hash must equal ${validation.ruleHash}`,
        [{ rule: "rule_hash_mismatch", field: "rule_hash" }],
      );
    }
    if (entity.semantic_key !== validation.semanticKey) {
      throw new KbRejection(
        "ENTITY_VALIDATION_FAILED",
        `Entity validation failed: semantic_key must equal ${validation.semanticKey}`,
        [{ rule: "semantic_key_mismatch", field: "semantic_key" }],
      );
    }
    for (const field of ["rule_schema_id", "rule_name"] as const) {
      if (typeof entity[field] !== "string" || entity[field].trim() === "") {
        throw new KbRejection(
          "ENTITY_VALIDATION_FAILED",
          `Entity validation failed: fact_kind 'rule' requires ${field}`,
          [{ rule: "required", field }],
        );
      }
    }
  }
  if (entity.type === "fact" && entity.fact_kind === "rule_schema") {
    if (
      typeof entity.rule_name !== "string" ||
      entity.rule_name.trim() === ""
    ) {
      throw new KbRejection(
        "ENTITY_VALIDATION_FAILED",
        "Entity validation failed: fact_kind 'rule_schema' requires rule_name",
        [{ rule: "required", field: "rule_name" }],
      );
    }
    // The shape hints above already reject unequal argument lists.
  }
}
