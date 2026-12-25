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

function isLocal(node: Node, localTypes: ReadonlySet<string>): boolean {
  return ancestorsOf(node).some((ancestor) => localTypes.has(ancestor.type));
}

function childrenOfType(node: Node, ...types: string[]): Node[] {
  return namedChildren(node).filter((child) => types.includes(child.type));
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

// Dart

// Dart states a local declaration only inside a block.
const DART_LOCAL = new Set(["block"]);

/** Wrappers that carry a signature's body, annotations and modifiers. */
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
  if (isLocal(node, DART_LOCAL)) return undefined;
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

const SCALA_PATTERNS = new Set([
  "tuple_pattern",
  "case_class_pattern",
  "infix_pattern",
  "capture_pattern",
  "typed_pattern",
  "named_pattern",
  "repeat_pattern",
]);

interface PackageClause {
  readonly startIndex: number;
  readonly segments: readonly string[];
}

// Read once per parse: a file may hold thousands of declarations side by side,
// and each one asks about its siblings.
const fileClauses = new WeakMap<object, readonly PackageClause[]>();
const siblingTypes = new WeakMap<object, Map<number, ReadonlySet<string>>>();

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

/** The names of the types declared in `parent`, which an object may accompany. */
function typeNamesIn(parent: Node): ReadonlySet<string> {
  let byParent = siblingTypes.get(parent.tree);
  if (byParent === undefined) {
    byParent = new Map();
    siblingTypes.set(parent.tree, byParent);
  }
  let names = byParent.get(parent.id);
  if (names === undefined) {
    names = new Set(
      childrenOfType(
        parent,
        "class_definition",
        "trait_definition",
        "enum_definition",
        // `opaque type Id` is usually paired with `object Id`.
        "type_definition",
      ).map((type) => type.childForFieldName("name")?.text as string),
    );
    byParent.set(parent.id, names);
  }
  return names;
}

/**
 * A term may share the name of a type beside it, as a companion object does;
 * `$` is the JVM's own marker for it.
 */
function termLocator(node: Node, name: string): string | undefined {
  return node.parent !== null && typeNamesIn(node.parent).has(name)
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
  const ancestors = ancestorsOf(node);
  if (ancestors.some((ancestor) => !SCALA_DECLARING.has(ancestor.type)))
    return undefined;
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
