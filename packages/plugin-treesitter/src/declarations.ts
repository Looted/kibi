// Names, kinds and scopes for the languages whose query only finds candidate
// names: what a match declares depends on where it sits, which the query
// language cannot say. Declarations local to a function body are not reported.
import type { SourceSymbolKind } from "@getkibi/plugin-sdk";
import type { Node } from "web-tree-sitter";
import {
  ancestorsOf,
  namedChildren,
  normalizeTypeText,
  splitQualified,
} from "./syntax.js";

export interface Declaration {
  readonly name: string;
  readonly kind: SourceSymbolKind;
  readonly scopes: readonly string[];
  /** Last segment of the locator, when it must differ from the name. */
  readonly locatorName?: string;
  readonly signature?: string;
  /** The whole declaration, when the query captured only a part of it. */
  readonly node?: Node;
  /** Its node type, when the captured node does not say what declares it. */
  readonly nativeKind?: string;
  readonly nameNode?: Node;
}

type Reader = (node: Node, nameNode: Node) => Declaration | undefined;

/**
 * Whether a node sits in anything but the node types that declare members, as
 * any expression, block or function body does.
 */
function isLocal(node: Node, declaring: ReadonlySet<string>): boolean {
  return ancestorsOf(node).some((ancestor) => !declaring.has(ancestor.type));
}

function childrenOfType(node: Node, ...types: string[]): Node[] {
  return namedChildren(node).filter((child) => types.includes(child.type));
}

// Read once per parse: a file may hold thousands of declarations side by side,
// and each one asks about its siblings.
const siblingTypes = new WeakMap<object, Map<number, ReadonlySet<string>>>();

/** The names of the types declared in `parent`, which a term may share. */
function typeNamesIn(
  parent: Node,
  types: readonly string[],
): ReadonlySet<string> {
  let byParent = siblingTypes.get(parent.tree);
  if (byParent === undefined) {
    byParent = new Map();
    siblingTypes.set(parent.tree, byParent);
  }
  let names = byParent.get(parent.id);
  if (names === undefined) {
    names = new Set(
      childrenOfType(parent, ...types).map(
        // A Kotlin `typealias` names itself in the `type` field.
        (type) =>
          (type.childForFieldName("name") ?? type.childForFieldName("type"))
            ?.text ?? "",
      ),
    );
    byParent.set(parent.id, names);
  }
  return names;
}

function hasToken(node: Node, token: string): boolean {
  return node.children.some(
    (child) => !child?.isNamed && child?.type === token,
  );
}

/** `function` outside a type, `method` inside one. */
function callableKind(inType: boolean): SourceSymbolKind {
  return inType ? "method" : "function";
}

function memberKind(inType: boolean): SourceSymbolKind {
  return inType ? "property" : "variable";
}

const UNNAMING = ["annotation", "attribute", "line_comment", "block_comment"];

/** A type as written, without the annotations and comments among its words. */
function plainType(node: Node): string {
  let text = node.text;
  let from = node.endIndex;
  // Last first, so the places before each cut stay where they were.
  for (const item of node.descendantsOfType(UNNAMING).reverse()) {
    const cut = item as Node;
    if (cut.endIndex > from) continue;
    from = cut.startIndex;
    text = `${text.slice(0, from - node.startIndex)} ${text.slice(cut.endIndex - node.startIndex)}`;
  }
  return normalizeTypeText(text);
}

// Kotlin

const KOTLIN_TYPES = ["class_declaration", "type_alias"];

// What surrounds a Kotlin member. `ERROR` is judged by `readDeclaration`.
const KOTLIN_DECLARING = new Set([
  "source_file",
  "class_declaration",
  "class_body",
  "enum_class_body",
  "enum_entry",
  "object_declaration",
  "companion_object",
  "primary_constructor",
  "class_parameters",
  "ERROR",
]);

const KOTLIN_CONTAINERS = new Set([
  "class_declaration",
  "object_declaration",
  "companion_object",
  // `A { fun f() }` in an enum: each entry has members of its own.
  "enum_entry",
]);

function kotlinContainerName(node: Node): string {
  if (node.type === "enum_entry")
    return childrenOfType(node, "identifier")[0]?.text ?? "";
  return node.childForFieldName("name")?.text ?? "Companion";
}

function kotlinTypeScopes(node: Node): string[] {
  return ancestorsOf(node)
    .filter((ancestor) => KOTLIN_CONTAINERS.has(ancestor.type))
    .map(kotlinContainerName);
}

const kotlinPackages = new WeakMap<object, readonly string[]>();

function kotlinPackage(node: Node): readonly string[] {
  let segments = kotlinPackages.get(node.tree);
  if (segments === undefined) {
    const root = ancestorsOf(node)[0] as Node;
    segments = childrenOfType(root, "package_header").flatMap((header) =>
      splitQualified(namedChildren(header)[0]?.text ?? ""),
    );
    kotlinPackages.set(node.tree, segments);
  }
  return segments;
}

/** The type parameters, and the `where` clause that bounds them. */
function kotlinGenerics(node: Node): [string, string] {
  const [parameters] = childrenOfType(node, "type_parameters");
  const [constraints] = childrenOfType(node, "type_constraints");
  return [
    parameters ? plainType(parameters) : "",
    constraints ? ` ${plainType(constraints)}` : "",
  ];
}

/** The generics of a property, which may be all that sets two apart. */
function boundedKotlinGenerics(node: Node): string {
  const [parameters, constraints] = kotlinGenerics(node);
  return constraints !== "" || parameters.includes(":")
    ? `${parameters}${constraints}`
    : "";
}

/** `vararg` makes a parameter another type than the one written. */
function isVararg(parameter: Node): boolean {
  let before = parameter.previousNamedSibling;
  while (before?.type.endsWith("comment")) before = before.previousNamedSibling;
  return (
    before?.type === "parameter_modifiers" &&
    childrenOfType(before, "parameter_modifier").some(
      (modifier) => modifier.text === "vararg",
    )
  );
}

/** `<T:Bound>(Type,vararg Type) where ...`; a parameter ends with its type. */
function kotlinSignature(node: Node): string {
  const types = childrenOfType(node, "function_value_parameters")
    .flatMap((list) => childrenOfType(list, "parameter"))
    .map((parameter) => {
      const written = namedChildren(parameter).at(-1);
      const type = written ? plainType(written) : "";
      return isVararg(parameter) ? `vararg ${type}` : type;
    });
  const [parameters, constraints] = kotlinGenerics(node);
  return `${parameters}(${types.join(",")})${constraints}`;
}

/** The receiver of `fun Receiver.name()`: what stands before the dot. */
function kotlinReceiver(name: Node): Node | undefined {
  const before = (node: Node): Node | null => {
    let previous = node.previousSibling;
    while (previous?.type.endsWith("comment"))
      previous = previous.previousSibling;
    return previous;
  };
  const dot = before(name);
  return dot?.type === "." ? (before(dot) ?? undefined) : undefined;
}

const readKotlin: Reader = (node, nameNode) => {
  if (isLocal(node, KOTLIN_DECLARING)) return undefined;
  const types = kotlinTypeScopes(node);
  const scopes = [...kotlinPackage(node), ...types];
  const inType = types.length > 0;
  if (node.type === "companion_object") {
    const named = node.childForFieldName("name");
    return {
      name: kotlinContainerName(node),
      kind: "class",
      scopes,
      ...(named === null ? {} : { nameNode: named }),
    };
  }
  const name = nameNode.text;
  if (node.type === "class_declaration") {
    const isEnum = childrenOfType(node, "modifiers").some((modifiers) =>
      childrenOfType(modifiers, "class_modifier").some(
        (modifier) => modifier.text === "enum",
      ),
    );
    const kind = hasToken(node, "interface")
      ? "interface"
      : isEnum
        ? "enum"
        : "class";
    return { name, kind, scopes };
  }
  if (node.type === "object_declaration")
    return { name, kind: "class", scopes };
  if (node.type === "type_alias") return { name, kind: "type", scopes };
  if (node.type === "class_parameter")
    return { name, kind: "property", scopes };
  if (node.type === "secondary_constructor")
    return { name, kind: "method", scopes, signature: kotlinSignature(node) };
  if (node.type === "property_declaration") {
    // `val String.shout`: the receiver type is a child of the property itself.
    const receiver = childrenOfType(
      node,
      "user_type",
      "nullable_type",
      "parenthesized_type",
    )[0];
    // `val Name` beside `class Name`; `$` is the JVM's own marker for a term.
    const shared =
      receiver === undefined &&
      node.parent !== null &&
      typeNamesIn(node.parent, KOTLIN_TYPES).has(name);
    return {
      name,
      kind: memberKind(inType || receiver !== undefined),
      ...(shared ? { locatorName: `${name}$` } : {}),
      scopes:
        receiver === undefined
          ? scopes
          : [...scopes, `${boundedKotlinGenerics(node)}${plainType(receiver)}`],
    };
  }
  const receiver = kotlinReceiver(nameNode);
  return {
    name,
    kind: callableKind(inType),
    scopes: receiver ? [...scopes, plainType(receiver)] : scopes,
    signature: kotlinSignature(node),
  };
};

// Swift

// What surrounds a Swift member. `ERROR` is judged by `readDeclaration`.
const SWIFT_DECLARING = new Set([
  "source_file",
  "class_declaration",
  "class_body",
  "enum_class_body",
  "protocol_declaration",
  "protocol_body",
  "ERROR",
]);

const SWIFT_CONTAINERS = new Set(["class_declaration", "protocol_declaration"]);

function swiftTypeScopes(node: Node): string[] {
  return ancestorsOf(node)
    .filter((ancestor) => SWIFT_CONTAINERS.has(ancestor.type))
    .flatMap((ancestor) =>
      splitQualified(ancestor.childForFieldName("name")?.text ?? ""),
    );
}

/** The `where` clause of an extension, or "" without one. */
function swiftConstraint(node: Node): string {
  const extension =
    node.childForFieldName("declaration_kind")?.type === "extension";
  const constraints = extension
    ? childrenOfType(node, "type_constraints")[0]
    : undefined;
  return constraints ? ` ${normalizeTypeText(constraints.text)}` : "";
}

/**
 * `<T:Bound>(label:Type,...) async->Type where ...`: Swift overloads differ by
 * argument labels, bounds, `async` and the return type as well.
 */
function swiftSignature(node: Node): string {
  const parameters = childrenOfType(node, "parameter").map((parameter) => {
    // Without an argument label the parameter's name is the label.
    const label = (
      parameter.childForFieldName("external_name") ??
      childrenOfType(parameter, "simple_identifier")[0]
    )?.text;
    const colon = parameter.children.findIndex((child) => child?.type === ":");
    const type = parameter.children
      .slice(colon + 1)
      .map((child) => (child as Node).text)
      .join(" ");
    return `${label}:${normalizeTypeText(type)}`;
  });
  const [generics] = childrenOfType(node, "type_parameters");
  const [constraints] = childrenOfType(node, "type_constraints");
  const bounds = constraints ? ` ${plainType(constraints)}` : "";
  const list = generics ? plainType(generics) : "";
  const bounded = bounds !== "" || list.includes(":");
  const effect = hasToken(node, "async") ? " async" : "";
  const arrow = node.children.findIndex((child) => child?.type === "->");
  const after = node.children[arrow + 1];
  const result = arrow < 0 || !after ? "" : plainType(after);
  // A function that returns nothing may say so or not.
  const returns = ["", "Void", "()"].includes(result) ? "" : `->${result}`;
  return `${bounded ? list : ""}(${parameters.join(",")})${effect}${returns}${bounds}`;
}

/**
 * What a member's own header says beyond its name: a protocol requirement may
 * stand beside its default, and a `static` member beside an instance one.
 */
function swiftMarkers(node: Node): string {
  const words = childrenOfType(node, "modifiers").flatMap((modifiers) =>
    namedChildren(modifiers).map((modifier) => modifier.text),
  );
  const requirement = node.parent?.type === "protocol_body";
  const shared = words.includes("static") || words.includes("class");
  const fix = words.find((word) => word === "prefix" || word === "postfix");
  return [
    requirement ? "requirement " : "",
    shared ? "static " : "",
    fix ? `${fix} ` : "",
  ].join("");
}

/** `extension Type`, with its conformances and `where` clause. */
function swiftExtensionHeader(node: Node): string {
  const conformances = childrenOfType(node, "inheritance_specifier").map(
    (item) => normalizeTypeText(item.text),
  );
  const type = node.childForFieldName("name")?.text ?? "";
  const list = conformances.length === 0 ? "" : `:${conformances.join(",")}`;
  return `extension ${normalizeTypeText(type)}${list}${swiftConstraint(node)}`;
}

const swiftOrdinals = new WeakMap<object, ReadonlyMap<number, number>>();

/**
 * Where an extension stands among those of the file with the same header: a
 * file may well hold several `extension Array` blocks.
 */
function swiftExtensionOrdinal(node: Node): number {
  let ordinals = swiftOrdinals.get(node.tree);
  if (ordinals === undefined) {
    const root = ancestorsOf(node)[0] as Node;
    const seen = new Map<string, number>();
    ordinals = new Map(
      root
        .descendantsOfType("class_declaration")
        .filter(
          (item) =>
            item?.childForFieldName("declaration_kind")?.type === "extension",
        )
        .map((item) => {
          const header = swiftExtensionHeader(item as Node);
          const ordinal = (seen.get(header) ?? 0) + 1;
          seen.set(header, ordinal);
          return [(item as Node).id, ordinal];
        }),
    );
    swiftOrdinals.set(node.tree, ordinals);
  }
  return ordinals.get(node.id) ?? 1;
}

/** The `let` or `var` whose pattern binds `name`, as `c` in `let (a, (b, c))`. */
function swiftPatternOwner(name: Node): Node | undefined {
  let parent = name.parent;
  while (parent?.type === "pattern") parent = parent.parent;
  return parent?.type === "property_declaration" ? parent : undefined;
}

function withSwiftMarkers<T extends { name: string; locatorName?: string }>(
  node: Node,
  member: T,
): T {
  const markers = swiftMarkers(node);
  return markers === ""
    ? member
    : {
        ...member,
        locatorName: `${markers}${member.locatorName ?? member.name}`,
      };
}

/**
 * Members of a constrained extension keep the type's scope, and carry its
 * `where` clause: two such extensions may each declare a member of one name.
 */
const readSwift: Reader = (captured, nameNode) => {
  // A name nested in a tuple pattern is captured by itself.
  const node =
    captured.type === "simple_identifier"
      ? swiftPatternOwner(captured)
      : captured;
  if (node === undefined || isLocal(node, SWIFT_DECLARING)) return undefined;
  const member = readSwiftMember(node, nameNode);
  if (member === undefined) return undefined;
  const marked = withSwiftMarkers(node, member);
  const declaration =
    node === captured ? marked : { ...marked, node, nativeKind: node.type };
  const constraint = ancestorsOf(node).map(swiftConstraint).join("");
  if (constraint === "") return declaration;
  return declaration.signature === undefined
    ? {
        ...declaration,
        locatorName: `${declaration.locatorName ?? declaration.name}${constraint}`,
      }
    : { ...declaration, signature: `${declaration.signature}${constraint}` };
};

const readSwiftMember: Reader = (node, nameNode) => {
  const scopes = swiftTypeScopes(node);
  const inType = scopes.length > 0;
  switch (node.type) {
    case "class_declaration": {
      const declarationKind = node.childForFieldName("declaration_kind")?.type;
      const segments = splitQualified(nameNode.text);
      const name = segments.at(-1) ?? "";
      if (declarationKind === "extension") {
        // An extension declares no new type: its locator must not collide with
        // the type it extends, and its header tells extensions apart.
        const header = swiftExtensionHeader(node);
        const ordinal = swiftExtensionOrdinal(node);
        return {
          name,
          kind: "class",
          scopes,
          locatorName: ordinal === 1 ? header : `${header}#${ordinal}`,
        };
      }
      return {
        name,
        kind: declarationKind === "enum" ? "enum" : "class",
        scopes: [...scopes, ...segments.slice(0, -1)],
      };
    }
    case "protocol_declaration":
      return { name: nameNode.text, kind: "interface", scopes };
    case "typealias_declaration":
    case "associatedtype_declaration":
      return { name: nameNode.text, kind: "type", scopes };
    case "property_declaration":
    case "protocol_property_declaration":
      return { name: nameNode.text, kind: memberKind(inType), scopes };
    case "macro_declaration":
      return {
        name: nameNode.text,
        kind: "function",
        scopes,
        signature: swiftSignature(node),
      };
    case "init_declaration":
    case "subscript_declaration":
      return {
        name: nameNode.text,
        kind: "method",
        scopes,
        signature: swiftSignature(node),
      };
    default: {
      // `func` is the capture; the name, or operator token, is a field.
      const name = node.childForFieldName("name");
      if (name === null) return undefined;
      return {
        name: name.text,
        kind: callableKind(inType),
        scopes,
        nameNode: name,
        signature: swiftSignature(node),
      };
    }
  }
};

// Dart

// Dart states a local declaration only inside a block.
const DART_WRAPPERS = new Set([
  "method_signature",
  "method_declaration",
  "function_declaration",
  "getter_declaration",
  "setter_declaration",
  "external_function_declaration",
  "external_getter_declaration",
  "external_setter_declaration",
  "declaration",
]);

/**
 * The type an unnamed extension extends, with its type parameters where they
 * have bounds, which may be all that sets two such extensions apart.
 */
function extendedType(extension: Node): string {
  const type = normalizeTypeText(
    extension.childForFieldName("class")?.text ?? "",
  );
  const parameters = childrenOfType(extension, "type_parameters")[0];
  const bounded =
    parameters !== undefined &&
    childrenOfType(parameters, "type_parameter").some(
      (parameter) => parameter.childForFieldName("bound") !== null,
    );
  return bounded ? `${normalizeTypeText(parameters.text)}${type}` : type;
}

/**
 * The name a Dart type gives its members. An unnamed extension has none, so
 * its members go under the type it extends, type arguments included:
 * `List<int>` and `List<String>` may each declare a `sum`.
 */
function dartTypeName(node: Node): string | undefined {
  switch (node.type) {
    // A mixin application (`class A = B with C;`) has no body to scope.
    case "class_declaration":
    case "mixin_declaration":
    case "enum_declaration":
      return node.childForFieldName("name")?.text;
    // `Box<T>` and `Id._` name the types `Box` and `Id`.
    case "extension_type_declaration":
      return node.childForFieldName("name")?.namedChild(0)?.text ?? "";
    case "extension_declaration":
      return node.childForFieldName("name")?.text ?? extendedType(node);
    default:
      return undefined;
  }
}

const readDart: Reader = (node, nameNode) => {
  if (ancestorsOf(node).some((ancestor) => ancestor.type === "block"))
    return undefined;
  const scopes = ancestorsOf(node).flatMap((ancestor) => {
    const name = dartTypeName(ancestor);
    return name === undefined ? [] : [name];
  });
  const inType = scopes.length > 0;
  let whole = node;
  while (whole.parent !== null && DART_WRAPPERS.has(whole.parent.type))
    whole = whole.parent;
  const name = nameNode.text;
  switch (node.type) {
    case "class_declaration":
    case "mixin_application_class":
    case "mixin_declaration":
    case "extension_declaration":
      return { name, kind: "class", scopes };
    case "extension_type_declaration":
      return { name, kind: "class", scopes };
    case "enum_declaration":
      return { name, kind: "enum", scopes };
    case "type_alias":
      return { name, kind: "type", scopes };
    case "static_final_declaration":
    case "initialized_identifier":
    case "identifier_list":
      // Fields of a type are not reported; top-level variables are.
      return inType ? undefined : { name, kind: "variable", scopes };
    case "getter_signature":
      return { name, kind: "accessor", scopes, node: whole };
    case "setter_signature":
      // Dart's own name for a setter, so it never collides with its getter.
      return {
        name,
        kind: "accessor",
        scopes,
        node: whole,
        locatorName: `${name}=`,
      };
    case "operator_signature": {
      const operator = node.childForFieldName("operator");
      if (operator === null) return undefined;
      // Dart's own name for the minus that takes no operand.
      const unary =
        operator.text === "-" &&
        node.childForFieldName("parameters")?.namedChildCount === 0;
      return {
        name: operator.text,
        kind: "method",
        scopes,
        node: whole,
        nameNode: operator,
        locatorName: unary ? "unary-" : `operator${operator.text}`,
      };
    }
    // `class Q.named(...)` and `extension type Id._(...)` declare a
    // constructor in the type's own header.
    case "primary_constructor":
    case "extension_type_name":
      return {
        name,
        kind: "method",
        scopes,
        locatorName: `${scopes.at(-1) ?? ""}.${name}`,
      };
    case "function_signature":
      return { name, kind: callableKind(inType), scopes, node: whole };
    default: {
      // `User.named(...)`: the last identifier names the constructor. It is
      // located as `User.User.named`, beside the unnamed `User.User`, so it
      // never collides with a member of the same name.
      const identifiers = childrenOfType(node, "identifier");
      const last = identifiers.at(-1);
      if (last === undefined) return undefined;
      return {
        name: last.text,
        kind: "method",
        scopes,
        node: whole,
        nameNode: last,
        ...(identifiers.length > 1
          ? { locatorName: `${identifiers[0]?.text}.${last.text}` }
          : {}),
      };
    }
  }
};

// Scala

// A Scala declaration is a member only when everything around it declares:
// any expression (a block, a `case`, `if`, `new`, a lambda) makes it local.
const SCALA_DECLARING = new Set([
  "compilation_unit",
  "package_clause",
  "package_object",
  "class_definition",
  "object_definition",
  "trait_definition",
  "enum_definition",
  "given_definition",
  "extension_definition",
  "template_body",
  "with_template_body",
  "enum_body",
  "enum_case_definitions",
  "full_enum_case",
  "class_parameters",
  // A syntax error is judged by `readDeclaration`.
  "ERROR",
]);

const SCALA_CONTAINERS = new Set([
  "class_definition",
  "object_definition",
  "trait_definition",
  "enum_definition",
  "package_object",
  "given_definition",
  "full_enum_case",
]);

const SCALA_TYPES = [
  "class_definition",
  "trait_definition",
  "enum_definition",
  // `opaque type Id` is usually paired with `object Id`.
  "type_definition",
];

const SCALA_PATTERNS = new Set([
  "tuple_pattern",
  "case_class_pattern",
  "infix_pattern",
  "capture_pattern",
  "typed_pattern",
  "named_pattern",
  "named_tuple_pattern",
  "repeat_pattern",
]);

interface PackageClause {
  readonly startIndex: number;
  readonly segments: readonly string[];
}

// Read once per parse: a file may hold thousands of declarations side by side,
// and each one asks about its siblings.
const fileClauses = new WeakMap<object, readonly PackageClause[]>();

function clauseSegments(clause: Node): string[] {
  return splitQualified(clause.childForFieldName("name")?.text ?? "");
}

/** The `package a` lines without a body, which cover what follows them. */
function scalaFileClauses(root: Node): readonly PackageClause[] {
  let clauses = fileClauses.get(root.tree);
  if (clauses === undefined) {
    clauses = childrenOfType(root, "package_clause")
      .filter((clause) => clause.childForFieldName("body") === null)
      .map((clause) => ({
        startIndex: clause.startIndex,
        segments: clauseSegments(clause),
      }));
    fileClauses.set(root.tree, clauses);
  }
  return clauses;
}

function scalaPackage(node: Node): string[] {
  const chain = ancestorsOf(node);
  return [
    ...scalaFileClauses(chain[0] as Node)
      .filter((clause) => clause.startIndex <= node.startIndex)
      .flatMap((clause) => clause.segments),
    ...chain
      .filter((ancestor) => ancestor.type === "package_clause")
      .flatMap(clauseSegments),
  ];
}

/**
 * A term may share the name of a type beside it, as a companion object does;
 * `$` is the JVM's own marker for it.
 */
function termLocator(node: Node, name: string): string | undefined {
  return node.parent !== null && typeNamesIn(node.parent, SCALA_TYPES).has(name)
    ? `${name}$`
    : undefined;
}

/** A `given` without a name is told apart by the type it provides. */
function scalaContainerName(node: Node): string | undefined {
  const name = node.childForFieldName("name")?.text;
  if (name !== undefined) {
    const term = ["object_definition", "given_definition"].includes(node.type);
    return (term ? termLocator(node, name) : undefined) ?? name;
  }
  const provided = node.childForFieldName("return_type");
  return node.type === "given_definition" && provided !== null
    ? `given ${normalizeTypeText(provided.text)}`
    : undefined;
}

/**
 * The type an `extension` adds to: its one parameter list without `using`.
 * Type parameters with bounds come with it, as they may be all that sets two
 * extensions apart.
 */
function extensionReceiver(extension: Node): string | undefined {
  const receiver = childrenOfType(extension, "parameters").find(
    (list) => !hasToken(list, "using"),
  );
  const type =
    receiver &&
    childrenOfType(receiver, "parameter")[0]?.childForFieldName("type");
  if (!type) return undefined;
  const parameters = childrenOfType(extension, "type_parameters")[0];
  const bounded =
    parameters !== undefined &&
    parameters.descendantsOfType([
      "upper_bound",
      "lower_bound",
      "context_bound",
      "view_bound",
    ]).length > 0;
  const bounds = bounded ? normalizeTypeText(parameters.text) : "";
  return `${bounds}${normalizeTypeText(type.text)}`;
}

/** The `val` or `var` whose pattern binds `name`, as `h` in `val h :: t = l`. */
function patternOwner(name: Node): Node | undefined {
  // A capitalized or backquoted name in a pattern refers to a value.
  if (!/^[\p{Ll}_$]/u.test(name.text)) return undefined;
  // `Person(age = a)` binds `a`, not the field it names.
  if (
    name.parent?.type === "named_pattern" &&
    name.parent.namedChild(0)?.id === name.id
  )
    return undefined;
  let pattern = name;
  let owner = name.parent;
  while (owner !== null && SCALA_PATTERNS.has(owner.type)) {
    pattern = owner;
    owner = owner.parent;
  }
  const defines =
    owner?.type === "val_definition" || owner?.type === "var_definition";
  return defines && owner?.childForFieldName("pattern")?.id === pattern.id
    ? owner
    : undefined;
}

/** A case class's first parameter list and every `val` or `var` are members. */
function isMemberParameter(parameter: Node): boolean {
  if (hasToken(parameter, "val") || hasToken(parameter, "var")) return true;
  const list = parameter.parent;
  const owner = list?.parent;
  return (
    !!owner &&
    (owner.type === "full_enum_case" || hasToken(owner, "case")) &&
    childrenOfType(owner, "class_parameters")[0]?.id === list?.id
  );
}

function scalaSignature(node: Node): string | undefined {
  const lists = childrenOfType(node, "parameters");
  if (lists.length === 0) return undefined;
  return lists
    .map(
      (list) =>
        `(${childrenOfType(list, "parameter")
          .map((parameter) =>
            normalizeTypeText(parameter.childForFieldName("type")?.text ?? ""),
          )
          .join(",")})`,
    )
    .join("");
}

const readScala: Reader = (captured, nameNode) => {
  // A name inside a pattern is captured by itself; its `val` declares it.
  const node =
    captured.type === "identifier" ? patternOwner(captured) : captured;
  if (node === undefined) return undefined;
  if (isLocal(node, SCALA_DECLARING)) return undefined;
  const ancestors = ancestorsOf(node);
  const types: string[] = [];
  let extension = false;
  for (const ancestor of ancestors) {
    if (ancestor.type === "extension_definition") {
      const receiver = extensionReceiver(ancestor);
      if (receiver === undefined) return undefined;
      extension = true;
      types.push(receiver);
      continue;
    }
    if (!SCALA_CONTAINERS.has(ancestor.type)) continue;
    const name = scalaContainerName(ancestor);
    if (name !== undefined) types.push(name);
  }
  const scopes = [...scalaPackage(node), ...types];
  const inType = types.length > 0;
  const name = nameNode.text;
  const locatorName = termLocator(node, name);
  const term = locatorName === undefined ? {} : { locatorName };
  switch (node.type) {
    case "class_definition":
    case "package_object":
    case "full_enum_case":
      return { name, kind: "class", scopes };
    case "object_definition":
      return { name, kind: "class", scopes, ...term };
    case "trait_definition":
      return { name, kind: "interface", scopes };
    case "enum_definition":
      return { name, kind: "enum", scopes };
    case "type_definition":
      return { name, kind: "type", scopes };
    case "class_parameter":
      return isMemberParameter(node)
        ? { name, kind: "property", scopes }
        : undefined;
    case "function_definition":
    case "function_declaration": {
      const signature = scalaSignature(node);
      return {
        name,
        kind: callableKind(inType || extension),
        scopes,
        ...term,
        ...(signature === undefined ? {} : { signature }),
      };
    }
    default:
      return {
        name,
        kind: memberKind(inType),
        scopes,
        ...term,
        node,
        nativeKind: node.type,
      };
  }
};

const READERS = {
  kotlin: readKotlin,
  swift: readSwift,
  dart: readDart,
  scala: readScala,
} satisfies Record<string, Reader>;

export type DeclarationLanguage = keyof typeof READERS;

export function isDeclarationLanguage(
  language: string,
): language is DeclarationLanguage {
  return Object.hasOwn(READERS, language);
}

export function readDeclaration(
  language: DeclarationLanguage,
  node: Node,
  nameNode: Node,
): Declaration | undefined {
  // Error recovery can drop a container from around its members, which would
  // name them as something else. Under an error node only a declaration that
  // starts its line in column 0 is surely no one's member; the syntax error
  // already reports the gap.
  if (
    node.startPosition.column > 0 &&
    ancestorsOf(node).some((ancestor) => ancestor.type === "ERROR")
  )
    return undefined;
  const declaration = READERS[language](node, nameNode);
  // A container whose name the parser had to invent has none to scope by.
  return declaration?.scopes.includes("") ? undefined : declaration;
}
