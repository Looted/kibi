; Script and inner classes. `class_name` names the class the script file is.
(class_name_statement
  name: (name) @name) @definition.class

(class_definition
  name: (name) @name) @definition.class

; Functions; the analyzer reads a function inside `class` as a method.
(function_definition
  name: (name) @name) @definition.function

; The grammar gives a script's own `_init` a node of its own, with no name field.
(constructor_definition
  "_init" @name) @definition.function

(signal_statement
  name: (name) @name) @definition.property

(enum_definition
  name: (name) @name) @definition.type

; Constants of the script and of its classes, not locals of a function body.
(source
  (const_statement
    name: (name) @name) @definition.constant)

(class_body
  (const_statement
    name: (name) @name) @definition.constant)
