; Kibi-authored declaration query; the upstream package ships no tags.scm.
; The analyzer qualifies members and drops nested functions (declarations.ts), which also takes the first name of a class or enum: the rest
; are its bases, and comments may stand before any of them.
(function_statement
  (function_name) @name) @definition.function

(class_statement
  (simple_name) @name) @definition.class

(class_property_definition
  (variable) @name) @definition.property

(class_method_definition
  (simple_name) @name) @definition.method

(enum_statement
  (simple_name) @name) @definition.type
