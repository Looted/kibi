; Declarations from upstream tags.scm without its references and enum values,
; plus mixin application classes. The analyzer scopes them and drops locals and fields
; (declarations.ts).
(class_declaration
  name: (identifier) @name) @definition.class

(mixin_application_class
  .
  (identifier) @name) @definition.class

(mixin_declaration
  name: (identifier) @name) @definition.class

(enum_declaration
  name: (identifier) @name) @definition.type

(extension_declaration
  name: (identifier) @name) @definition.class

(extension_type_declaration
  name: (extension_type_name
    .
    (identifier) @name)) @definition.class

; `extension type Id._(int v)` and `class Q.named(int a)`
(extension_type_name
  (identifier)
  (identifier) @name) @definition.method

(primary_constructor
  name: (identifier) @name) @definition.method

(type_alias
  (type_identifier) @name) @definition.type

(function_signature
  name: (identifier) @name) @definition.function

(getter_signature
  name: (identifier) @name) @definition.method

(setter_signature
  name: (identifier) @name) @definition.method

(operator_signature
  "operator" @name) @definition.method

(constructor_signature
  name: (identifier) @name) @definition.method

(constant_constructor_signature
  (identifier) @name) @definition.method

(factory_constructor_signature
  (identifier) @name) @definition.method

(redirecting_factory_constructor_signature
  (identifier) @name) @definition.method

(static_final_declaration
  name: (identifier) @name) @definition.constant

(initialized_identifier
  name: (identifier) @name) @definition.property

(external_variable_declaration
  (identifier_list
    (identifier) @name) @definition.property)
