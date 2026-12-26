; Kibi-authored declaration query; the upstream package ships no tags.scm.
; The analyzer keeps the constants that declare types, names containers and
; drops locals (declarations.ts). Only the first identifier is the name; a comment
; may stand before it.
(function_declaration
  name: (identifier) @name) @definition.function

(variable_declaration
  (identifier) @name) @definition.type

(test_declaration
  [(string) (identifier)] @name) @definition.function
