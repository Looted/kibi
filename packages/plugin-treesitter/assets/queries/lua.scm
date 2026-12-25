; Declarations from upstream tags.scm without its references, plus `name =
; function` assignments. The analyzer qualifies names by their table and drops
; locals of a function body (declarations.ts).
(function_declaration
  name: (_) @name) @definition.function

(assignment_statement
  (variable_list
    name: (_) @name)) @definition.function

(field
  name: (_) @name
  value: (function_definition)) @definition.function

; `rawset(M, "name", function ... end)`; the reader takes the name from the
; arguments.
(function_call
  name: (identifier) @name
  (#eq? @name "rawset")) @definition.function
