; Kibi-authored declaration query; the upstream package ships no tags.scm.
; The analyzer decides kind and scope and drops locals (declarations.ts).
(class_declaration
  name: (identifier) @name) @definition.class

(object_declaration
  name: (identifier) @name) @definition.class

(companion_object
  "companion" @name) @definition.class

(type_alias
  type: (identifier) @name) @definition.type

(function_declaration
  name: (identifier) @name) @definition.function

(secondary_constructor
  "constructor" @name) @definition.method

(property_declaration
  (variable_declaration
    . (identifier) @name)) @definition.property

(property_declaration
  (multi_variable_declaration
    (variable_declaration
      . (identifier) @name))) @definition.property

; A comment may stand before the name; a default value can be an identifier too.
(class_parameter
  ["val" "var"]
  (identifier) @name) @definition.property
