; Declarations from upstream tags.scm without its references, packages and
; plain enum cases, plus abstract defs and names bound by patterns. The analyzer scopes them and drops locals
; (declarations.ts). A declared name may be made of operator characters, as
; `::` is.
(class_definition
  name: [(identifier) (operator_identifier)] @name) @definition.class

(object_definition
  name: [(identifier) (operator_identifier)] @name) @definition.class

(trait_definition
  name: [(identifier) (operator_identifier)] @name) @definition.interface

(enum_definition
  name: [(identifier) (operator_identifier)] @name) @definition.type

; An enum case with parameters declares a class; a plain case is a value.
(full_enum_case
  name: [(identifier) (operator_identifier)] @name) @definition.class

(package_object
  name: [(identifier) (operator_identifier)] @name) @definition.class

(function_definition
  name: (_) @name) @definition.function

(function_declaration
  name: (_) @name) @definition.function

(given_definition
  name: [(identifier) (operator_identifier)] @name) @definition.property

(val_definition
  pattern: [(identifier) (operator_identifier)] @name) @definition.property

(val_definition
  pattern: (identifiers
    [(identifier) (operator_identifier)] @name)) @definition.property

(var_definition
  pattern: [(identifier) (operator_identifier)] @name) @definition.property

(var_definition
  pattern: (identifiers
    [(identifier) (operator_identifier)] @name)) @definition.property

(val_declaration
  name: [(identifier) (operator_identifier)] @name) @definition.property

(var_declaration
  name: [(identifier) (operator_identifier)] @name) @definition.property

(type_definition
  name: (type_identifier) @name) @definition.type

(class_parameter
  name: [(identifier) (operator_identifier)] @name) @definition.property

; Names bound inside a `val` or `var` pattern, at any depth.
(tuple_pattern (identifier) @name @definition.property)
(case_class_pattern (identifier) @name @definition.property)
(infix_pattern (identifier) @name @definition.property)
(capture_pattern (identifier) @name @definition.property)
(typed_pattern (identifier) @name @definition.property)
(named_pattern (identifier) @name @definition.property)
(repeat_pattern (identifier) @name @definition.property)
