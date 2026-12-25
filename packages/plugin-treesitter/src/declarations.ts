// Names, kinds and scopes for the languages whose query only finds candidate
// names: what a match declares depends on where it sits, which the query
// language cannot say. Declarations local to a function body are not reported.
import type { SourceSymbolKind } from "@getkibi/plugin-sdk";
import type { Node } from "web-tree-sitter";
import {
  type Omission,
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

/** Whether a node sits in anything but the node types that declare members, as
 *  any expression, block or function body does. */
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

const UNNAMING = [
  ...["annotation", "attribute"],
  ...["comment", "multiline_comment", "line_comment", "block_comment"],
];

/** The named children that are code: a reader picks some of them by place. */
function codeChildren(node: Node): Node[] {
  return namedChildren(node, "code");
}

/** A dotted name, which comments and line breaks may have been written into. */
function pathText(node: Node): string {
  return normalizeTypeText(node).replace(/\s*\.\s*/g, ".");
}

/** A type as written, without the annotations and comments among its words. */
function plainType(node: Node): string {
  return normalizeTypeText(node, UNNAMING);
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
      splitQualified(pathText(codeChildren(header)[0] ?? header)),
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
      const written = codeChildren(parameter).at(-1);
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
  // The first identifier of a parameter is its name.
  if (node.type === "class_parameter")
    return childrenOfType(node, "identifier")[0]?.id === nameNode.id
      ? { name, kind: "property", scopes }
      : undefined;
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
    .flatMap((ancestor) => {
      const name = ancestor.childForFieldName("name");
      return name ? splitQualified(pathText(name)) : [];
    });
}

/** The `where` clause of an extension, or "" without one. */
function swiftConstraint(node: Node): string {
  const extension =
    node.childForFieldName("declaration_kind")?.type === "extension";
  const constraints = extension
    ? childrenOfType(node, "type_constraints")[0]
    : undefined;
  return constraints ? ` ${normalizeTypeText(constraints)}` : "";
}

/** `<T:Bound>(label:Type,...) async->Type where ...`: Swift overloads differ by
 *  argument labels, bounds, `async` and the return type as well. */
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
      .map((child) => normalizeTypeText(child as Node))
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
  const after = node.children
    .slice(arrow + 1)
    .find((child) => child && !child.type.endsWith("comment"));
  const result = arrow < 0 || !after ? "" : plainType(after);
  // A function that returns nothing may say so or not.
  const returns = ["", "Void", "()"].includes(result) ? "" : `->${result}`;
  return `${bounded ? list : ""}(${parameters.join(",")})${effect}${returns}${bounds}`;
}

/** What a member's own header says beyond its name: a protocol requirement may
 *  stand beside its default, and a `static` member beside an instance one. */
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
    (item) => normalizeTypeText(item),
  );
  const written = node.childForFieldName("name");
  const type = written ? normalizeTypeText(written) : "";
  const list = conformances.length === 0 ? "" : `:${conformances.join(",")}`;
  return `extension ${type}${list}${swiftConstraint(node)}`;
}

const swiftOrdinals = new WeakMap<object, ReadonlyMap<number, number>>();

/** Where an extension stands among those of the file with the same header: a
 *  file may well hold several `extension Array` blocks. */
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

/** Members of a constrained extension keep the type's scope, and carry its
 *  `where` clause: two such extensions may each declare a member of one name. */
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
      const segments = splitQualified(pathText(nameNode));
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
  const written = extension.childForFieldName("class");
  const type = written ? normalizeTypeText(written) : "";
  const parameters = childrenOfType(extension, "type_parameters")[0];
  const bounded =
    parameters !== undefined &&
    childrenOfType(parameters, "type_parameter").some(
      (parameter) => parameter.childForFieldName("bound") !== null,
    );
  return bounded ? `${normalizeTypeText(parameters)}${type}` : type;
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
    case "extension_type_declaration": {
      const written = node.childForFieldName("name");
      return written ? (codeChildren(written)[0]?.text ?? "") : "";
    }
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
        codeChildren(node.childForFieldName("parameters") ?? node).length === 0;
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

// Lua

/** Lua writes attributes as well as comments among names and values. */
function luaChildren(node: Node): Node[] {
  return codeChildren(node).filter((child) => child.type !== "attribute");
}

/** Where a table or a value is stored: the names down to it. A `computed`
 *  step is only known at run time, so nothing below it can be named. */
interface LuaPath {
  readonly scopes: readonly string[];
  readonly computed: boolean;
}

/**
 * The node naming a key: a name, or the content of a written string. `null`
 * for a key that is computed, undefined for one that names nothing, such as
 * a number or the empty string.
 */
function luaKey(key: Node, bracketed: boolean): Node | null | undefined {
  if (!bracketed) return key;
  if (key.type === "string") return childrenOfType(key, "string_content")[0];
  return key.type === "number" ? undefined : null;
}

/** The path of an assignment target; `name` is the node of its last step. */
function luaTargetPath(target: Node): (LuaPath & { name: Node }) | undefined {
  if (target.type === "identifier")
    return { name: target, scopes: [], computed: false };
  if (
    target.type !== "dot_index_expression" &&
    target.type !== "method_index_expression" &&
    target.type !== "bracket_index_expression"
  )
    return undefined;
  const [table, field] = luaChildren(target) as [Node, Node];
  const prefix = luaTargetPath(table);
  const key = luaKey(field, target.type === "bracket_index_expression");
  if (prefix === undefined || key === undefined) return undefined;
  return {
    name: key ?? field,
    scopes: [...prefix.scopes, prefix.name.text],
    computed: prefix.computed || key === null,
  };
}

/** `Class`, `class`, `defineclass`, `Base:extend` and their like. */
const LUA_CLASS_MAKER = /^\p{Lu}|[Cc][Ll][Aa][Ss][Ss]|^(extends?|derive)$/u;

/** The name a call is made by, when it is a plain one. */
function luaCalledName(call: Node): string | undefined {
  return call.childForFieldName("name")?.text;
}

function luaArguments(call: Node): Node[] {
  const list = call.childForFieldName("arguments");
  return list === null ? [] : luaChildren(list);
}

/** `path.key`, as `rawset(path, key, ...)` stores it. */
function luaRawsetPath(call: Node): LuaPath | undefined {
  const [table, key] = luaArguments(call);
  const prefix = table && luaTargetPath(table);
  const named = key && luaKey(key, true);
  if (prefix === undefined || named === undefined) return undefined;
  return {
    scopes: [...prefix.scopes, prefix.name.text, (named ?? key)?.text ?? ""],
    computed: prefix.computed || named === null,
  };
}

/**
 * Where the value of a table constructor is stored. A table reaches its name
 * directly, through `or` and parentheses, as the table `setmetatable` returns,
 * or as the only argument of a call assigned to a name, such as
 * `local C = class({...})`. `return` gives it the module's own, empty path.
 */
function luaTablePath(table: Node): LuaPath | undefined {
  const holder = table.parent as Node;
  if (
    holder.type === "parenthesized_expression" ||
    (holder.type === "binary_expression" &&
      holder.children.some((child) => child?.type === "or"))
  )
    return luaTablePath(holder);
  if (holder.type === "field") {
    // A positional entry of a list has no key to name it by.
    const key = holder.childForFieldName("name");
    const named =
      key === null ? undefined : luaKey(key, holder.child(0)?.type === "[");
    const outer =
      named === undefined ? undefined : luaTablePath(holder.parent as Node);
    if (outer === undefined || named === undefined) return undefined;
    return {
      scopes: [...outer.scopes, (named ?? key)?.text ?? ""],
      computed: outer.computed || named === null,
    };
  }
  if (holder.type === "arguments") {
    const call = holder.parent as Node;
    const values = luaChildren(holder);
    const position = values.findIndex((value) => value.id === table.id);
    const called = luaCalledName(call);
    if (called === "setmetatable" && position === 0) return luaTablePath(call);
    if (called === "rawset" && position === 2) return luaRawsetPath(call);
    // Assigned to a name, or returned as the module's own table.
    const assigned =
      call.parent?.type === "expression_list" &&
      ["assignment_statement", "return_statement"].includes(
        call.parent.parent?.type ?? "",
      );
    const maker = LUA_CLASS_MAKER.test(called?.split(/[.:]/).at(-1) ?? "");
    return values.length === 1 && assigned && maker
      ? luaTablePath(call)
      : undefined;
  }
  if (holder.type !== "expression_list") return undefined;
  const statement = holder.parent as Node;
  // `return { ... }` is the module's own table.
  if (statement.type === "return_statement")
    return { scopes: [], computed: false };
  if (statement.type !== "assignment_statement") return undefined;
  const position = luaChildren(holder).findIndex(
    (value) => value.id === table.id,
  );
  const targets = childrenOfType(statement, "variable_list")[0] as Node;
  const target = luaChildren(targets)[position];
  const path = target && luaTargetPath(target);
  return (
    path && {
      scopes: [...path.scopes, path.name.text],
      computed: path.computed,
    }
  );
}

const LUA_FUNCTIONS = new Set(["function_declaration", "function_definition"]);

/** The names a `local` statement, `local function` or `for` introduces. */
function luaLocalNames(declaration: Node): string[] {
  if (declaration.type === "function_declaration")
    return hasToken(declaration, "local")
      ? [(declaration.childForFieldName("name") as Node).text]
      : [];
  // `local a, b = ...` wraps an assignment; `local a, b` does not.
  const holder =
    childrenOfType(declaration, "assignment_statement")[0] ?? declaration;
  const names =
    declaration.type === "for_statement"
      ? namedChildren(declaration)
          .filter((child) =>
            ["for_generic_clause", "for_numeric_clause"].includes(child.type),
          )
          .flatMap((clause) => {
            const first = luaChildren(clause)[0] as Node;
            return first.type === "variable_list"
              ? luaChildren(first)
              : [first];
          })
      : childrenOfType(holder, "variable_list").flatMap((list) =>
          luaChildren(list),
        );
  return names.map((name) => name.text);
}

const LUA_DECLARING = new Set([
  "variable_declaration",
  "function_declaration",
  "for_statement",
]);

// Read once per parse: every declaration in a function asks what it binds.
const luaBound = new WeakMap<object, Map<number, ReadonlySet<string>>>();

/** The parameters and locals of one function, not those of functions in it. */
function luaBoundNames(owner: Node): ReadonlySet<string> {
  let byOwner = luaBound.get(owner.tree);
  if (byOwner === undefined) {
    byOwner = new Map();
    luaBound.set(owner.tree, byOwner);
  }
  const known = byOwner.get(owner.id);
  if (known !== undefined) return known;
  const parameters = owner.childForFieldName("parameters");
  const bound = new Set(
    parameters === null
      ? []
      : namedChildren(parameters).map((name) => name.text),
  );
  const visit = (node: Node): void => {
    for (const child of namedChildren(node)) {
      if (LUA_DECLARING.has(child.type))
        for (const name of luaLocalNames(child)) bound.add(name);
      if (!LUA_FUNCTIONS.has(child.type)) visit(child);
    }
  };
  visit(owner);
  byOwner.set(owner.id, bound);
  return bound;
}

/**
 * Whether what is stored under `root` stays local to a function body: `root`
 * is `self`, a parameter or a local of a function around the node, or there
 * is no name at all, as for a table a function returns. A field of a global
 * or module table, or a global, is the file's declaration wherever it is.
 */
function isLuaFunctionLocal(node: Node, root: string | undefined): boolean {
  const owners = ancestorsOf(node).filter((ancestor) =>
    LUA_FUNCTIONS.has(ancestor.type),
  );
  if (owners.length === 0) return false;
  if (root === undefined || root === "self") return true;
  return owners.some((owner) => luaBoundNames(owner).has(root));
}

const readLua: Reader = (node, nameNode) => {
  if (node.type === "function_declaration") {
    const target = node.childForFieldName("name") as Node;
    const path = luaTargetPath(target);
    if (
      path === undefined ||
      isLuaFunctionLocal(node, path.scopes[0] ?? path.name.text)
    )
      return undefined;
    return {
      name: path.name.text,
      kind: callableKind(target.type === "method_index_expression"),
      scopes: [...path.scopes],
      nameNode: path.name,
    };
  }
  if (node.type === "field" || node.type === "function_call") {
    let path: LuaPath | undefined;
    let name: Node | null | undefined;
    if (node.type === "field") {
      path = luaTablePath(node.parent as Node);
      name = luaKey(nameNode, node.child(0)?.type === "[");
    } else {
      const [table, key, value] = luaArguments(node);
      if (value?.type !== "function_definition") return undefined;
      const prefix = table && luaTargetPath(table);
      path = prefix && {
        scopes: [...prefix.scopes, prefix.name.text],
        computed: prefix.computed,
      };
      name = key && luaKey(key, true);
    }
    if (!path || path.computed || !name) return undefined;
    if (isLuaFunctionLocal(node, path.scopes[0])) return undefined;
    return {
      name: name.text,
      kind: "function",
      scopes: [...path.scopes],
      nameNode: name,
    };
  }
  // `name = function ... end`, paired with its value by position.
  const targets = nameNode.parent as Node;
  const values = childrenOfType(node, "expression_list")[0] as Node;
  const position = luaChildren(targets).findIndex(
    (target) => target.id === nameNode.id,
  );
  if (luaChildren(values)[position]?.type !== "function_definition")
    return undefined;
  const path = luaTargetPath(nameNode);
  if (
    path === undefined ||
    path.computed ||
    isLuaFunctionLocal(node, path.scopes[0] ?? path.name.text)
  )
    return undefined;
  return {
    name: path.name.text,
    kind: "function",
    scopes: [...path.scopes],
    nameNode: path.name,
  };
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
  const name = clause.childForFieldName("name");
  return name ? splitQualified(pathText(name)) : [];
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
    ? `given ${normalizeTypeText(provided)}`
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
  const bounds = bounded ? normalizeTypeText(parameters) : "";
  return `${bounds}${normalizeTypeText(type)}`;
}

/** The `val` or `var` whose pattern binds `name`, as `h` in `val h :: t = l`. */
function patternOwner(name: Node): Node | undefined {
  // A capitalized or backquoted name in a pattern refers to a value.
  if (!/^[\p{Ll}_$]/u.test(name.text)) return undefined;
  // `Person(age = a)` binds `a`, not the field it names.
  if (
    name.parent?.type === "named_pattern" &&
    codeChildren(name.parent)[0]?.id === name.id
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
          .map((parameter) => {
            const type = parameter.childForFieldName("type");
            return type ? normalizeTypeText(type) : "";
          })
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

// PowerShell

const POWERSHELL_LOCAL = new Set([
  "script_block_expression",
  "function_statement",
  "class_method_definition",
]);

/** A class holds its members directly, and each asks its name: stop at it. */
function powershellName(node: Node): Node {
  let index = 0;
  while (node.namedChild(index)?.type !== "simple_name") index += 1;
  return node.namedChild(index) as Node;
}

function powershellSignature(node: Node): string {
  const list = childrenOfType(node, "class_method_parameter_list")[0];
  const types = (
    list === undefined ? [] : childrenOfType(list, "class_method_parameter")
  ).map((parameter) => {
    const type = childrenOfType(parameter, "type_literal")[0];
    // PowerShell names ignore case, type names included.
    return type === undefined
      ? "object"
      : normalizeTypeText(type).slice(1, -1).trim().toLowerCase();
  });
  return `(${types.join(",")})`;
}

const readPowershell: Reader = (node, nameNode) => {
  // A `global:` or `script:` function is not local to the body it is in.
  const outlives =
    node.type === "function_statement" &&
    /^(global|script):/i.test(nameNode.text);
  if (
    !outlives &&
    ancestorsOf(node).some((ancestor) => POWERSHELL_LOCAL.has(ancestor.type))
  )
    return undefined;
  if (
    ["class_statement", "enum_statement"].includes(node.type) &&
    powershellName(node).id !== nameNode.id
  )
    return undefined;
  const scopes = (outlives ? [] : ancestorsOf(node))
    .filter((ancestor) => ancestor.type === "class_statement")
    .map((ancestor) => powershellName(ancestor).text);
  // `function ${function:x}` names a variable: the name is read at run time.
  if (node.type === "function_statement" && nameNode.text.startsWith("$"))
    return undefined;
  switch (node.type) {
    case "class_statement":
      return { name: nameNode.text, kind: "class", scopes };
    case "enum_statement":
      return { name: nameNode.text, kind: "enum", scopes };
    case "class_property_definition":
      return {
        name: nameNode.text.replace(/^\$/, ""),
        kind: "property",
        scopes,
      };
    case "class_method_definition":
      return {
        name: nameNode.text,
        kind: "method",
        scopes,
        signature: powershellSignature(node),
      };
    default:
      // `script:Name` and `global:Name` declare `Name` in that scope.
      return {
        name: nameNode.text
          .replace(/^(["'])(.*)\1$/, "$2")
          .replace(/^(global|local|script|private):/i, ""),
        kind: "function",
        scopes,
      };
  }
};

// Zig

const ZIG_CONTAINERS = new Set([
  "struct_declaration",
  "union_declaration",
  "enum_declaration",
  "opaque_declaration",
]);

/**
 * Expressions that choose or wrap a value, so that a container inside one is
 * still what the constant, field or `return` around it holds.
 */
const ZIG_WRAPPERS = new Set([
  "if_expression",
  "switch_expression",
  "switch_case",
  "catch_expression",
  "parenthesized_expression",
  "comptime_expression",
  "labeled_type_expression",
  "struct_initializer",
  "nullable_type",
  "pointer_type",
  "array_type",
  "error_union_type",
]);

const zigLabel = (node: Node | undefined) => node?.text.replace(/[:\s]/g, "");

/**
 * The node that takes the value of `node`, and whether what it takes is an
 * instance of `node` and not `node` itself. A `break` gives a value to its
 * block.
 */
function zigHolder(node: Node): { holder: Node | null; instance: boolean } {
  let holder = node.parent;
  let instance = false;
  while (holder !== null) {
    if (holder.type === "break_expression") {
      const label = zigLabel(childrenOfType(holder, "break_label")[0]);
      holder =
        [...ancestorsOf(holder)]
          .reverse()
          .find(
            (item) =>
              item.type === "labeled_type_expression" &&
              zigLabel(childrenOfType(item, "block_label")[0]) === label,
          ) ?? null;
    } else if (
      ZIG_WRAPPERS.has(holder.type) ||
      (holder.type === "binary_expression" && hasToken(holder, "orelse"))
    ) {
      instance ||= holder.type === "struct_initializer";
      holder = holder.parent;
    } else break;
  }
  return { holder, instance };
}

/** A tuple field has no name: its type stands where a name would. */
function zigFieldName(field: Node): string | undefined {
  const name = field.childForFieldName("name");
  return name?.type === "identifier" ? name.text : undefined;
}

/**
 * The names of what holds the containers around a node: a container bound to a
 * `const` or `var` takes that name, one that is a field's type takes the
 * field's, one that a function returns takes the function's, as in
 * `fn List(comptime T: type) type { return struct { ... }; }`, and one that is
 * `usingnamespace`d gives its members to the container around it. Undefined
 * means the node is local to a function, test or comptime block, or that
 * nothing names its container.
 */
function zigScopes(node: Node): string[] | undefined {
  const scopes: string[] = [];
  let current = node.parent;
  while (current !== null) {
    if (
      ["block", "test_declaration", "comptime_declaration"].includes(
        current.type,
      )
    )
      return undefined;
    if (!ZIG_CONTAINERS.has(current.type)) {
      current = current.parent;
      continue;
    }
    const { holder, instance } = zigHolder(current);
    if (holder?.type === "using_namespace_declaration") {
      current = holder.parent;
      continue;
    }
    if (holder?.type === "return_expression") {
      // A function that returns an instance declares no members by that.
      if (instance) return undefined;
      const returned = [...ancestorsOf(holder)]
        .reverse()
        .find((item) => item.type === "function_declaration");
      const name = returned?.childForFieldName("name")?.text;
      if (returned === undefined || name === undefined) return undefined;
      scopes.unshift(name);
      current = returned.parent;
      continue;
    }
    const name =
      holder?.type === "variable_declaration"
        ? childrenOfType(holder, "identifier")[0]?.text
        : holder?.type === "container_field"
          ? zigFieldName(holder)
          : undefined;
    if (holder === null || name === undefined) return undefined;
    scopes.unshift(name);
    current = holder.parent;
  }
  return scopes;
}

const ZIG_TYPE_VALUES: Readonly<Record<string, SourceSymbolKind>> = {
  struct_declaration: "class",
  enum_declaration: "enum",
  error_set_declaration: "enum",
  union_declaration: "type",
  opaque_declaration: "type",
  builtin_type: "type",
  pointer_type: "type",
  array_type: "type",
  slice_type: "type",
  nullable_type: "type",
  error_union_type: "type",
  function_signature: "type",
};

/** The values an expression that chooses between several can give. */
function zigChoices(value: Node): Node[] {
  const children = codeChildren(value);
  switch (value.type) {
    case "if_expression":
      // The first child is the condition, not a value.
      return children.slice(1);
    case "switch_expression":
      return childrenOfType(value, "switch_case").flatMap((item) =>
        codeChildren(item).slice(-1),
      );
    case "catch_expression":
    case "parenthesized_expression":
    case "comptime_expression":
      return children;
    case "binary_expression":
      return hasToken(value, "orelse") ? children : [];
    case "labeled_type_expression": {
      const label = zigLabel(childrenOfType(value, "block_label")[0]);
      return value
        .descendantsOfType("break_expression")
        .filter(
          (item) =>
            zigLabel(childrenOfType(item as Node, "break_label")[0]) === label,
        )
        .flatMap((item) =>
          codeChildren(item as Node).filter(
            (child) => child.type !== "break_label",
          ),
        );
    }
    default:
      return [];
  }
}

/** The kind of type a value visibly is, through any choice between values. */
function zigTypeKind(value: Node): SourceSymbolKind | undefined {
  // `||` merges error sets; it is not the boolean `or`.
  if (value.type === "binary_expression" && hasToken(value, "||"))
    return "enum";
  const kind = ZIG_TYPE_VALUES[value.type];
  if (kind !== undefined) return kind;
  const kinds = zigChoices(value).map(zigTypeKind);
  // A container says more than the `void` or `u8` chosen beside it.
  return (["class", "enum", "type"] as const).find((item) =>
    kinds.includes(item),
  );
}

const readZig: Reader = (node, nameNode) => {
  const scopes = zigScopes(node);
  if (scopes === undefined) return undefined;
  if (node.type === "test_declaration") {
    const content = childrenOfType(nameNode, "string_content")[0];
    const name = (content ?? nameNode).text;
    return {
      name,
      kind: "function",
      scopes,
      locatorName: `test:${name}`,
    };
  }
  if (node.type === "function_declaration")
    return {
      name: nameNode.text,
      kind: callableKind(scopes.length > 0),
      scopes,
    };
  if (childrenOfType(node, "identifier")[0]?.id !== nameNode.id)
    return undefined;
  // Only a `const` whose value is visibly a type declares one.
  const value = codeChildren(node).at(-1);
  const kind =
    value !== undefined && value.id !== nameNode.id && hasToken(node, "const")
      ? zigTypeKind(value)
      : undefined;
  return kind === undefined ? undefined : { name: nameNode.text, kind, scopes };
};

const READERS = {
  kotlin: readKotlin,
  swift: readSwift,
  dart: readDart,
  lua: readLua,
  scala: readScala,
  powershell: readPowershell,
  zig: readZig,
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

// Run-time declarations: only places where the file itself declares something
// whose name is not written down.

/** `M[name] = function`, `M[name].f = function`, a function in a table under
 *  a computed key, or `rawset(M, name, function)`. */
function luaComputedFunction(node: Node): boolean {
  const hidden = (path: LuaPath | undefined, root: string | undefined) =>
    path?.computed === true && !isLuaFunctionLocal(node, root);
  if (node.type === "assignment_statement") {
    const targets = childrenOfType(node, "variable_list")[0] as Node;
    const values = childrenOfType(node, "expression_list")[0] as Node;
    return luaChildren(targets).some((target, position) => {
      const path = luaTargetPath(target);
      return (
        luaChildren(values)[position]?.type === "function_definition" &&
        hidden(path, path?.scopes[0])
      );
    });
  }
  if (node.type === "field") {
    if (node.childForFieldName("value")?.type !== "function_definition")
      return false;
    const path = luaTablePath(node.parent as Node);
    const name = node.childForFieldName("name");
    const key =
      name === null ? undefined : luaKey(name, node.child(0)?.type === "[");
    return hidden(
      path && { scopes: path.scopes, computed: path.computed || key === null },
      path?.scopes[0],
    );
  }
  if (node.type !== "function_call" || luaCalledName(node) !== "rawset")
    return false;
  const path = luaRawsetPath(node);
  return (
    luaArguments(node)[2]?.type === "function_definition" &&
    hidden(path, path?.scopes[0])
  );
}

export function luaOmission(node: Node): Omission | undefined {
  if (!luaComputedFunction(node)) return undefined;
  return {
    node,
    code: "TREESITTER_LUA_COMPUTED_FUNCTION_UNAVAILABLE",
    message:
      "A function is stored under a computed key, so its name is only known at run time.",
    reason: "lua-computed-key-function",
  };
}

/** One argument of a command: the parameter it is bound to, if named. */
interface PowershellArgument {
  parameter?: string;
  text: string;
}

/** Parameters that take no value, so what follows them is positional. */
const POWERSHELL_SWITCHES = [
  ...["force", "passthru", "confirm", "whatif", "recurse", "nonewline"],
  ...["asbytestream", "verbose", "debug", "container", "noclobber", "append"],
  // The short aliases of -WhatIf, -Confirm, -Verbose and -Debug.
  ...["wi", "cf", "vb", "db"],
];

function powershellArguments(node: Node): PowershellArgument[] {
  const list: PowershellArgument[] = [];
  let parameter: string | undefined;
  let separated = true;
  const elements = node.childForFieldName("command_elements");
  for (const item of elements === null ? [] : codeChildren(elements)) {
    if (item.type === "command_argument_sep") separated = true;
    else if (item.type === "command_parameter") {
      const name = item.text.slice(1).replace(/:$/, "").toLowerCase();
      parameter = POWERSHELL_SWITCHES.some((full) => full.startsWith(name))
        ? undefined
        : name;
    } else if (item.type !== "redirection") {
      // Items with nothing between them are one array argument.
      const last = list.at(-1);
      if (!separated && last !== undefined) last.text += `,${item.text}`;
      else {
        list.push({
          ...(parameter === undefined ? {} : { parameter }),
          text: item.text,
        });
        parameter = undefined;
      }
      separated = false;
    }
  }
  return list;
}

/** An argument that is a path on the function drive, not text about one. */
const FUNCTION_PATH = /(^|[\s("',])function:/i;

/** A declaration where a statement can start, not a word within one. */
const DECLARING_TEXT = /(^|[;{}\n])\s*(function|filter|class|enum)\s+\S/i;

/**
 * The argument bound to one of `names`, which PowerShell lets a caller
 * shorten, or else the positional argument at `position`.
 */
function powershellArgument(
  given: PowershellArgument[],
  names: string[],
  position: number,
): string {
  const named = given.find(
    ({ parameter }) =>
      parameter !== undefined &&
      names.some((name) => name.startsWith(parameter)),
  );
  return (
    named?.text ??
    given.filter(({ parameter }) => parameter === undefined)[position]?.text ??
    ""
  );
}

const PATH_PARAMETERS = ["path", "literalpath", "lp"];

/** Whether a command's arguments make it define a function. */
const POWERSHELL_DECLARING: readonly [
  ReadonlySet<string>,
  (given: PowershellArgument[]) => boolean,
][] = [
  [
    new Set(["invoke-expression", "iex"]),
    (given) =>
      DECLARING_TEXT.test(
        powershellArgument(given, ["command"], 0)
          .replace(/^[(\s$@]*["']?/, "")
          // An escaped line break in a string starts a statement.
          .replace(/`[nr]/g, "\n"),
      ),
  ],
  [
    // New-Item may name what it makes apart from its path.
    new Set(["new-item", "ni"]),
    (given) =>
      given.some(
        ({ parameter, text }) =>
          parameter !== undefined &&
          "name".startsWith(parameter) &&
          FUNCTION_PATH.test(text),
      ),
  ],
  [
    new Set([
      ...["new-item", "ni", "set-item", "si", "set-content", "sc"],
      ...["add-content", "ac", "rename-item", "rni", "ren"],
    ]),
    (given) =>
      FUNCTION_PATH.test(powershellArgument(given, PATH_PARAMETERS, 0)),
  ],
  [
    // A copy declares where it lands; copying a function out does not.
    new Set(["copy-item", "copy", "cp", "cpi"]),
    (given) => {
      const fromNamed = given.some(
        ({ parameter }) =>
          parameter !== undefined &&
          PATH_PARAMETERS.some((name) => name.startsWith(parameter)),
      );
      return FUNCTION_PATH.test(
        powershellArgument(given, ["destination"], fromNamed ? 0 : 1),
      );
    },
  ],
];

/**
 * `Invoke-Expression` of text that declares, a command that writes to the
 * `function:` drive, `$function:name = ...` or a function whose name is a
 * variable.
 */
function powershellDeclaringCommand(node: Node): boolean {
  if (node.type === "assignment_expression")
    return /^\$\{?function:/i.test(node.text);
  if (node.type === "function_statement")
    return (
      childrenOfType(node, "function_name")[0]?.text.startsWith("$") === true
    );
  if (node.type !== "command") return false;
  const written = node.childForFieldName("command_name")?.text.toLowerCase();
  // A command may be named with its module.
  const command = written?.slice(written.lastIndexOf("\\") + 1) ?? "";
  return POWERSHELL_DECLARING.some(
    ([names, declares]) =>
      names.has(command) && declares(powershellArguments(node)),
  );
}

export function powershellOmission(node: Node): Omission | undefined {
  // Windows PowerShell saves UTF-16 by default, which arrives here as text
  // full of NULs: say so instead of leaving only syntax errors.
  if (node.parent === null && node.text.includes("\u0000"))
    return {
      node,
      code: "TREESITTER_POWERSHELL_ENCODING_UNAVAILABLE",
      message:
        "This file is not UTF-8 text (it looks like UTF-16), so its declarations cannot be read. Save it as UTF-8.",
      reason: "powershell-source-not-utf8",
    };
  if (!powershellDeclaringCommand(node)) return undefined;
  return {
    node,
    code: "TREESITTER_POWERSHELL_DYNAMIC_DECLARATIONS_UNAVAILABLE",
    message:
      "This command can define a function or type at run time that no declaration names.",
    reason: "powershell-command-may-declare-symbols",
  };
}
