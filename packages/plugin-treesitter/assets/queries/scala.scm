; Declarations from upstream tags.scm without its references, plus abstract
; defs, givens and tuple values. The analyzer scopes them and drops locals
; (declarations.ts).
(class_definition
  name: (identifier) @name) @definition.class

(object_definition
  name: (identifier) @name) @definition.class

(trait_definition
  name: (identifier) @name) @definition.interface

(enum_definition
  name: (identifier) @name) @definition.type

(package_object
  name: (identifier) @name) @definition.class

(function_definition
  name: (_) @name) @definition.function

(function_declaration
  name: (_) @name) @definition.function

(given_definition
  name: (identifier) @name) @definition.property

(val_definition
  pattern: (identifier) @name) @definition.property

(val_definition
  pattern: (tuple_pattern
    (identifier) @name)) @definition.property

(val_definition
  pattern: (identifiers
    (identifier) @name)) @definition.property

(var_definition
  pattern: (identifier) @name) @definition.property

(var_definition
  pattern: (tuple_pattern
    (identifier) @name)) @definition.property

(var_definition
  pattern: (identifiers
    (identifier) @name)) @definition.property

(val_declaration
  name: (identifier) @name) @definition.property

(var_declaration
  name: (identifier) @name) @definition.property

(type_definition
  name: (type_identifier) @name) @definition.type

(class_parameter
  name: (identifier) @name) @definition.property
