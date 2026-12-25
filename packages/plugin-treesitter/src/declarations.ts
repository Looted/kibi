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

const DART_LOCAL = new Set([
  "function_body",
  "block",
  "function_expression",
  "formal_parameter_list",
]);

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
    case "extension_type_declaration":
      return node.childForFieldName("name")?.text;
    case "extension_declaration":
      return (
        node.childForFieldName("name")?.text ??
        normalizeTypeText((node.childForFieldName("class") as Node).text)
      );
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
      const operator = node.childForFieldName("operator") as Node;
      return {
        name: operator.text,
        kind: "method",
        scopes,
        node: whole,
        nameNode: operator,
        locatorName: `operator${operator.text}`,
      };
    }
    case "function_signature":
      return { name, kind: callableKind(inType), scopes, node: whole };
    default: {
      // `User.named(...)`: the last identifier names the constructor.
      const last = childrenOfType(node, "identifier").at(-1) as Node;
      return {
        name: last.text,
        kind: "method",
        scopes,
        node: whole,
        nameNode: last,
      };
    }
  }
};

// Scala

const SCALA_LOCAL = new Set([
  "function_definition",
  "val_definition",
  "var_definition",
  "block",
  "indented_block",
  "instance_expression",
  "call_expression",
  "lambda_expression",
  // `{ def close(): Unit }` as a type declares nothing of the file's own.
  "refinement",
]);

const SCALA_CONTAINERS = new Set([
  "class_definition",
  "object_definition",
  "trait_definition",
  "enum_definition",
  "package_object",
  "given_definition",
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
  return splitQualified((clause.childForFieldName("name") as Node).text);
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

/** A companion object shares its type's name; `$` is the JVM's own marker. */
function isCompanionObject(node: Node): boolean {
  return (
    node.type === "object_definition" &&
    node.parent !== null &&
    typeNamesIn(node.parent).has(node.childForFieldName("name")?.text as string)
  );
}

/** A `given` without a name is told apart by the type it provides. */
function scalaContainerName(node: Node): string | undefined {
  const name = node.childForFieldName("name")?.text;
  if (name !== undefined) return isCompanionObject(node) ? `${name}$` : name;
  const provided = node.childForFieldName("return_type");
  return node.type === "given_definition" && provided !== null
    ? `given ${normalizeTypeText(provided.text)}`
    : undefined;
}

function scalaSignature(node: Node): string | undefined {
  const lists = childrenOfType(node, "parameters");
  if (lists.length === 0) return undefined;
  return lists
    .map(
      (list) =>
        `(${childrenOfType(list, "parameter")
          // A `def` parameter always states its type.
          .map((parameter) =>
            normalizeTypeText(
              (parameter.childForFieldName("type") as Node).text,
            ),
          )
          .join(",")})`,
    )
    .join("");
}

const readScala: Reader = (node, nameNode) => {
  if (isLocal(node, SCALA_LOCAL)) return undefined;
  const ancestors = ancestorsOf(node);
  const types: string[] = [];
  let extension = false;
  for (const ancestor of ancestors) {
    if (ancestor.type === "extension_definition") {
      extension = true;
      const receiver = childrenOfType(ancestor, "parameters")[0] as Node;
      const parameter = childrenOfType(receiver, "parameter")[0] as Node;
      types.push(
        normalizeTypeText((parameter.childForFieldName("type") as Node).text),
      );
      continue;
    }
    if (!SCALA_CONTAINERS.has(ancestor.type)) continue;
    const name = scalaContainerName(ancestor);
    if (name !== undefined) types.push(name);
  }
  const scopes = [...scalaPackage(node), ...types];
  const inType = types.length > 0;
  const name = nameNode.text;
  switch (node.type) {
    case "class_definition":
    case "package_object":
      return { name, kind: "class", scopes };
    case "object_definition":
      return {
        name,
        kind: "class",
        scopes,
        ...(isCompanionObject(node) ? { locatorName: `${name}$` } : {}),
      };
    case "trait_definition":
      return { name, kind: "interface", scopes };
    case "enum_definition":
      return { name, kind: "enum", scopes };
    case "type_definition":
      return { name, kind: "type", scopes };
    case "class_parameter": {
      const owner = node.parent?.parent as Node;
      // Only case-class parameters and `val`/`var` ones are members.
      const member =
        hasToken(node, "val") ||
        hasToken(node, "var") ||
        hasToken(owner, "case");
      return member ? { name, kind: "property", scopes } : undefined;
    }
    case "function_definition":
    case "function_declaration": {
      const signature = scalaSignature(node);
      return {
        name,
        kind: callableKind(inType || extension),
        scopes,
        ...(signature === undefined ? {} : { signature }),
      };
    }
    default:
      return { name, kind: memberKind(inType), scopes };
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
