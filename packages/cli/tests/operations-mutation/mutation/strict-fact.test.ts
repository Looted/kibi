import { describe, expect, test } from "bun:test";
import { KbRejection } from "../../../src/cli-errors.js";
import {
  LOGIC_IR_VERSION,
  type LogicRuleIR,
  validateLogicIr,
} from "../../../src/logic/ir.js";
import {
  factKindShapeHints,
  fixTypedValueProperties,
  strayValueFields,
  typedValueCorrection,
  validateFactModelingShape,
  valueFieldHint,
} from "../../../src/operations/mutation/strict-fact.js";

const validRule: LogicRuleIR = {
  version: LOGIC_IR_VERSION,
  kind: "rule",
  modality: "oblige",
  variables: [{ name: "X", type: "entity" }],
  head: {
    kind: "atom",
    name: "retain",
    args: [{ kind: "var", name: "X", type: "entity" }],
  },
  body: {
    kind: "atom",
    name: "customer",
    args: [{ kind: "var", name: "X", type: "entity" }],
  },
};
const validation = validateLogicIr(validRule);

function rejected(run: () => void): KbRejection {
  try {
    run();
  } catch (error) {
    if (error instanceof KbRejection) {
      expect(error.code).toBe("ENTITY_VALIDATION_FAILED");
      return error;
    }
    throw error;
  }
  throw new Error("expected a rejection");
}

const PV_NEXT =
  "Next action: use kb_model_requirement for prose claims, or provide subject_key, property_key, operator, value_type, and one value_* field in kb_upsert.properties.";
const PV_ONE =
  "fact_kind 'property_value' requires exactly one typed value field: value_string, value_int, value_number, value_bool, or value_set.";
const SCHEMA_NEXT =
  "Next action: define the kibi.logic.v1 schema before creating rule facts.";
const RULE_NEXT =
  "Next action: call kb_model_requirement with typed kibi.logic.v1 IR; raw Prolog is not accepted.";
const PREDICATE_NEXT =
  "Next action: call kb_model with mode predicates (CLI: kibi suggest-predicates) and apply its planned fact instead of hand-writing ontology predicate facts.";

describe("valueFieldHint", () => {
  test("names the typed field for each value kind", () => {
    expect(valueFieldHint(true)).toBe(
      'Use value_type: "bool" plus value_bool: true.',
    );
    expect(valueFieldHint(7)).toBe('Use value_type: "int" plus value_int: 7.');
    expect(valueFieldHint(1.5)).toBe(
      'Use value_type: "number" plus value_number: 1.5.',
    );
    expect(valueFieldHint("a")).toBe(
      'Use value_type: "string" plus value_string: "a".',
    );
    expect(valueFieldHint(["a"])).toBe(
      'Use value_type: "set" plus value_set: ["a"].',
    );
    expect(valueFieldHint(null)).toBe(
      "Use value_type plus exactly one of value_string, value_int, value_number, value_bool, or value_set.",
    );
  });
});

describe("factKindShapeHints", () => {
  test("ignores non-facts and unknown fact kinds", () => {
    expect(
      factKindShapeHints({ type: "req", fact_kind: "property_value" }),
    ).toStrictEqual([]);
    expect(
      factKindShapeHints({ type: "fact", fact_kind: "observation" }),
    ).toStrictEqual([]);
  });

  test("a subject fact needs its key", () => {
    const subject = { type: "fact", fact_kind: "subject" };
    expect(factKindShapeHints(subject)).toStrictEqual([
      "fact_kind 'subject' requires subject_key.",
    ]);
    expect(factKindShapeHints({ ...subject, subject_key: "s" })).toStrictEqual(
      [],
    );
  });

  test("some operators take one value type only", () => {
    const fact = {
      type: "fact",
      fact_kind: "property_value",
      subject_key: "s",
      property_key: "p",
    };
    const bool = { ...fact, value_type: "bool", value_bool: true };
    for (const [operator, needs] of [
      ["matches", "string"],
      ["includes", "set"],
      ["subset_of", "set"],
      ["excludes", "set"],
    ]) {
      expect(factKindShapeHints({ ...bool, operator })).toStrictEqual([
        `operator '${operator}' requires value_type '${needs}'.`,
        PV_NEXT,
      ]);
    }
    expect(factKindShapeHints({ ...bool, operator: "eq" })).toStrictEqual([]);
    expect(
      factKindShapeHints({
        ...fact,
        operator: "matches",
        value_type: "string",
        value_string: "x",
      }),
    ).toStrictEqual([]);
    // Without a value type only the missing field is named.
    expect(
      factKindShapeHints({ ...fact, operator: "matches", value_int: 1 }),
    ).toStrictEqual([
      "fact_kind 'property_value' requires value_type.",
      PV_NEXT,
    ]);
  });

  test("property_value needs its fields and exactly one value", () => {
    expect(
      factKindShapeHints({ type: "fact", fact_kind: "property_value" }),
    ).toStrictEqual([
      "fact_kind 'property_value' requires subject_key, property_key, operator, value_type.",
      PV_ONE,
      PV_NEXT,
    ]);
    const complete = {
      type: "fact",
      fact_kind: "property_value",
      subject_key: "s",
      property_key: "p",
      operator: "eq",
      value_type: "int",
    };
    for (const field of [
      "value_string",
      "value_int",
      "value_number",
      "value_bool",
      "value_set",
    ]) {
      const value_type = field.slice("value_".length);
      expect(
        factKindShapeHints({ ...complete, value_type, [field]: 1 }),
      ).toStrictEqual([]);
    }
    expect(
      factKindShapeHints({ ...complete, value_string: "x" }),
    ).toStrictEqual([
      PV_ONE,
      "value_type 'int' goes with value_int, and value_string goes with value_type 'string'.",
      PV_NEXT,
    ]);
    // Of two typed values none is the one value_type should match.
    expect(
      factKindShapeHints({ ...complete, value_int: 1, value_string: "x" }),
    ).toStrictEqual([PV_ONE, PV_NEXT]);
    // Without a value_type only the missing field is reported.
    expect(
      factKindShapeHints({ ...complete, value_type: undefined, value_int: 1 }),
    ).toStrictEqual([
      "fact_kind 'property_value' requires value_type.",
      PV_NEXT,
    ]);
    expect(
      factKindShapeHints({ ...complete, value_int: 1, value_set: ["a"] }),
    ).toStrictEqual([PV_ONE, PV_NEXT]);
    expect(
      factKindShapeHints({ ...complete, operator: undefined, value_int: 1 }),
    ).toStrictEqual(["fact_kind 'property_value' requires operator.", PV_NEXT]);
  });

  test("rule_schema needs its fields with equal lengths", () => {
    expect(
      factKindShapeHints({ type: "fact", fact_kind: "rule_schema" }),
    ).toStrictEqual([
      "fact_kind 'rule_schema' requires rule_name, argument_names, argument_types.",
      SCHEMA_NEXT,
    ]);
    const schema = { type: "fact", fact_kind: "rule_schema", rule_name: "r" };
    expect(
      factKindShapeHints({
        ...schema,
        argument_names: ["a"],
        argument_types: ["x", "y"],
      }),
    ).toStrictEqual([
      "fact_kind 'rule_schema' requires argument_names and argument_types with equal lengths.",
      SCHEMA_NEXT,
    ]);
    expect(
      factKindShapeHints({
        ...schema,
        argument_names: "a",
        argument_types: ["x"],
      }),
    ).toHaveLength(2);
    expect(
      factKindShapeHints({
        ...schema,
        argument_names: ["a"],
        argument_types: "x",
      }),
    ).toHaveLength(2);
    expect(
      factKindShapeHints({
        ...schema,
        argument_names: ["a"],
        argument_types: ["x"],
      }),
    ).toStrictEqual([]);
  });

  test("rule needs its fields", () => {
    expect(
      factKindShapeHints({ type: "fact", fact_kind: "rule" }),
    ).toStrictEqual([
      "fact_kind 'rule' requires rule_ir, rule_hash, rule_schema_id, rule_name, semantic_key.",
      RULE_NEXT,
    ]);
    expect(
      factKindShapeHints({
        type: "fact",
        fact_kind: "rule",
        rule_ir: {},
        rule_hash: "h",
        rule_schema_id: "s",
        rule_name: "n",
        semantic_key: "k",
      }),
    ).toStrictEqual([]);
  });

  test("predicate needs a name, arguments and a canonical key", () => {
    expect(
      factKindShapeHints({ type: "fact", fact_kind: "predicate" }),
    ).toStrictEqual([
      "fact_kind 'predicate' requires predicate_name, predicate_args, canonical_key.",
      PREDICATE_NEXT,
    ]);
    const predicate = {
      type: "fact",
      fact_kind: "predicate",
      predicate_name: "p",
      predicate_args: ["a"],
      canonical_key: "p:a",
    };
    expect(factKindShapeHints(predicate)).toStrictEqual([]);
    expect(
      factKindShapeHints({ ...predicate, predicate_args: [] }),
    ).toStrictEqual([
      "fact_kind 'predicate' requires predicate_args.",
      PREDICATE_NEXT,
    ]);
    expect(
      factKindShapeHints({ ...predicate, predicate_args: "a" }),
    ).toStrictEqual([
      "fact_kind 'predicate' requires predicate_args.",
      PREDICATE_NEXT,
    ]);
  });
});

describe("validateFactModelingShape", () => {
  const rule = {
    type: "fact",
    fact_kind: "rule",
    rule_ir: validRule,
    rule_hash: validation.ruleHash,
    rule_schema_id: "FACT-RULE-SCHEMA-LOGIC-V1",
    rule_name: "kibi.logic.v1",
    semantic_key: validation.semanticKey,
  };

  test("rejects a shape hint", () => {
    const error = rejected(() =>
      validateFactModelingShape({ type: "fact", fact_kind: "rule" }),
    );
    expect(error.message).toBe(
      `Entity validation failed: fact_kind 'rule' requires rule_ir, rule_hash, rule_schema_id, rule_name, semantic_key.; ${RULE_NEXT}`,
    );
    expect(error.issues).toStrictEqual([
      { rule: "fact_kind_shape", field: "fact_kind" },
    ]);
  });

  test("rejects a vocabulary outside a predicate schema", () => {
    const error = rejected(() =>
      validateFactModelingShape({
        type: "fact",
        fact_kind: "observation",
        argument_constants: {},
      }),
    );
    expect(error.message).toBe(
      "Entity validation failed: argument_constants and argument_aliases are only valid on fact_kind predicate_schema",
    );
    expect(error.issues).toStrictEqual([
      { rule: "predicate_vocabulary", field: "predicate_name" },
    ]);
  });

  test("joins every vocabulary error", () => {
    const error = rejected(() =>
      validateFactModelingShape({
        type: "fact",
        fact_kind: "predicate_schema",
        predicate_name: "p",
        argument_names: ["a"],
        argument_constants: "{",
        argument_aliases: "[1]",
      }),
    );
    expect(error.message).toBe(
      "Entity validation failed: argument_constants must map argument names to constant lists; argument_aliases must map argument names to alias-to-constant objects",
    );
  });

  test("checks rule_name only on rule_schema facts", () => {
    expect(() =>
      validateFactModelingShape({ type: "fact", fact_kind: "observation" }),
    ).not.toThrow();
    expect(() =>
      validateFactModelingShape({ type: "req", fact_kind: "rule_schema" }),
    ).not.toThrow();
  });

  test("accepts a valid rule and other entities", () => {
    expect(() => validateFactModelingShape(rule)).not.toThrow();
    expect(() => validateFactModelingShape({ type: "req" })).not.toThrow();
    expect(() =>
      validateFactModelingShape({
        ...rule,
        rule_hash: undefined,
        semantic_key: undefined,
      }),
    ).toThrow(/requires rule_hash, semantic_key/);
  });

  test("rejects an invalid rule IR", () => {
    const error = rejected(() =>
      validateFactModelingShape({ ...rule, rule_ir: { version: "bad" } }),
    );
    expect(error.message).toStartWith(
      "Entity validation failed: rule_ir is unsafe or malformed (",
    );
    expect(error.message).toBe(
      `Entity validation failed: rule_ir is unsafe or malformed (${validateLogicIr({ version: "bad" }).errors.join("; ")})`,
    );
    expect(error.issues).toStrictEqual([
      { rule: "rule_ir_invalid", field: "rule_ir" },
    ]);
  });

  test("rejects a mismatched hash or semantic key", () => {
    const hash = rejected(() =>
      validateFactModelingShape({ ...rule, rule_hash: "x" }),
    );
    expect(hash.message).toBe(
      `Entity validation failed: rule_hash must equal ${validation.ruleHash}`,
    );
    expect(hash.issues).toStrictEqual([
      { rule: "rule_hash_mismatch", field: "rule_hash" },
    ]);
    const key = rejected(() =>
      validateFactModelingShape({ ...rule, semantic_key: "x" }),
    );
    expect(key.message).toBe(
      `Entity validation failed: semantic_key must equal ${validation.semanticKey}`,
    );
    expect(key.issues).toStrictEqual([
      { rule: "semantic_key_mismatch", field: "semantic_key" },
    ]);
  });

  test("requires a rule's schema id and name as text", () => {
    for (const field of ["rule_schema_id", "rule_name"] as const) {
      for (const value of [7, "  "]) {
        const error = rejected(() =>
          validateFactModelingShape({ ...rule, [field]: value }),
        );
        expect(error.message).toBe(
          `Entity validation failed: fact_kind 'rule' requires ${field}`,
        );
        expect(error.issues).toStrictEqual([{ rule: "required", field }]);
      }
    }
  });

  test("checks a rule schema's name and arity", () => {
    const schema = {
      type: "fact",
      fact_kind: "rule_schema",
      rule_name: "r",
      argument_names: ["a"],
      argument_types: ["x"],
    };
    expect(() => validateFactModelingShape(schema)).not.toThrow();
    for (const rule_name of [3, " "]) {
      const error = rejected(() =>
        validateFactModelingShape({ ...schema, rule_name }),
      );
      expect(error.message).toBe(
        "Entity validation failed: fact_kind 'rule_schema' requires rule_name",
      );
      expect(error.issues).toStrictEqual([
        { rule: "required", field: "rule_name" },
      ]);
    }
    expect(() =>
      validateFactModelingShape({
        ...schema,
        type: "req",
        argument_types: ["x", "y"],
      }),
    ).not.toThrow();
    expect(() =>
      validateFactModelingShape({ ...rule, type: "req", rule_hash: "x" }),
    ).not.toThrow();
  });
});

describe("canonical_key of a predicate fact", () => {
  const predicate = {
    type: "fact",
    fact_kind: "predicate",
    predicate_name: "retains",
    predicate_args: ["customer", "record"],
    canonical_key: "retains(customer,record)",
  };

  test("accepts the key derived from the name and arguments", () => {
    expect(() => validateFactModelingShape(predicate)).not.toThrow();
  });

  test("refuses any other key and names the derived one", () => {
    const error = rejected(() =>
      validateFactModelingShape({ ...predicate, canonical_key: "retains(x)" }),
    );
    expect(error.message).toBe(
      "Entity validation failed: canonical_key must equal retains(customer,record)",
    );
    expect(error.issues).toStrictEqual([
      { rule: "canonical_key_mismatch", field: "canonical_key" },
    ]);
  });

  test("compares keys only for a predicate fact with a text name, key and arguments", () => {
    for (const other of [
      { type: "req" },
      { fact_kind: "observation" },
      { predicate_name: 5 },
      { predicate_args: ["customer", 2] },
      { canonical_key: 7 },
    ]) {
      expect(() =>
        validateFactModelingShape({
          ...predicate,
          canonical_key: "retains(x)",
          ...other,
        }),
      ).not.toThrow();
    }
  });
});

describe("fixTypedValueProperties", () => {
  /** The properties of a retry, or undefined when nothing is to be fixed. */
  const fixed = fixTypedValueProperties;

  test("moves a generic value into the typed field of its own kind", () => {
    for (const [value, value_type, value_field] of [
      [true, "bool", "value_bool"],
      [7, "int", "value_int"],
      [1.5, "number", "value_number"],
      ["held", "string", "value_string"],
      [["a", "b"], "set", "value_set"],
    ] as const) {
      expect(fixed({ title: "t", value })).toStrictEqual({
        title: "t",
        value_type,
        [value_field]: value,
      });
    }
  });

  test("lets a generic value replace a declared string type", () => {
    expect(fixed({ value_type: "string", value: 7 })).toStrictEqual({
      value_type: "int",
      value_int: 7,
    });
  });

  test("leaves a value with no typed field where it is", () => {
    expect(fixed({ value: null })).toBeUndefined();
    expect(fixed({ value: { nested: true } })).toBeUndefined();
    expect(fixed({ fact_kind: "property_value", value: null })).toStrictEqual({
      fact_kind: "property_value",
      value: null,
      value_type: "<one of string, int, number, bool, set>",
      value_string: "<the typed value matching value_type>",
    });
  });

  test("parses a generic value into the declared non-string type", () => {
    for (const [value_type, value, parsed] of [
      ["int", 5, 5],
      ["int", " -12 ", -12],
      ["int", "5abc", "<an integer>"],
      ["int", "5-3", "<an integer>"],
      ["int", "1.0", "<an integer>"],
      ["int", "9007199254740993", "<an integer>"],
      ["int", 1.5, "<an integer>"],
      ["int", true, "<an integer>"],
      ["number", 2.5, 2.5],
      ["number", " 2.5 ", 2.5],
      ["number", "  ", "<a number>"],
      ["number", "abc", "<a number>"],
      ["number", true, "<a number>"],
      ["number", Number.POSITIVE_INFINITY, "<a number>"],
      ["bool", false, false],
      ["bool", " TRUE ", true],
      ["bool", "False", false],
      ["bool", "yes", "<true or false>"],
      ["bool", 1, "<true or false>"],
      ["set", ["a"], ["a"]],
      ["set", " a ", ["a"]],
      ["set", "  ", ["<value>"]],
      ["set", 3, ["<value>"]],
    ] as const) {
      expect(fixed({ value_type, value })).toStrictEqual({
        value_type,
        [`value_${value_type}`]: parsed,
      });
    }
  });

  test("returns nothing for typed fields that already fit", () => {
    for (const [value_type, value_field, value] of [
      ["string", "value_string", "held"],
      ["int", "value_int", 7],
      ["number", "value_number", 1.5],
      ["bool", "value_bool", false],
      ["set", "value_set", ["a"]],
    ] as const) {
      expect(
        fixed({
          fact_kind: "property_value",
          value_type,
          [value_field]: value,
        }),
      ).toBeUndefined();
      // Outside a property value fact the field is checked on its own.
      expect(fixed({ [value_field]: value })).toBeUndefined();
    }
  });

  test("moves a typed field into the declared type's field", () => {
    expect(
      fixed({ title: "t", value_type: "int", value_string: "5" }),
    ).toStrictEqual({ title: "t", value_type: "int", value_int: 5 });
    expect(fixed({ value_type: "number", value_int: 5 })).toStrictEqual({
      value_type: "number",
      value_number: 5,
    });
    expect(fixed({ value_type: "int", value_int: "5" })).toStrictEqual({
      value_type: "int",
      value_int: 5,
    });
    expect(fixed({ value_type: "set", value_set: "a" })).toStrictEqual({
      value_type: "set",
      value_set: ["a"],
    });
  });

  test("reads the words true and false sent as value_bool", () => {
    expect(fixed({ value_bool: "true" })).toStrictEqual({
      value_bool: true,
      value_type: "bool",
    });
    expect(fixed({ value_bool: "false" })).toStrictEqual({
      value_bool: false,
      value_type: "bool",
    });
    expect(fixed({ value_string: "true" })).toBeUndefined();
  });

  test("keeps a mistyped field and takes the type from its name", () => {
    for (const [field, value, correction] of [
      ["value_string", 5, "a string"],
      ["value_int", 1.5, "an integer"],
      ["value_number", "5", "a number"],
      ["value_bool", "yes", "true or false"],
      ["value_set", true, "a list"],
      ["value_string", ["a"], "a string"],
    ] as const) {
      for (const sent of [{}, { value_type: "integer" }]) {
        const properties = { title: "t", ...sent, [field]: value };
        expect(fixed(properties)).toStrictEqual({
          ...properties,
          value_type: field.slice("value_".length),
        });
        expect(typedValueCorrection(properties)).toBe(
          `Correct ${field}: it must be ${correction}.`,
        );
      }
    }
    expect(fixed({ value_int: null })).toBeUndefined();
    expect(fixed({ value_int: undefined })).toBeUndefined();
  });

  test("sets value_type to the one typed field a property value has", () => {
    const fact = { fact_kind: "property_value", value_string: "held" };
    expect(fixed(fact)).toStrictEqual({ ...fact, value_type: "string" });
    expect(fixed({ ...fact, value_type: "text" })).toStrictEqual({
      ...fact,
      value_type: "string",
    });
    expect(fixed({ value_string: "held" })).toBeUndefined();
  });

  test("leaves a property value with two typed fields to the caller", () => {
    const two = {
      fact_kind: "property_value",
      value_string: "a",
      value_int: 1,
    };
    expect(fixed(two)).toStrictEqual({
      ...two,
      value_type: "<one of string, int, for the one value field you keep>",
    });
    expect(typedValueCorrection(two)).toBe(
      "Several value fields were sent (value_string, value_int): keep one and set value_type to its type.",
    );
    // A declared type says which one the caller meant.
    expect(fixed({ ...two, value_type: "date" })).toMatchObject({
      value_string: "a",
      value_int: 1,
    });
    expect(typedValueCorrection({ ...two, value_type: "int" })).toBeUndefined();
  });

  test("moves a mistyped field under a declared string type", () => {
    expect(fixed({ value_type: "string", value_string: 5 })).toStrictEqual({
      value_type: "int",
      value_int: 5,
    });
    expect(fixed({ value_type: "string", value_int: "5" })).toStrictEqual({
      value_type: "string",
      value_string: "5",
    });
    expect(fixed({ value_type: "string", value_int: null })).toBeUndefined();
    // A generic value beside a typed field is the value that is carried.
    expect(fixed({ value: 7, value_int: "x" })).toStrictEqual({
      value_type: "int",
      value_int: 7,
    });
    // Two fields that each hold their own type are left as they are.
    expect(
      fixed({
        fact_kind: "property_value",
        value_type: "string",
        value_int: 1,
        value_number: 1.5,
      }),
    ).toBeUndefined();
  });

  test("has nothing for the caller to correct in values that fit", () => {
    for (const properties of [
      {},
      { value_int: 5 },
      { value_bool: "false" },
      { value_type: "int", value_string: "5" },
    ])
      expect(typedValueCorrection(properties)).toBeUndefined();
  });

  test("asks for the value a property value lacks", () => {
    const fact = { fact_kind: "property_value" };
    expect(fixed(fact)).toStrictEqual({
      ...fact,
      value_type: "<one of string, int, number, bool, set>",
      value_string: "<the typed value matching value_type>",
    });
    expect(fixed({ ...fact, value_type: "int" })).toStrictEqual({
      ...fact,
      value_type: "int",
      value_int: "<the int value>",
    });
    expect(fixed({ ...fact, value_type: "text" })).toStrictEqual({
      ...fact,
      value_type: "text",
      value_string: "<the text value>",
    });
  });
});

describe("a declared field that already fits", () => {
  test.each([
    ["string", "words", { value_int: 7, value: 8 }],
    ["int", 5, { value_string: "7", value: "9" }],
    ["number", 1.5, { value_int: 7 }],
    ["bool", false, { value_string: "true", value_bool: false }],
    ["set", ["a"], { value_string: "b", value: ["c"] }],
  ])("keeps the %s value and drops the stray fields", (type, held, extra) => {
    const declared = {
      fact_kind: "property_value",
      value_type: type,
      [`value_${type}`]: held,
    };
    const sent = { ...extra, ...declared };
    const strays = Object.keys(extra).filter((key) => key !== `value_${type}`);
    expect(strayValueFields(sent).sort()).toEqual(strays.sort());
    expect(fixTypedValueProperties(sent)).toEqual(declared);
  });

  test("changes nothing when no other value was sent", () => {
    const sent = { value_type: "int", value_int: 5 };
    expect(strayValueFields(sent)).toEqual([]);
    expect(fixTypedValueProperties(sent)).toBeUndefined();
  });

  test("names no stray without a fitting declared value", () => {
    // The declared field is missing or mistyped: the stray value still moves.
    expect(strayValueFields({ value_type: "int", value_string: "7" })).toEqual(
      [],
    );
    expect(
      fixTypedValueProperties({ value_type: "int", value_string: "7" }),
    ).toEqual({ value_type: "int", value_int: 7 });
    expect(
      fixTypedValueProperties({
        value_type: "int",
        value_int: "five",
        value_string: "7",
      }),
    ).toEqual({ value_type: "int", value_int: 7 });
    // No declared type, or an unknown one, says nothing about which to keep.
    expect(strayValueFields({ value_int: 5, value_string: "7" })).toEqual([]);
    expect(
      strayValueFields({ value_type: "date", value_date: "x", value_int: 5 }),
    ).toEqual([]);
  });
});
