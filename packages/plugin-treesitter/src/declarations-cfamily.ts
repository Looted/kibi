import type { SourceSymbolKind } from "@getkibi/plugin-sdk";
import type { Node } from "web-tree-sitter";
/**
 * The C, C++ and C# declarations the tag queries do not name: unions, aliases,
 * the typedef shapes behind a pointer, array or function declarator, types and
 * functions defined out of line or specialized, conversion functions, and C#
 * enums, operators, conversions, indexers, delegates and events.
 */
import { OBJC_NODES, objcDeclarations } from "./declarations-objc.js";
import { isMacro } from "./macro-reading.js";
import { readSource } from "./preprocessor-idioms.js";
import { namedChildren, normalizeTypeText } from "./syntax.js";

type CFamilyLanguage = "c" | "cpp" | "csharp" | "objc" | "objcpp";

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
  /** Whether an Objective-C method is of the class (`+`) or an instance. */
  readonly sign?: "+" | "-";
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

// What a namespace or class body cannot hold.
const STATEMENTS = new Set([
  "co_return_statement",
  "do_statement",
  "for_range_loop",
  "for_statement",
  "if_statement",
  "return_statement",
  "switch_statement",
  "throw_statement",
  "try_statement",
  "while_statement",
]);

// What an assignment can be to, where it is no declaration read wrong.
const ASSIGNED = new Set([
  "identifier",
  "field_expression",
  "subscript_expression",
  "pointer_expression",
]);
// Expressions no declaration at namespace scope reads as.
const EVALUATED = new Set([
  "co_await_expression",
  "delete_expression",
  "update_expression",
]);

/** Whether a chain such as `BENCHMARK(x)->Arg(1)` begins with a macro call. */
function fromMacroCall(node: Node): boolean {
  const called = node.childForFieldName("function");
  if (called?.type === "identifier" && isMacro(called.text)) return true;
  const inner =
    called ??
    node.childForFieldName("argument") ??
    node.childForFieldName("left");
  return inner !== null && fromMacroCall(inner);
}

/**
 * Whether only a function body can hold this. A call alone, such as
 * `REGISTER(Foo);`, stands in a namespace too.
 */
function onlyInBody(item: Node): boolean {
  if (STATEMENTS.has(item.type)) return true;
  // The condition of an `#if` is an expression too.
  if (item.type !== "expression_statement") return false;
  // `;` holds none.
  const expression = item.namedChildren[0] as Node | undefined;
  const type = expression?.type as string;
  if (type === "binary_expression")
    return field(expression as Node, "operator").type === "<<";
  if (type === "assignment_expression")
    return (
      ASSIGNED.has(field(expression as Node, "left").type) &&
      !fromMacroCall(expression as Node)
    );
  if (type === "call_expression")
    return (
      field(expression as Node, "function").type === "field_expression" &&
      !fromMacroCall(expression as Node)
    );
  return EVALUATED.has(type);
}

// gtest's macros that define a test: given two arguments, each opens a body.
const GTEST = new Set([
  "GTEST_TEST",
  "GTEST_TEST_F",
  "TEST",
  "TEST_F",
  "TEST_P",
  "TYPED_TEST",
  "TYPED_TEST_P",
]);

function isGtestHead(declarator: Node): boolean {
  return (
    GTEST.has((declarator.firstNamedChild as Node).text) &&
    (field(declarator, "parameters").namedChildren as Node[]).filter(
      (parameter) => parameter.type !== "comment",
    ).length === 2
  );
}

/** Whether this definition bears the name of the class it is written in. */
function isConstructor(definition: Node, declarator: Node): boolean {
  // A template head and `#if` may stand between a member and its class.
  let at = definition.parent as Node;
  while (at.type === "template_declaration" || at.type.startsWith("preproc_"))
    at = at.parent as Node;
  if (at.type !== "field_declaration_list") return false;
  // `struct Outer::Inner` and `struct S<int>` are named by `Inner` and `S`.
  let name = (at.parent as Node).childForFieldName("name");
  while (name?.childForFieldName("name")) name = name.childForFieldName("name");
  // A class without a name has no constructor.
  return name?.text === (declarator.firstNamedChild as Node).text;
}

/**
 * Whether this definition is a function's, and not a class head or a namespace
 * macro that the grammar reads as one.
 */
function definesFunction(definition: Node): boolean {
  const declarator = field(definition, "declarator");
  const shape = declarator.toString();
  if (!shape.includes("function_declarator")) return false;
  const body = definition.childForFieldName("body");
  const items = (body?.namedChildren ?? []) as Node[];
  // `public:` is read as a label.
  if (items.some((item) => /^(?:public|private|protected)\s*:/.test(item.text)))
    return false;
  // Also after a macro, as `API GUID() {}` in the class `GUID`.
  if (isConstructor(definition, declarator)) return true;
  const type = definition.childForFieldName("type");
  if (type !== null) {
    if (
      (type.type === "class_specifier" || type.type === "struct_specifier") &&
      type.childForFieldName("body") === null &&
      isMacro(field(type, "name").text)
    )
      return false;
    // `NS_BEGIN BEGIN_NS(x) {`: the first macro is read as a type.
    // A declarator that returns a reference names none.
    const name = String(declarator.childForFieldName("declarator")?.text);
    if (!isMacro(type.text) || !isMacro(name)) return true;
  } else if (
    // `A::A() {}`, `~A() {}` and `operator bool() {}` are functions by their
    // names.
    /\((?:qualified_identifier|destructor_name|operator_cast)\b/.test(
      shape.split("(parameter_list")[0] as string,
    )
  )
    return true;
  // The head is only a macro call, as `SECTION(a)`: something must tell.
  // A `try` that is the whole body is not always read as the body.
  return (
    isGtestHead(declarator) ||
    (definition.namedChildren as Node[]).some(
      (child) => child.type === "try_statement",
    ) ||
    items.some(onlyInBody)
  );
}

// What a body cannot be looked for beyond.
const OUTSIDE_A_BODY = /_specifier|declaration_list|translation_unit/;
// Bodies that are no function definition's.
const OWN_BODIES = new Set([
  "block_literal",
  "lambda_expression",
  "method_definition",
]);

/** Whether the node stands in the body of a function, lambda or block. */
function inFunctionBody(node: Node): boolean {
  for (
    let at = node.parent;
    at !== null && !OUTSIDE_A_BODY.test(at.type);
    at = at.parent
  ) {
    // Its blocks, and those of the `try` and `catch` that can be its body.
    if (at.type === "function_definition") return definesFunction(at);
    if (OWN_BODIES.has(at.type)) return true;
  }
  return false;
}

// Without a name, `T*`, `T&&` and `T[]` can only declare a parameter.
const UNSIZED = new Set([
  "abstract_array_declarator",
  "abstract_pointer_declarator",
  "abstract_reference_declarator",
]);

/**
 * Whether no argument reads as this declarator without a name: `T*`, `T&&`,
 * `T[]`, `T (&)[3]`, `Bar(*)(int)` or `Bar(int)`. `argv[1]` and `make()` do.
 */
function surelyAbstract(declarator: Node): boolean {
  const inner = declarator.childForFieldName("declarator")?.type;
  if (declarator.type === "abstract_function_declarator")
    return (
      inner === "abstract_parenthesized_declarator" ||
      (field(declarator, "parameters").namedChildren as Node[]).some(
        surelyParameter,
      )
    );
  return (
    UNSIZED.has(declarator.type) &&
    (declarator.childForFieldName("size") === null ||
      inner === "abstract_parenthesized_declarator")
  );
}

// Types no value is spelled as.
const PRIMITIVE = new Set(["primitive_type", "sized_type_specifier"]);
const ELABORATED = new Set([
  "class_specifier",
  "enum_specifier",
  "struct_specifier",
  "union_specifier",
]);

/**
 * Whether this can only declare a parameter. `mu`, `a * b`, `int(y)` and
 * `args...` could each be an argument.
 */
function surelyParameter(parameter: Node): boolean {
  if ((parameter.children as Node[]).some((c) => c.type === "type_qualifier"))
    return true;
  // A comment, or what could not be read, has none.
  const type = String(parameter.childForFieldName("type")?.type);
  const declarator = parameter.childForFieldName("declarator");
  if (declarator !== null && surelyAbstract(declarator)) return true;
  if (PRIMITIVE.has(type)) {
    const shape = String(declarator);
    return (
      shape.includes("(pointer_declarator") ||
      declarator?.type === "abstract_array_declarator" ||
      !/function_declarator|parenthesized_declarator|array_declarator/.test(
        shape,
      )
    );
  }
  // `Foo x` is no expression; `Foo *x` could be one.
  return ELABORATED.has(type) || declarator?.type === "identifier";
}

// What may follow the parentheses of a variable as well as of a function.
const TRAILS_A_VARIABLE = new Set(["attribute_specifier", "comment"]);

/**
 * Whether this name is a variable built with arguments in a function body, as
 * `std::lock_guard<std::mutex> lock(mutex);`, which the grammar reads as a
 * function declaration. An `extern` declaration is a function, and so is one
 * that returns nothing or whose parameters can only be parameters.
 */
export function localVariable(name: Node, language: string): boolean {
  // C and Objective-C build no variable with arguments: a declaration there is
  // a prototype, and a call on its own is no declaration.
  if (language === "c" || language === "objc") return false;
  const declarator = name.parent as Node;
  if (declarator.type !== "function_declarator") return false;
  let declaration = declarator.parent as Node;
  while (declaration.type.endsWith("_declarator"))
    declaration = declaration.parent as Node;
  // A definition can stand in a body too, as where a file is read wrong.
  if (declaration.type !== "declaration" || !inFunctionBody(declaration))
    return false;
  const list = field(declarator, "parameters");
  let outer = declarator.parent as Node;
  while (outer.type === "attributed_declarator") outer = outer.parent as Node;
  // Only a function says `const`, `noexcept`, `override` or `-> T` there. A
  // variable takes attributes and comments there too.
  if (
    (declarator.namedChildren as Node[]).some(
      (child) =>
        child.startIndex >= list.endIndex && !TRAILS_A_VARIABLE.has(child.type),
    )
  )
    return false;
  const specifiers = declaration.namedChildren as Node[];
  if (
    specifiers.some((child) => child.text === "extern") ||
    (outer.type === "declaration" && field(declaration, "type").text === "void")
  )
    return false;
  const parameters = list.namedChildren as Node[];
  return (
    parameters.some((child) => child.type !== "comment") &&
    // No argument list ends with `, ...`.
    token(list, "...") === undefined &&
    !parameters.some(surelyParameter)
  );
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

// The words where a statement starts: after the end of one, a brace or a
// directive, or first on their line, as after a macro written with no `;`.
// `__extension__` may stand before them. The look back stands behind `extern`,
// so only that word is looked back from: ahead of it, every place in a long
// run of spaces would read the whole run again.
const INSTANTIATION =
  /extern(?<=(?:^|[;{}#\n])[^\S\n]*(?:__extension__[^\S\n]+)?extern)\s+template\b/g;
// A backslash that joins a line to the next.
const SPLICE = /\\[ \t\f\v]*\r?\n/g;

/**
 * Whether a place in a C or C++ file stands in an `extern template` statement,
 * which declares nothing of its own. Comments, literals and directives are not
 * read as code. The file is read once, whatever is asked of it afterwards.
 */
export function inExternTemplate(content: string): (index: number) => boolean {
  // Joined lines keep their places, so a directive still hides all of its own.
  const { statements } = readSource(
    content.replace(SPLICE, (splice) => " ".repeat(splice.length)),
  );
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
    language === "csharp" ? CSHARP_NODES : [...C_NODES, ...OBJC_NODES],
  ) as Node[];
  if (language === "csharp") return nodes.flatMap(csharpDeclarations);
  return nodes.flatMap((node) =>
    OBJC_NODES.includes(node.type)
      ? objcDeclarations(node)
      : cDeclarations(node),
  );
}
