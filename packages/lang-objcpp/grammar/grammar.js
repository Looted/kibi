/**
 * Objective-C++: tree-sitter-cpp with the rules tree-sitter-objc adds to C.
 * The rebuild steps are in the README.
 */
const CPP = require("tree-sitter-cpp/grammar");

// The options the Objective-C grammar is written with.
let objc;
const define = globalThis.grammar;
globalThis.grammar = (base, options) => {
  objc = options;
  return base;
};
require("tree-sitter-objc/grammar");
globalThis.grammar = define;

// Where both change a rule of C, C++ keeps its own and these are added to it.
const rules = { ...objc.rules };
for (const name of [
  "function_definition",
  "declaration",
  "struct_specifier",
  "union_specifier",
  "enum_specifier",
  "field_declaration",
  "function_declarator",
  "function_field_declarator",
  "abstract_function_declarator",
  "init_declarator",
  "parenthesized_expression",
  "number_literal",
  "_field_declaration_list_item",
  "argument_list",
])
  delete rules[name];

Object.assign(rules, {
  // What C++ declares at file scope can stand inside an @implementation too.
  implementation_definition: ($) =>
    choice(
      objc.rules.implementation_definition($),
      $._empty_declaration,
      $.template_declaration,
      $.namespace_definition,
      $.linkage_specification,
      $.using_declaration,
      $.alias_declaration,
      alias($.constructor_or_destructor_definition, $.function_definition),
      alias($.operator_cast_definition, $.function_definition),
      $.namespace_alias_definition,
      $.static_assert_declaration,
      $.template_instantiation,
      seq("extern", $.template_instantiation),
      // Without the declarator upstream asks for, as a class has none.
      alias($._implementation_instantiation, $.template_instantiation),
      alias($._implementation_asm, $.expression_statement),
    ),
  _implementation_instantiation: ($) =>
    seq(
      optional("extern"),
      "template",
      choice($.class_specifier, $.struct_specifier),
      ";",
    ),
  _implementation_asm: ($) => seq($.gnu_asm_expression, ";"),
  compound_statement: ($) =>
    prec(
      -1,
      seq(optional("@autoreleasepool"), "{", repeat($._block_item), "}"),
    ),
  try_statement: ($, original) => choice(original, objc.rules.try_statement($)),
  catch_clause: ($, original) => choice(original, objc.rules.catch_clause($)),
  throw_statement: ($, original) =>
    choice(original, objc.rules.throw_statement($)),
  _declarator: ($, original) =>
    prec.right(choice(original, $.block_pointer_declarator)),
  _type_declarator: ($, original) =>
    choice(
      original,
      alias($.block_pointer_type_declarator, $.block_pointer_declarator),
    ),
  _non_case_statement: ($, original) =>
    choice(
      original,
      $.try_statement,
      $.throw_statement,
      $.synchronized_statement,
    ),
  type_specifier: ($, original) =>
    choice(original, $.typeof_specifier, $.typedefed_specifier),
  // A '[' after a type starts an attribute or a structured binding.
  _declaration_specifiers: ($) =>
    seq(
      repeat($._declaration_modifiers),
      field("type", $.type_specifier),
      repeat($._declaration_modifiers),
    ),
});

module.exports = grammar(CPP, {
  name: "objcpp",
  extras: objc.extras,
  conflicts: ($, original) =>
    objc
      .conflicts($, original)
      .concat(require("./extra.json").map((names) => names.map((n) => $[n]))),
  inline: objc.inline,
  supertypes: objc.supertypes,
  rules,
});
