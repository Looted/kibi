; Kibi-authored declaration query. Upstream tags.scm misses extensions of
; qualified types, takes local properties and does not tell structs, classes,
; enums and actors apart. The analyzer does (declarations.ts).
(class_declaration
  name: (_) @name) @definition.class

(protocol_declaration
  name: (type_identifier) @name) @definition.interface

(typealias_declaration
  name: (type_identifier) @name) @definition.type

(associatedtype_declaration
  name: (type_identifier) @name) @definition.type

(macro_declaration
  (simple_identifier) @name) @definition.function

(function_declaration
  "func" @name) @definition.function

(protocol_function_declaration
  "func" @name) @definition.function

(init_declaration
  "init" @name) @definition.method

(subscript_declaration
  "subscript" @name) @definition.method

(property_declaration
  name: (pattern
    bound_identifier: (simple_identifier) @name)) @definition.property

; Names bound inside a tuple pattern, at any depth.
(pattern
  (pattern
    (simple_identifier) @name @definition.property))

(protocol_property_declaration
  name: (pattern
    bound_identifier: (simple_identifier) @name)) @definition.property
