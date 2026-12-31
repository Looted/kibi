import { KbRejection } from "../../cli-errors.js";
import { validateLogicIr } from "../../logic/ir.js";
import { placeholder } from "../../public/operations/input-recovery.js";
import { quotable } from "../../public/operations/secret-echo.js";
import { predicateVocabularyErrors } from "../modeling/predicate-vocabulary.js";
import { canonicalPredicateKey } from "../semantic-advisor/clauses.js";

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

function typedFieldForValue(
  value: unknown,
): { value_type: string; field: string; coerced: unknown } | undefined {
  if (typeof value === "boolean")
    return { value_type: "bool", field: "value_bool", coerced: value };
  if (typeof value === "number")
    return Number.isInteger(value)
      ? { value_type: "int", field: "value_int", coerced: value }
      : { value_type: "number", field: "value_number", coerced: value };
  if (typeof value === "string")
    return { value_type: "string", field: "value_string", coerced: value };
  if (Array.isArray(value))
    return { value_type: "set", field: "value_set", coerced: value };
  return undefined;
}

const DECLARED_NON_STRING_TYPES = ["int", "number", "bool", "set"] as const;

type DeclaredType = (typeof DECLARED_NON_STRING_TYPES)[number];

/** Whether `raw` is already a value of the typed field `value_<type>`. */
function fitsType(type: string, raw: unknown): boolean {
  if (type === "int") return Number.isInteger(raw);
  if (type === "set") return Array.isArray(raw);
  if (type === "bool") return typeof raw === "boolean";
  if (type === "number") return typeof raw === "number";
  return typeof raw === "string";
}

function coerceForDeclaredType(
  declaredType: DeclaredType,
  raw: unknown,
): unknown {
  if (declaredType === "int") {
    if (Number.isInteger(raw)) return raw;
    if (typeof raw === "string") {
      const text = raw.trim();
      const parsed = Number(text);
      if (/^-?\d+$/.test(text) && Number.isSafeInteger(parsed)) return parsed;
    }
    return placeholder("an integer");
  }
  if (declaredType === "number") {
    if (Number.isFinite(raw)) return raw;
    if (typeof raw === "string") {
      const text = raw.trim();
      const parsed = Number(text);
      if (text !== "" && Number.isFinite(parsed)) return parsed;
    }
    return placeholder("a number");
  }
  if (declaredType === "bool") {
    if (typeof raw === "boolean") return raw;
    if (typeof raw === "string") {
      const lower = raw.trim().toLowerCase();
      if (lower === "true") return true;
      if (lower === "false") return false;
    }
    return placeholder("true or false");
  }
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    const text = raw.trim();
    if (text !== "") return [text];
  }
  return [placeholder("value")];
}

const VALUE_TYPES = ["string", ...DECLARED_NON_STRING_TYPES] as const;

/**
 * The value fields sent beside a declared `value_type` whose own field already
 * holds a value of that type. That value is the one the caller typed, so these
 * are left out of a retry rather than moved over it.
 */
export function strayValueFields(
  properties: Readonly<Record<string, unknown>>,
): string[] {
  const declared = VALUE_TYPES.find(
    (type) =>
      type === properties.value_type &&
      fitsType(type, properties[`value_${type}`]),
  );
  if (declared === undefined) return [];
  return ["value", ...PROPERTY_VALUE_FIELDS].filter(
    (field) =>
      field !== `value_${declared}` && Object.hasOwn(properties, field),
  );
}

/** What a typed value field has to hold, as a reason says it. */
const FIELD_KINDS: Readonly<
  Record<(typeof PROPERTY_VALUE_FIELDS)[number], string>
> = {
  value_string: "a string",
  value_int: "an integer",
  value_number: "a number",
  value_bool: "true or false",
  value_set: "a list",
};

/** The value_* fields sent without a `value_type` that names a type. */
function untypedValueFields(
  properties: Readonly<Record<string, unknown>>,
): (typeof PROPERTY_VALUE_FIELDS)[number][] {
  return VALUE_TYPES.some((type) => type === properties.value_type)
    ? []
    : PROPERTY_VALUE_FIELDS.filter((field) => properties[field] !== undefined);
}

/** The words true and false in value_bool read as the booleans. */
function isBooleanWord(field: string, raw: unknown): boolean {
  return field === "value_bool" && (raw === "true" || raw === "false");
}

/**
 * What the caller still has to correct in typed values sent without a valid
 * `value_type`, which a retry keeps as sent; undefined when nothing.
 */
export function typedValueCorrection(
  properties: Readonly<Record<string, unknown>>,
): string | undefined {
  const [field, ...more] = untypedValueFields(properties);
  if (field === undefined) return undefined;
  if (more.length > 0)
    return `Several value fields were sent (${[field, ...more].join(", ")}): keep one and set value_type to its type.`;
  const raw = properties[field];
  return fitsType(field.slice("value_".length), raw) ||
    isBooleanWord(field, raw)
    ? undefined
    : `Correct ${field}: it must be ${FIELD_KINDS[field]}.`;
}

/**
 * Fix a typed-value mismatch in `properties` for a retry payload (D5: never
 * coerce silently on write; preserve an explicit non-string `value_type` by
 * parsing/placeholdering into its typed field, or switch `value_type` + field
 * when a non-string literal was sent in `value_string` or `value`). A declared
 * field that already fits is kept, and {@link strayValueFields} are dropped.
 * Without a valid `value_type`, the one value_* field sent names the type and
 * keeps its value, and several leave the choice to the caller.
 */
export function fixTypedValueProperties(
  properties: Readonly<Record<string, unknown>>,
): Record<string, unknown> | undefined {
  const strays = strayValueFields(properties);
  if (strays.length > 0) {
    return Object.fromEntries(
      Object.entries(properties).filter(([field]) => !strays.includes(field)),
    );
  }

  const untyped = untypedValueFields(properties);
  const [only] = untyped;
  if (only !== undefined && !Object.hasOwn(properties, "value")) {
    if (untyped.length > 1)
      return {
        ...properties,
        value_type: placeholder(
          `one of ${untyped.map((field) => field.slice("value_".length)).join(", ")}, for the one value field you keep`,
        ),
      };
    const raw = properties[only];
    const type = only.slice("value_".length);
    // A value of another type is the caller's to correct, never to move.
    if (raw !== null && !fitsType(type, raw) && !isBooleanWord(only, raw))
      return { ...properties, value_type: type };
  }

  const { value: genericValue, ...rest } = properties;
  const next: Record<string, unknown> = { ...rest };
  let changed = false;

  const declaredType = DECLARED_NON_STRING_TYPES.find(
    (type) => type === properties.value_type,
  );

  if (Object.hasOwn(properties, "value")) {
    if (declaredType !== undefined) {
      next[`value_${declaredType}`] = coerceForDeclaredType(
        declaredType,
        genericValue,
      );
      changed = true;
    } else {
      const mapped = typedFieldForValue(genericValue);
      if (mapped !== undefined) {
        next.value_type = mapped.value_type;
        next[mapped.field] = mapped.coerced;
        changed = true;
      } else {
        next.value = genericValue;
      }
    }
  }

  for (const field of PROPERTY_VALUE_FIELDS) {
    const raw = next[field];
    if (raw === undefined) continue;
    const fieldType = field.slice("value_".length);
    if (declaredType !== undefined) {
      const targetField = `value_${declaredType}`;
      if (field !== targetField || !fitsType(declaredType, raw)) {
        Reflect.deleteProperty(next, field);
        next[targetField] = coerceForDeclaredType(declaredType, raw);
        changed = true;
      }
      continue;
    }
    if (isBooleanWord(field, raw)) {
      next.value_bool = raw === "true";
      next.value_type = "bool";
      changed = true;
      continue;
    }
    if (!fitsType(fieldType, raw)) {
      const mapped = typedFieldForValue(raw);
      if (mapped !== undefined) {
        Reflect.deleteProperty(next, field);
        next.value_type = mapped.value_type;
        next[mapped.field] = mapped.coerced;
        changed = true;
      }
    }
  }

  if (next.fact_kind === "property_value") {
    const present = PROPERTY_VALUE_FIELDS.filter(
      (field) => next[field] !== undefined,
    );
    if (present.length === 1) {
      const only = present[0] as string;
      const expected = only.slice("value_".length);
      if (next.value_type !== expected) {
        next.value_type = expected;
        changed = true;
      }
    } else if (present.length === 0) {
      if (next.value_type === undefined) {
        next.value_type = placeholder("one of string, int, number, bool, set");
        next.value_string = placeholder("the typed value matching value_type");
      } else {
        const vt = String(next.value_type);
        const target = PROPERTY_VALUE_FIELDS.includes(
          `value_${vt}` as (typeof PROPERTY_VALUE_FIELDS)[number],
        )
          ? `value_${vt}`
          : "value_string";
        next[target] = placeholder(`the ${vt} value`);
      }
      changed = true;
    }
  }

  return changed ? next : undefined;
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
  if (
    entity.type === "fact" &&
    entity.fact_kind === "predicate" &&
    typeof entity.predicate_name === "string" &&
    typeof entity.canonical_key === "string"
  ) {
    // The shape hints above already require a non-empty predicate_args list.
    const args = entity.predicate_args as readonly unknown[];
    if (args.every((arg): arg is string => typeof arg === "string")) {
      const expected = canonicalPredicateKey(entity.predicate_name, args);
      if (entity.canonical_key !== expected) {
        throw new KbRejection(
          "ENTITY_VALIDATION_FAILED",
          `Entity validation failed: canonical_key must equal ${expected}`,
          [{ rule: "canonical_key_mismatch", field: "canonical_key" }],
        );
      }
    }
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
