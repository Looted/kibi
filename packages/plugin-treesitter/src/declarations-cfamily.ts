/**
 * The C, C++ and C# declarations the tag queries do not name: unions, aliases,
 * the typedef shapes behind a pointer, array or function declarator, types and
 * functions defined out of line or specialized, conversion functions, and C#
 * enums, operators, conversions, indexers, delegates and events.
 */
import type { SourceSymbolKind } from "@getkibi/plugin-sdk";
import type { Node } from "web-tree-sitter";
import { namedChildren, normalizeTypeText } from "./syntax.js";

type CFamilyLanguage = "c" | "cpp" | "csharp";

export interface CFamilyDeclaration {
  /** `callable` is a function or a method, as its scopes decide. */
  readonly kind: SourceSymbolKind | "callable";
  readonly name: string;
  /** The last part of the locator, when it says more than the name. */
  readonly locatorName?: string;
  /** What precedes the scopes in the locator: `struct.`, `typedef.`. */
  readonly prefix?: string;
  /** The node whose ancestors and qualified name give the scopes. */
  readonly node: Node;
  readonly nameNode: Node;
  /** The first token of the name, when the name is more than `nameNode`. */
  readonly nameStart?: Node;
  /** The node that holds the parameter list. */
  readonly signatureNode?: Node;
  /** An indexer is located by its parameter types: `this[int]`. */
  readonly indexer?: true;
}

const CPP_TYPES: Readonly<Record<string, SourceSymbolKind>> = {
  class_specifier: "class",
  struct_specifier: "class",
  union_specifier: "class",
  enum_specifier: "enum",
};

const CSHARP_NODES = [
  "enum_declaration",
  "operator_declaration",
  "conversion_operator_declaration",
  "indexer_declaration",
  "delegate_declaration",
  "event_declaration",
  "event_field_declaration",
];

const C_NODES = [
  ...Object.keys(CPP_TYPES),
  "type_definition",
  "alias_declaration",
  "concept_definition",
  "function_declarator",
  "operator_cast",
];

const COMMENT = /\/\*[\s\S]*?\*\/|\/\/[^\n]*/g;

/**
 * A name as a locator writes it: no comment, and no space that only the
 * layout put there, such as after the `(` of `decltype(` or before `...`.
 */
export function locatorText(source: Node | string): string {
  return normalizeTypeText(source).replace(
    /([([{]) | (?=[)\]}]|\.\.\.)/g,
    "$1",
  );
}

/** A name declared inside a function body is local to it. */
function inBody(node: Node): boolean {
  for (let at = node.parent; at !== null; at = at.parent)
    if (at.type === "compound_statement") return true;
  return false;
}

function token(node: Node, type: string): Node | undefined {
  return (node.children as Node[]).find((child) => child.type === type);
}

/**
 * An explicit instantiation and a friend's redeclaration name a function that
 * is declared elsewhere: `template void g<int>(int);`, `friend void A::f();`.
 */
function redeclares(node: Node): boolean {
  for (let at = node.parent; at !== null; at = at.parent) {
    if (at.type === "template_instantiation") return true;
    // A friend with a body is a definition of its own.
    if (at.type === "function_definition") return false;
    if (at.type === "friend_declaration") return true;
  }
  return false;
}

/** A field the grammar always gives a node of this kind. */
function field(node: Node, name: string): Node {
  return node.childForFieldName(name) as Node;
}

/** `C` of `A::B::C`. */
function unqualified(name: Node): Node {
  return name.type === "qualified_identifier"
    ? unqualified(field(name, "name"))
    : name;
}

/** `struct A::B {}`, `union U {}`, `template <> struct S<int> {}`. */
function taggedType(node: Node): CFamilyDeclaration | undefined {
  const named = node.childForFieldName("name");
  if (named === null || node.childForFieldName("body") === null)
    return undefined;
  // A plain name is queried too; the analysis keeps one of the two.
  const leaf = unqualified(named);
  const specialized = leaf.type === "template_type";
  const nameNode = specialized ? field(leaf, "name") : leaf;
  const tag = node.type.replace("_specifier", "");
  return {
    kind: CPP_TYPES[node.type] as SourceSymbolKind,
    name: nameNode.text,
    ...(specialized ? { locatorName: locatorText(leaf) } : {}),
    ...(tag === "class" ? {} : { prefix: `${tag}.` }),
    node,
    nameNode,
  };
}

/** The declarator inside another one, past `(__stdcall *f)`. */
function wrapped(declarator: Node): Node | undefined {
  return (
    declarator.childForFieldName("declarator") ??
    namedChildren(declarator, "code").find(
      (child) => child.type !== "ms_call_modifier",
    )
  );
}

/** The name a declarator gives, however deeply it is wrapped. */
function declaratorName(declarator: Node): Node {
  const inner = wrapped(declarator);
  return inner ? declaratorName(inner) : declarator;
}

function typedefNames(node: Node): CFamilyDeclaration[] {
  return (node.childrenForFieldName("declarator") as Node[])
    .map(declaratorName)
    .map((nameNode) => ({
      kind: "type",
      name: nameNode.text,
      prefix: "typedef.",
      node,
      nameNode,
    }));
}

/**
 * The function names the queries miss: `A::B::C::f`, `A<T>::f`, `f<1>` and the
 * parenthesized `(f)`.
 */
function functionName(node: Node): CFamilyDeclaration | undefined {
  let leaf = field(node, "declarator");
  if (leaf.type === "parenthesized_declarator") {
    const inner = wrapped(leaf) as Node;
    // `(max)` and `(A::max)`, not the pointer of `(*max)`.
    if (!["identifier", "qualified_identifier"].includes(inner.type))
      return undefined;
    leaf = inner;
  } else if (
    !["qualified_identifier", "template_function"].includes(leaf.type)
  ) {
    return undefined;
  }
  leaf = unqualified(leaf);
  // `R (C::*method)()` declares a pointer to a member, not a function.
  if (leaf.type === "pointer_type_declarator") return undefined;
  const specialized = leaf.type === "template_function";
  const nameNode = specialized ? field(leaf, "name") : leaf;
  return {
    kind: "callable",
    name: nameNode.text,
    ...(specialized ? { locatorName: locatorText(leaf) } : {}),
    node,
    nameNode,
    signatureNode: node,
  };
}

/** `operator bool`, `A::operator const char*`. */
function conversion(node: Node): CFamilyDeclaration | undefined {
  let parameterized = node.childForFieldName("declarator");
  while (
    parameterized !== null &&
    parameterized.type !== "abstract_function_declarator"
  )
    parameterized = (parameterized.namedChildren.at(-1) ?? null) as Node | null;
  if (parameterized === null) return undefined;
  const keyword = token(node, "operator") as Node;
  let definition = node.parent as Node;
  while (definition.type === "qualified_identifier")
    definition = definition.parent as Node;
  const written = node.text.slice(
    keyword.startIndex - node.startIndex,
    field(parameterized, "parameters").startIndex - node.startIndex,
  );
  return {
    kind: "callable",
    name: locatorText(written.replace(COMMENT, " ")),
    node: definition,
    nameNode: field(node, "type"),
    nameStart: keyword,
    signatureNode: parameterized,
  };
}

function cDeclarations(node: Node): CFamilyDeclaration[] {
  if (inBody(node)) return [];
  if (node.type === "type_definition") return typedefNames(node);
  if (node.type === "alias_declaration" || node.type === "concept_definition") {
    const nameNode = field(node, "name");
    return [
      {
        kind: "type",
        name: nameNode.text,
        ...(node.type === "alias_declaration" ? { prefix: "typedef." } : {}),
        node,
        nameNode,
      },
    ];
  }
  if (node.type !== "function_declarator" && node.type !== "operator_cast") {
    const tagged = taggedType(node);
    return tagged === undefined ? [] : [tagged];
  }
  if (redeclares(node)) return [];
  const found =
    node.type === "function_declarator" ? functionName(node) : conversion(node);
  return found === undefined ? [] : [found];
}

function csharpOperator(node: Node): CFamilyDeclaration {
  const nameNode = field(
    node,
    node.type === "conversion_operator_declaration" ? "type" : "operator",
  );
  const checked = token(node, "checked") === undefined ? "" : "checked ";
  const words = `${checked}${normalizeTypeText(nameNode)}`;
  return {
    kind: "method",
    name: /^\p{L}/u.test(words) ? `operator ${words}` : `operator${words}`,
    node,
    nameNode,
    nameStart: token(node, "operator") as Node,
    signatureNode: node,
  };
}

/** `IList.` of `int IList.this[int i]`, and nothing for any other member. */
function interfaceOf(node: Node): string {
  const specifier = (node.namedChildren as Node[]).find(
    (child) => child.type === "explicit_interface_specifier",
  );
  return specifier === undefined ? "" : normalizeTypeText(specifier);
}

function csharpDeclarations(node: Node): CFamilyDeclaration[] {
  const named = (
    kind: SourceSymbolKind,
    declared: Node = node,
  ): CFamilyDeclaration => {
    const nameNode = field(declared, "name");
    // `Handler<T>` beside `Handler`, and `IFoo.Done` beside `Done`.
    const parameters = node.childForFieldName("type_parameters");
    const locatorName = `${interfaceOf(node)}${nameNode.text}${parameters === null ? "" : normalizeTypeText(parameters)}`;
    return {
      kind,
      name: nameNode.text,
      locatorName,
      node,
      nameNode,
    };
  };
  switch (node.type) {
    case "enum_declaration":
      return [named("enum")];
    case "delegate_declaration":
      return [named("type")];
    case "event_declaration":
      return [named("property")];
    case "event_field_declaration":
      return (node.namedChildren as Node[])
        .flatMap((child) => child.namedChildren as Node[])
        .filter((child) => child.type === "variable_declarator")
        .map((declarator) => named("property", declarator));
    case "indexer_declaration":
      return [
        {
          kind: "property",
          name: "this",
          locatorName: `${interfaceOf(node)}this`,
          node,
          nameNode: token(node, "this") as Node,
          signatureNode: node,
          indexer: true,
        },
      ];
    default:
      return [csharpOperator(node)];
  }
}

// A comment, a raw string, a number (whose `'` opens no literal) or a literal.
const LEXEME =
  /\/\*[\s\S]*?(?:\*\/|$)|\/\/(?:\\[ \t\f\v]*\r?\n|[^\n])*|(?<!\w)(?:u8|[uUL])?R"([^\s()\\]{0,16})\([\s\S]*?(?:\)\1"|$)|(?<![\w.])\.?\d(?:'?[\w.])*|"(?:\\(?:[ \t\f\v]*\r?\n|[^\n])|[^"\\\n])*"?|'(?:\\(?:[ \t\f\v]*\r?\n|[^\n])|[^'\\\n])*'?/g;
// A directive, with every line a backslash continues it on.
const DIRECTIVE = /^[ \t\f\v]*(?:#|%:|\?\?=)(?:\\[ \t\f\v]*\r?\n|[^\n])*/gm;
// The words where a statement starts: after the end of one, a brace or a
// directive, or first on their line, as after a macro written with no `;`.
// `__extension__` may stand before them. The look back stands behind `extern`,
// so only that word is looked back from: ahead of it, every place in a long
// run of spaces would read the whole run again.
const INSTANTIATION =
  /extern(?<=(?:^|[;{}#\n])[^\S\n]*(?:__extension__[^\S\n]+)?extern)(?:\s|\\)+template\b/g;

/** Text of the same length in which nothing of `match` reads as code. */
const hidden = (match: string): string =>
  (match.startsWith("/") ? " " : "0").repeat(match.length);

/**
 * Whether a place in a C or C++ file stands in an `extern template` statement,
 * which declares nothing of its own. Comments, literals and directives are not
 * read as code. The file is read once, whatever is asked of it afterwards.
 */
export function inExternTemplate(content: string): (index: number) => boolean {
  const statements = content
    .replace(LEXEME, hidden)
    .replace(DIRECTIVE, (line) => "#".repeat(line.length));
  const marked = new Uint8Array(content.length);
  const marks = /[;{}#()]/g;
  let end = 0;
  for (const found of statements.matchAll(INSTANTIATION)) {
    // Words inside a statement already marked end no later than it does, and
    // reading on from each of many would read the file once for each.
    if (found.index < end) continue;
    // The statement ends at its `;`, a brace, a directive, or the `)` of
    // parentheses it was written inside.
    let depth = 0;
    end = content.length;
    marks.lastIndex = found.index;
    for (
      let mark = marks.exec(statements);
      mark !== null;
      mark = marks.exec(statements)
    ) {
      if (mark[0] === "(") depth += 1;
      else if (mark[0] === ")" && depth > 0) depth -= 1;
      else {
        end = mark.index;
        break;
      }
    }
    marked.fill(1, found.index, end);
  }
  return (index) => marked[index] === 1;
}

export function cFamilyDeclarations(
  language: CFamilyLanguage,
  root: Node,
): CFamilyDeclaration[] {
  const nodes = root.descendantsOfType(
    language === "csharp" ? CSHARP_NODES : C_NODES,
  ) as Node[];
  return nodes.flatMap(
    language === "csharp" ? csharpDeclarations : cDeclarations,
  );
}
