import { readFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { parentPort } from "node:worker_threads";
import type {
  SourceAnalysisDiagnosticV2,
  SourceAnalysisRangeV2,
  SourceAnalysisUncoveredRangeV2,
  SourceSymbolAnalysisV2,
  SourceSymbolKind,
} from "@getkibi/plugin-sdk";
import { Language, Parser, Query } from "web-tree-sitter";
import type { Node, QueryMatch, Tree } from "web-tree-sitter";
import type { TreeSitterLanguage } from "./catalog.js";
import {
  type CFamilyDeclaration,
  cFamilyDeclarations,
  inExternTemplate,
  localVariable,
  locatorText,
} from "./declarations-cfamily.js";
import { collectElixirCandidates } from "./declarations-elixir.js";
import { objcScopes } from "./declarations-objc.js";
import {
  type DeclarationLanguage,
  isDeclarationLanguage,
  luaOmission,
  powershellOmission,
  readDeclaration,
} from "./declarations.js";
import { LanguagePackError, grammarSource } from "./language-packs.js";
import {
  type Contained,
  classBodies,
  contain,
  doubtedHeads,
  isMacro,
  keepsListed,
  macroCall,
  pairedMacros,
  pastClassHeads,
  pastLoneMacros,
  skeleton,
} from "./macro-reading.js";
import { macroBodies, objcClasses, readObjc } from "./objc-reading.js";
import { blankForParsing, readSource } from "./preprocessor-idioms.js";
import {
  type Conditional,
  type DeadBranch,
  conditionals,
  deadBranches,
  exclusive,
  passTexts,
} from "./preprocessor-passes.js";
import {
  type ReferenceRead,
  type ReferenceRequest,
  extractReferences,
  isReferenceLanguage,
} from "./references.js";
import {
  type DefinitionCandidate,
  type Omission,
  ancestorsOf,
  clauseRanges,
  namedChildren,
  normalizeTypeText,
  splitQualified,
} from "./syntax.js";

const MAX_SYMBOLS = 10_000;
const QUERY_MATCH_LIMIT = 16_384;
const MAX_DIAGNOSTICS = 64;
/** The code of a part or name a macro keeps from being read. */
const MACRO_UNREAD = "TREESITTER_MACRO_UNREAD";
const DECORATOR_OMISSION_CODE = "TREESITTER_DECORATOR_EXPANSION_UNAVAILABLE";
const DECORATOR_OMISSION_REASON = "decorator-may-alter-or-create-declarations";

interface AnalysisWorkerInput {
  readonly id: number;
  readonly language: TreeSitterLanguage;
  readonly content: string;
  /** The analyzed file, where its name changes what the syntax means. */
  readonly path?: string;
  readonly performanceTimingEnabled?: boolean;
  /** Present for a reference read instead of a symbol analysis. */
  readonly references?: ReferenceRequest;
}

interface AnalysisWorkerTimings {
  readonly parserInitializationWallMs: number;
  readonly parseWallMs: number;
  readonly analysisWallMs: number;
  readonly totalAnalysisWallMs: number;
}

interface AnalysisWorkerSuccess {
  readonly ok: true;
  readonly status: "ok" | "partial";
  readonly symbols: readonly SourceSymbolAnalysisV2[];
  readonly diagnostics: readonly SourceAnalysisDiagnosticV2[];
  readonly uncoveredRanges: readonly SourceAnalysisUncoveredRangeV2[];
  readonly performanceTimings?: AnalysisWorkerTimings;
}

interface AnalysisWorkerFailure {
  readonly ok: false;
  readonly code: string;
  readonly message: string;
}

type AnalysisWorkerResult = AnalysisWorkerSuccess | AnalysisWorkerFailure;

interface CandidateContext {
  readonly javaPackageSegments: readonly string[];
  readonly csharpFileScopedNamespaceSegments: readonly string[];
  readonly cppClassNames: ReadonlySet<string>;
}

const CONTAINER_NODE_TYPES: Readonly<
  Partial<Record<TreeSitterLanguage, ReadonlySet<string>>>
> = {
  java: new Set([
    "class_declaration",
    "interface_declaration",
    "enum_declaration",
    "record_declaration",
  ]),
  csharp: new Set([
    "namespace_declaration",
    "file_scoped_namespace_declaration",
    "class_declaration",
    "struct_declaration",
    "interface_declaration",
    "record_declaration",
    "enum_declaration",
  ]),
  php: new Set([
    "namespace_definition",
    "class_declaration",
    "interface_declaration",
    "trait_declaration",
    "enum_declaration",
  ]),
  cpp: new Set([
    "namespace_definition",
    "class_specifier",
    "struct_specifier",
    "union_specifier",
    "enum_specifier",
  ]),
  objcpp: new Set([
    "namespace_definition",
    "class_specifier",
    "struct_specifier",
    "union_specifier",
    "enum_specifier",
  ]),
  ruby: new Set(["module", "class"]),
  gdscript: new Set(["class_definition"]),
  // Scoped by declarations.ts and declarations-elixir.ts.
  kotlin: new Set(),
  swift: new Set(),
  dart: new Set(),
  lua: new Set(),
  scala: new Set(),
  elixir: new Set(),
  powershell: new Set(),
  zig: new Set(),
  c: new Set(),
  bash: new Set(),
  terraform: new Set(),
  hcl: new Set(),
  prolog: new Set(),
};

const SIGNATURE_IDENTITY_LANGUAGES: ReadonlySet<TreeSitterLanguage> = new Set([
  "java",
  "csharp",
  "cpp",
  "objcpp",
  "kotlin",
  "swift",
  "scala",
  "powershell",
]);

function directChildOfType(node: Node, type: string): Node | undefined {
  for (let index = 0; index < node.childCount; index += 1) {
    const child = node.child(index);
    if (child?.type === type) return child;
  }
  return undefined;
}

function allDescendants(root: Node): Node[] {
  const result: Node[] = [];
  const pending = [root];
  while (pending.length > 0) {
    const current = pending.pop();
    /* node:coverage disable */
    if (current === undefined) break;
    /* node:coverage enable */
    result.push(current);
    for (let index = current.childCount - 1; index >= 0; index -= 1) {
      const child = current.child(index);
      if (child !== null) pending.push(child);
    }
  }
  return result;
}

// The C family nodes that are looked for. The runtime finds them far faster
// than a walk over every node of a large file.
const CLASS_NODES = ["class_specifier", "struct_specifier", "union_specifier"];
const TAG_NODES = ["struct_specifier", "union_specifier", "enum_specifier"];
const FINDING_NODES = [
  "preproc_include",
  "preproc_def",
  "preproc_function_def",
  "preproc_if",
  "preproc_ifdef",
  "preproc_else",
  "preproc_elif",
  "call_expression",
];

function rangeForNode(node: Node): SourceAnalysisRangeV2 {
  return {
    startLine: node.startPosition.row + 1,
    startColumn: node.startPosition.column,
    endLine: node.endPosition.row + 1,
    endColumn: node.endPosition.column,
  };
}

function fullSourceRange(content: string): SourceAnalysisRangeV2 {
  const lines = content.split(/\r\n|\n|\r/);
  return {
    startLine: 1,
    startColumn: 0,
    endLine: lines.length,
    /* node:coverage disable */
    endColumn: lines.at(-1)?.length ?? 0,
    /* node:coverage enable */
  };
}

function rangeKey(range: SourceAnalysisRangeV2): string {
  return `${range.startLine}:${range.startColumn}-${range.endLine}:${range.endColumn}`;
}

function nodeName(node: Node): string | undefined {
  const named = node.childForFieldName("name");
  // An anonymous namespace, struct or block has no name.
  return named === null ? undefined : named.text;
}

function candidateContext(
  language: TreeSitterLanguage,
  root: Node,
): CandidateContext {
  const descendants =
    language === "java" || language === "csharp" ? allDescendants(root) : [];
  const javaPackage =
    language === "java"
      ? descendants.find((node) => node.type === "package_declaration")
      : undefined;
  const packageName =
    javaPackage === undefined ? undefined : namedChildren(javaPackage)[0]?.text;
  const csharpFileScopedNamespace =
    language === "csharp"
      ? descendants.find(
          (node) => node.type === "file_scoped_namespace_declaration",
        )
      : undefined;
  const cppClassNames = new Set<string>();
  if (isCpp(language)) {
    for (const node of root.descendantsOfType(CLASS_NODES) as Node[]) {
      const name = node.childForFieldName("name")?.text;
      if (name !== undefined) cppClassNames.add(name);
    }
  }
  return {
    javaPackageSegments:
      packageName === undefined ? [] : splitQualified(packageName),
    csharpFileScopedNamespaceSegments:
      csharpFileScopedNamespace === undefined
        ? []
        : /* node:coverage disable */
          splitQualified(nodeName(csharpFileScopedNamespace) ?? ""),
    /* node:coverage enable */
    cppClassNames,
  };
}

function phpFileNamespace(root: Node, target: Node): string[] {
  if (
    ancestorsOf(target).some(
      (ancestor) => ancestor.type === "namespace_definition",
    )
  ) {
    return [];
  }
  let active: string[] = [];
  for (const child of namedChildren(root)) {
    if (child.startIndex > target.startIndex) break;
    if (child.type === "namespace_definition") {
      const name = nodeName(child);
      active = name === undefined ? [] : splitQualified(name);
    }
  }
  return active;
}

function rustContainer(node: Node): string | undefined {
  const ancestors = ancestorsOf(node);
  for (let index = ancestors.length - 1; index >= 0; index -= 1) {
    const ancestor = ancestors[index];
    if (ancestor?.type === "trait_item") return nodeName(ancestor);
    if (ancestor?.type === "impl_item") {
      const typeName = ancestor.childForFieldName("type")?.text;
      const traitName = ancestor.childForFieldName("trait")?.text;
      /* node:coverage disable */
      if (typeName === undefined) return traitName;
      /* node:coverage enable */
      if (traitName === undefined) return typeName;
      return `${traitName} for ${typeName}`;
    }
    if (ancestor?.type === "mod_item") return nodeName(ancestor);
  }
  return undefined;
}

/** The parameter names of each template around a node, outermost first. */
function templateParameterLists(node: Node): string[][] {
  return ancestorsOf(node)
    .filter((ancestor) => ancestor.type === "template_declaration")
    .map((template) =>
      namedChildren(
        template.childForFieldName("parameters") as Node,
        "code",
      ).map((parameter) => {
        // `class T`, `int N` and `const char *name` all end in the name.
        const named =
          parameter.childForFieldName("name") ??
          parameter.childForFieldName("declarator") ??
          namedChildren(parameter, "code").at(-1);
        return /[A-Za-z_]\w*$/.exec(named?.text ?? "")?.[0];
      }),
    )
    .map((names) => names.filter((name) => name !== undefined));
}

/** Reads the parts of a scope's name, written there or out of line. */
type ScopeParts = (
  name: Node,
  outOfLine?: true,
  before?: readonly string[],
) => string[];

/** `#0,#1...` for the arguments that give a template's own parameters back. */
function ownArguments(
  type: Node,
  lists: readonly string[],
): string | undefined {
  const written = locatorText(
    type.childForFieldName("arguments") as Node,
  ).slice(1, -1);
  if (!lists.includes(written.replaceAll("...", ""))) return undefined;
  return written
    .split(",")
    .map((one, index) => `#${index}${one.endsWith("...") ? "..." : ""}`)
    .join(",");
}

const joinedParameters = (node: Node): string[] =>
  templateParameterLists(node).map((list) => list.join(","));

const SPECIALIZED = new WeakMap<Node["tree"], ReadonlySet<string>>();

/** A scope's name without template arguments and spacing. */
const bareScope = (name: string): string =>
  name.replace(/<.*$/s, "").replace(/\s+/g, "");

/** A name's full scope as one key: enclosing namespaces and classes first. */
function scopeKey(
  declaration: Node,
  written: readonly string[],
  name: string,
): string {
  const enclosing = ancestorsOf(declaration)
    .filter((ancestor) =>
      [
        "namespace_definition",
        "class_specifier",
        "struct_specifier",
        "union_specifier",
      ].includes(ancestor.type),
    )
    .map((ancestor) => ancestor.childForFieldName("name")?.text ?? "");
  return [...[...enclosing, ...written].map(bareScope), name].join("::");
}

/**
 * The templates a file specializes by their own parameter names, which a
 * variadic primary template allows: `template <class A> struct S<A>`.
 */
function specializedByName(root: Node): ReadonlySet<string> {
  const known = SPECIALIZED.get(root.tree);
  if (known !== undefined) return known;
  const found = new Set<string>();
  for (const node of root.descendantsOfType([
    "class_specifier",
    "struct_specifier",
    "union_specifier",
  ]) as Node[]) {
    let name = node.childForFieldName("name");
    const scopes: string[] = [];
    while (name?.type === "qualified_identifier") {
      const scope = name.childForFieldName("scope");
      if (scope !== null) scopes.push(scope.text);
      name = name.childForFieldName("name");
    }
    if (name?.type !== "template_type") continue;
    const given = ownArguments(name, joinedParameters(node));
    if (given === undefined) continue;
    const bare = (name.childForFieldName("name") as Node).text;
    found.add(scopeKey(node, scopes, `${bare}<${given}>`));
  }
  SPECIALIZED.set(root.tree, found);
  return found;
}

/**
 * The parts of a C++ scope's name as one locator writes them, whatever the
 * spacing and comments. Out of line, a template that gives its own parameters
 * back, as `Box<T>` does in `template <class T> void Box<T>::put(T)`, is
 * `Box`, unless the file specializes the template that way.
 */
function writtenScope(declaration: Node): ScopeParts {
  const lists = joinedParameters(declaration);
  const parts: ScopeParts = (name, outOfLine, before = []) => {
    if (name.type === "qualified_identifier") {
      const scope = name.childForFieldName("scope");
      const inner = name.childForFieldName("name") as Node;
      const head = scope === null ? [] : parts(scope, outOfLine, before);
      return [...head, ...parts(inner, outOfLine, [...before, ...head])];
    }
    if (name.type === "nested_namespace_specifier")
      return namedChildren(name, "code").flatMap((part) => parts(part));
    if (name.type === "template_type" && outOfLine) {
      const own = ownArguments(name, lists);
      const bare = (name.childForFieldName("name") as Node).text;
      if (
        own !== undefined &&
        !specializedByName(declaration.tree.rootNode).has(
          scopeKey(declaration, before, `${bare}<${own}>`),
        )
      )
        return [bare];
    }
    return [locatorText(name)];
  };
  return parts;
}

function cppOutOfLineSegments(node: Node, written?: ScopeParts): string[] {
  // A function names its scopes in its declarator, a type in its name.
  let declarator =
    node.childForFieldName("declarator") ?? node.childForFieldName("name");
  // `void (A::f)()` names its scopes inside the parentheses.
  if (declarator?.type === "parenthesized_declarator")
    declarator = namedChildren(declarator, "code").at(-1) ?? null;
  if (declarator === null || declarator.type !== "qualified_identifier")
    return [];
  const visit = (current: Node): string[] => {
    if (current.type !== "qualified_identifier") return [current.text];
    const scope = current.childForFieldName("scope");
    const name = current.childForFieldName("name");
    return [
      ...(scope === null ? [] : visit(scope)),
      /* node:coverage disable */
      ...(name === null ? [] : visit(name)),
      /* node:coverage enable */
    ];
  };
  const parts = written ? written(declarator, true) : visit(declarator);
  /* node:coverage disable */
  return parts.length > 1 ? parts.slice(0, -1) : [];
  /* node:coverage enable */
}

function scopeSegments(
  language: TreeSitterLanguage,
  root: Node,
  definitionNode: Node,
  context: CandidateContext,
  written?: ScopeParts,
): string[] {
  const ancestors = ancestorsOf(definitionNode);
  const scopes: string[] = [];
  if (language === "python") {
    for (const ancestor of ancestors) {
      if (["class_definition", "function_definition"].includes(ancestor.type)) {
        const name = nodeName(ancestor);
        if (name !== undefined) scopes.push(name);
      }
    }
  } else if (language === "rust") {
    for (const ancestor of ancestors) {
      if (ancestor.type === "mod_item") {
        const name = nodeName(ancestor);
        if (name !== undefined) scopes.push(name);
      }
    }
    const container = rustContainer(definitionNode);
    if (container !== undefined && !scopes.includes(container))
      scopes.push(container);
  } else if (language === "go") {
    const receiver = definitionNode.childForFieldName("receiver");
    const receiverType =
      receiver?.descendantsOfType("type_identifier")[0]?.text;
    if (receiverType !== undefined) scopes.push(receiverType);
  } else if (
    isObjc(language) &&
    /^(?:method|property)_/.test(definitionNode.type)
  ) {
    // Only members stand in a class; a C function written there is global.
    return objcScopes(ancestors);
  } else {
    for (const ancestor of ancestors) {
      if (!CONTAINER_NODE_TYPES[language]?.has(ancestor.type)) continue;
      const name = ancestor.childForFieldName("name");
      if (name !== null)
        scopes.push(...(written?.(name) ?? splitQualified(name.text)));
    }
    if (language === "java") scopes.unshift(...context.javaPackageSegments);
    if (language === "csharp")
      scopes.unshift(...context.csharpFileScopedNamespaceSegments);
    if (language === "php")
      scopes.unshift(...phpFileNamespace(root, definitionNode));
    if (isCpp(language)) {
      const outOfLine = cppOutOfLineSegments(definitionNode, written);
      if (outOfLine.length > 0) {
        const current = scopes.join(".");
        const prefix = outOfLine.join(".");
        if (current.length === 0) scopes.push(...outOfLine);
        else if (prefix !== current && !prefix.startsWith(`${current}.`)) {
          scopes.push(...outOfLine);
        } else if (prefix.startsWith(`${current}.`)) {
          scopes.push(...outOfLine.slice(scopes.length));
        }
      }
    }
  }
  return scopes;
}

function typeDeclaratorSuffix(node: Node): string | undefined {
  if (
    ["function_declarator", "abstract_function_declarator"].includes(node.type)
  ) {
    return undefined;
  }
  const child = node.childForFieldName("declarator");
  const suffix = child === null ? "" : typeDeclaratorSuffix(child);
  if (suffix === undefined) return undefined;
  if (
    ["pointer_declarator", "abstract_pointer_declarator"].includes(node.type)
  ) {
    const qualifiers = namedChildren(node)
      .filter((item) => item.type === "type_qualifier")
      .map((item) => item.text)
      .join(" ");
    return `*${qualifiers}${qualifiers.length > 0 && suffix.length > 0 ? " " : ""}${suffix}`;
  }
  // `int &&r` is a reference_declarator whose first token is `&&`.
  if (node.type === "reference_declarator")
    return `${node.child(0)?.type === "&&" ? "&&" : "&"}${suffix}`;
  if (["array_declarator", "abstract_array_declarator"].includes(node.type)) {
    return `[]${suffix}`;
  }
  // `int (*p)`: the parentheses only group the declarator inside them.
  if (
    ["parenthesized_declarator", "abstract_parenthesized_declarator"].includes(
      node.type,
    )
  ) {
    const inner = namedChildren(node)[0];
    return inner === undefined ? "" : typeDeclaratorSuffix(inner);
  }
  return suffix;
}

function signatureFor(
  language: TreeSitterLanguage,
  definitionNode: Node,
  // Leaves the comments of a parameter's type out of it.
  uncommented = false,
): string | undefined {
  const parameters = definitionNode.childForFieldName("parameters");
  if (parameters === null) return undefined;
  const parameterTypes: string[] = [];
  // C# `params T[] name` puts its type and name on the parameter list itself.
  const paramsName = parameters.childForFieldName("name");
  for (const parameter of namedChildren(parameters)) {
    if (paramsName !== null && parameter.id === paramsName.id) continue;
    if (parameter.previousSibling?.type === "params") {
      parameterTypes.push(`params ${normalizeTypeText(parameter.text)}`);
      continue;
    }
    if (
      [
        "comment",
        "block_comment",
        "line_comment",
        "attribute_list",
        "marker_annotation",
        "modifiers",
        "parameter_list",
      ].includes(parameter.type)
    ) {
      continue;
    }
    if (parameter.type === "variadic_parameter") {
      parameterTypes.push("...");
      continue;
    }
    const typeNode = parameter.childForFieldName("type");
    // GDScript's `a := 1` puts the `:=` token itself in the type field.
    if (typeNode !== null && typeNode.type !== "inferred_type") {
      const declarator = parameter.childForFieldName("declarator");
      const suffix =
        declarator === null ? "" : typeDeclaratorSuffix(declarator);
      if (suffix === undefined) return undefined;
      // C++ cv-qualifiers and the C# modifiers that overloads differ by.
      const qualifiers = namedChildren(parameter)
        .filter(
          (item) =>
            item.type === "type_qualifier" ||
            (item.type === "modifier" &&
              ["ref", "out", "in", "readonly"].includes(item.text)),
        )
        .map((item) => item.text);
      const qualifierPrefix =
        qualifiers.length > 0 ? `${qualifiers.join(" ")} ` : "";
      parameterTypes.push(
        `${qualifierPrefix}${normalizeTypeText(uncommented ? typeNode : typeNode.text)}${suffix}`,
      );
      continue;
    }
    if (language === "php") {
      parameterTypes.push("?");
      continue;
    }
    return undefined;
  }
  // C/C++ `f(int, ...)`: the ellipsis is a bare token, not a parameter.
  if (directChildOfType(parameters, "...") !== undefined)
    parameterTypes.push("...");
  let signature = `(${parameterTypes.join(",")})`;
  if (isCpp(language)) {
    const qualifiers = namedChildren(definitionNode);
    const cvQualifiers = qualifiers
      .filter((node) => node.type === "type_qualifier")
      .map((node) => node.text)
      .join(" ");
    const referenceQualifier = qualifiers.find(
      (node) => node.type === "ref_qualifier",
    )?.text;
    if (cvQualifiers.length > 0) signature += ` ${cvQualifiers}`;
    if (referenceQualifier !== undefined) {
      signature += `${cvQualifiers.length > 0 ? "" : " "}${referenceQualifier}`;
    }
  }
  return signature;
}

function classifyDefinition(
  language: TreeSitterLanguage,
  captureName: string,
  node: Node,
  scopes: readonly string[],
  context: CandidateContext,
): SourceSymbolKind | undefined {
  if (captureName === "definition.module") return undefined;
  if (
    captureName === "definition.property" ||
    captureName === "definition.field"
  )
    return "property";
  if (captureName === "definition.constant") return "variable";
  if (captureName === "definition.interface") return "interface";
  if (captureName === "definition.type") {
    if (
      [
        "enum_declaration",
        "enum_specifier",
        "enum_item",
        "enum_definition",
      ].includes(node.type)
    )
      return "enum";
    if (language === "go" && node.type === "type_spec") {
      const declaredType = node.childForFieldName("type")?.type;
      if (declaredType === "interface_type") return "interface";
      if (declaredType === "struct_type") return "class";
    }
    return "type";
  }
  if (captureName === "definition.class") {
    if (language === "rust") {
      if (node.type === "enum_item") return "enum";
      if (["type_item", "union_item"].includes(node.type)) return "type";
      return "class";
    }
    // Go types and C-family enums are captured as definition.type.
    return "class";
  }
  if (
    captureName === "definition.function" ||
    captureName === "definition.method"
  ) {
    if (language === "php" && node.type === "method_declaration")
      return "method";
    if (language === "ruby" || language === "gdscript")
      return scopes.length > 0 ? "method" : "function";
    if (isCpp(language)) {
      const inClass = ancestorsOf(node).some((ancestor) =>
        ["class_specifier", "struct_specifier", "union_specifier"].includes(
          ancestor.type,
        ),
      );
      const outOfLineTargets = cppOutOfLineSegments(node);
      if (
        inClass ||
        outOfLineTargets.some((segment) => context.cppClassNames.has(segment))
      )
        return "method";
      return "function";
    }
    if (language === "csharp" && node.type === "constructor_declaration")
      return "method";
    if (language === "java" && node.type === "constructor_declaration")
      return "method";
    if (
      language === "rust" &&
      ancestorsOf(node).some((ancestor) =>
        ["impl_item", "trait_item"].includes(ancestor.type),
      )
    ) {
      return "method";
    }
    if (captureName === "definition.method") return "method";
    return "function";
  }
  return undefined;
}

function candidateFromMatch(
  language: TreeSitterLanguage,
  content: string,
  root: Node,
  context: CandidateContext,
  captures: readonly { readonly name: string; readonly node: Node }[],
): DefinitionCandidate | undefined {
  const definition = captures.find((capture) =>
    capture.name.startsWith("definition."),
  );
  const nameCapture = captures.find((capture) => capture.name === "name");
  if (definition === undefined || nameCapture === undefined) return undefined;
  const queryNode = definition.node;
  // A declarator inside a parameter (`template<void f(int)>`, `void g(int
  // h(int))`) declares a parameter, not a function.
  if (
    isC(language) &&
    queryNode.type === "function_declarator" &&
    ancestorsOf(queryNode).some((ancestor) =>
      [
        "parameter_declaration",
        "optional_parameter_declaration",
        "template_parameter_list",
      ].includes(ancestor.type),
    )
  )
    return undefined;
  const nameNode = nameCapture.node;
  if (isDeclarationLanguage(language))
    return declaredCandidate(language, queryNode, nameNode);
  const definitionNode = sourceDefinitionNode(language, queryNode);
  const scopes = scopeSegments(language, root, queryNode, context);
  const kind = classifyDefinition(
    language,
    definition.name,
    queryNode,
    scopes,
    context,
  );
  const isCsharpDestructor =
    language === "csharp" && queryNode.type === "destructor_declaration";
  const name = isCsharpDestructor ? `~${nameNode.text}` : nameNode.text;
  if (kind === undefined || name.length === 0) return undefined;

  let typePrefix = "";
  if (isC(language)) {
    if (queryNode.type === "type_definition") {
      typePrefix = "typedef.";
    } else {
      const [tag] = queryNode.descendantsOfType(TAG_NODES) as Node[];
      if (tag) typePrefix = `${tag.type.replace("_specifier", "")}.`;
    }
  }
  const baseQualifiedName = `${typePrefix}${[...scopes, name].join(".")}`;
  const signature =
    kind === "function" || kind === "method"
      ? signatureFor(language, queryNode)
      : undefined;
  const containerName = scopes.at(-1);
  const destructorMarker = isCsharpDestructor
    ? directChildOfType(queryNode, "~")
    : undefined;
  const nameRange = isCsharpDestructor
    ? {
        /* node:coverage disable */
        startLine:
          (destructorMarker?.startPosition ?? queryNode.startPosition).row + 1,
        startColumn: (
          destructorMarker?.startPosition ?? queryNode.startPosition
        ).column,
        /* node:coverage enable */
        endLine: nameNode.endPosition.row + 1,
        endColumn: nameNode.endPosition.column,
      }
    : undefined;
  return {
    name,
    kind,
    nativeKind: queryNode.type,
    definitionNode,
    nameNode,
    ...(nameRange === undefined ? {} : { nameRange }),
    baseQualifiedName,
    qualifiedName: baseQualifiedName,
    ...(signature === undefined ? {} : { signature }),
    ...(containerName === undefined ? {} : { containerName }),
    isDefinition:
      queryNode.type === "function_definition" ||
      ancestorsOf(queryNode).some(
        (ancestor) => ancestor.type === "function_definition",
      ),
  };
}

function declaredCandidate(
  language: DeclarationLanguage,
  queryNode: Node,
  capturedName: Node,
): DefinitionCandidate | undefined {
  const declaration = readDeclaration(language, queryNode, capturedName);
  if (declaration === undefined || declaration.name.length === 0)
    return undefined;
  const definitionNode = declaration.node ?? queryNode;
  const baseQualifiedName = [
    ...declaration.scopes,
    declaration.locatorName ?? declaration.name,
  ].join(".");
  const containerName = declaration.scopes.at(-1);
  return {
    name: declaration.name,
    kind: declaration.kind,
    nativeKind: declaration.nativeKind ?? queryNode.type,
    definitionNode,
    nameNode: declaration.nameNode ?? capturedName,
    baseQualifiedName,
    qualifiedName: baseQualifiedName,
    ...(declaration.signature === undefined
      ? {}
      : { signature: declaration.signature }),
    ...(containerName === undefined ? {} : { containerName }),
    isDefinition: true,
  };
}

function sourceDefinitionNode(
  language: TreeSitterLanguage,
  queryNode: Node,
): Node {
  if (!isC(language) || queryNode.type !== "function_declarator") {
    return queryNode;
  }
  const ancestors = ancestorsOf(queryNode);
  const functionDefinition = [...ancestors]
    .reverse()
    .find((node) => node.type === "function_definition");
  if (functionDefinition !== undefined) return functionDefinition;
  const declaration = [...ancestors]
    .reverse()
    .find((node) => ["declaration", "field_declaration"].includes(node.type));
  /* node:coverage disable */
  return declaration ?? queryNode;
  /* node:coverage enable */
}

// The words a text needs for specifiers to stand before a conversion function
// that is defined outside its class.
const SPECIFIER_WORD =
  /\b(?:inline|__inline|__inline__|__forceinline|constexpr|consteval|static|extern|explicit)\b/;

/** Where the specifiers before the declaration at an offset start. */
type SpecifierStarts = ReadonlyMap<
  number,
  { readonly startLine: number; readonly startColumn: number }
>;

let lastConversions:
  | [string, string, Map<number, number>, SpecifierStarts]
  | undefined;

/**
 * The C++ text the grammar is given without the specifiers before its
 * conversions defined outside their class, and where they stood. Every listing
 * of a file asks this of the same text.
 */
function conversionsIn(content: string) {
  if (lastConversions?.[0] !== content) {
    const found = new Map<number, number>();
    const text =
      SPECIFIER_WORD.test(content) &&
      /\boperator\b/.test(content) &&
      content.includes("::")
        ? blankForParsing(content, "cpp", false, found)
        : content;
    // In one pass: they are found in the order they stand in.
    const starts = new Map<
      number,
      { startLine: number; startColumn: number }
    >();
    let [startLine, lineStart, at] = [1, 0, 0];
    for (const [declaration, from] of found) {
      for (; at < from; at += 1)
        if (content[at] === "\n")
          [startLine, lineStart] = [startLine + 1, at + 1];
      starts.set(declaration, { startLine, startColumn: from - lineStart });
    }
    lastConversions = [content, text, found, starts];
  }
  const [, text, specifiers, starts] = lastConversions;
  return { text, specifiers, starts };
}

/** A conversion function with the lines of the specifiers before it. */
function fromSpecifiers(
  starts: SpecifierStarts,
  candidate: DefinitionCandidate,
): DefinitionCandidate {
  const start = starts.get(candidate.definitionNode.startIndex);
  return start === undefined
    ? candidate
    : {
        ...candidate,
        range: { ...rangeForNode(candidate.definitionNode), ...start },
      };
}

/** A declaration `declarations-cfamily.ts` reads, placed like a queried one. */
function cFamilyCandidate(
  language: TreeSitterLanguage,
  root: Node,
  context: CandidateContext,
  found: CFamilyDeclaration,
): DefinitionCandidate | undefined {
  const scopes = scopeSegments(
    language,
    root,
    found.node,
    context,
    isCpp(language) ? writtenScope(found.node) : undefined,
  );
  const kind =
    found.kind === "callable"
      ? classifyDefinition(
          language,
          "definition.function",
          found.node,
          scopes,
          context,
        )
      : found.kind;
  if (kind === undefined) return undefined;
  const signature =
    found.signatureNode === undefined
      ? // An Objective-C method and its class twin stay two declarations.
        found.sign && `${found.sign}${found.name}`
      : signatureFor(language, found.signatureNode, true);
  const locatorName = found.indexer
    ? `${found.locatorName}[${signature?.slice(1, -1)}]`
    : (found.locatorName ?? found.name);
  const baseQualifiedName = `${found.prefix ?? ""}${[...scopes, locatorName].join(".")}`;
  const containerName = scopes.at(-1);
  const definitionNode = sourceDefinitionNode(language, found.node);
  return {
    name: found.name,
    kind,
    nativeKind: found.node.type,
    definitionNode,
    nameNode: found.nameNode,
    ...(found.nameStart === undefined
      ? {}
      : {
          nameRange: {
            ...rangeForNode(found.nameStart),
            endLine: found.nameNode.endPosition.row + 1,
            endColumn: found.nameNode.endPosition.column,
          },
        }),
    baseQualifiedName,
    qualifiedName: baseQualifiedName,
    ...(signature === undefined ? {} : { signature }),
    ...(containerName === undefined ? {} : { containerName }),
    isDefinition: [
      "function_definition",
      "method_definition",
      "class_implementation",
    ].includes(definitionNode.type),
    supplementary: true,
  };
}

const CALLABLE_KINDS: readonly SourceSymbolKind[] = ["function", "method"];

/**
 * A declaration read beside the queries can name what a queried one names. A
 * definition takes the place of the one queried declaration that only announces
 * it (`class B;`, or a member declared in its class and defined out of line),
 * so the locator stays and points at the definition.
 */
/** A range's lines, as a clause range has them. */
function linesOf(candidate: DefinitionCandidate): SourceAnalysisRangeV2 {
  return candidate.range ?? rangeForNode(candidate.definitionNode);
}

/** The lines of a declaration, or of each place it is written in. */
function partsOf(
  candidate: DefinitionCandidate,
): NonNullable<DefinitionCandidate["clauses"]> {
  return candidate.clauses ?? [linesOf(candidate)];
}

/**
 * A definition with the declarations of it written elsewhere in the file: the
 * one symbol has the lines of each, and none of the lines between them.
 */
function joined(
  definition: DefinitionCandidate,
  declarations: readonly DefinitionCandidate[],
): DefinitionCandidate {
  const all = [definition, ...declarations];
  const ranges = all.map(linesOf).sort((a, b) => a.startLine - b.startLine);
  const { clauses } = clauseRanges(
    all
      .flatMap(partsOf)
      .map(({ startLine, endLine }) => ({ startLine, endLine })),
  );
  return {
    ...definition,
    range: spanOf(ranges),
    ...(clauses === undefined ? {} : { clauses, apart: true as const }),
  };
}

function reconcileDeclarations(
  candidates: readonly DefinitionCandidate[],
): DefinitionCandidate[] {
  // One member's two locators differ only in comments, in spacing and in what its
  // template parameters are called. A queried locator keeps what was written.
  const plain = (text: string) =>
    normalizeTypeText(text.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, " ")).replace(
      / ?\. ?/g,
      ".",
    );
  const identity = (candidate: DefinitionCandidate) => {
    const name = plain(candidate.baseQualifiedName);
    if (!CALLABLE_KINDS.includes(candidate.kind)) return name;
    const parameters = templateParameterLists(candidate.definitionNode).flat();
    return parameters.reduce(
      (signature, parameter, index) =>
        signature.replace(new RegExp(`\\b${parameter}\\b`, "g"), `#${index}`),
      `${name}${plain(candidate.signature ?? "")}`,
    );
  };
  const queried = new Map<string, DefinitionCandidate[]>();
  for (const candidate of candidates) {
    if (candidate.supplementary) continue;
    const key = identity(candidate);
    const group = queried.get(key);
    if (group === undefined) queried.set(key, [candidate]);
    else group.push(candidate);
  }
  const announced = (candidate: DefinitionCandidate) =>
    CALLABLE_KINDS.includes(candidate.kind)
      ? !candidate.isDefinition
      : candidate.definitionNode.type === "class_specifier" &&
        candidate.definitionNode.childForFieldName("body") === null;
  const replaced = new Map<DefinitionCandidate, DefinitionCandidate>();
  const read = candidates.map((candidate) => {
    if (!candidate.supplementary) return candidate;
    const group = queried.get(identity(candidate));
    const first = group?.[0];
    if (
      first === undefined ||
      CALLABLE_KINDS.includes(first.kind) !==
        CALLABLE_KINDS.includes(candidate.kind)
    )
      return candidate;
    const defines =
      !CALLABLE_KINDS.includes(candidate.kind) || candidate.isDefinition;
    // Declaration and definition are one member, whatever each was taken for,
    // and it keeps the locator it had.
    const same = {
      ...candidate,
      kind: first.kind,
      baseQualifiedName: first.baseQualifiedName,
      ...(first.signature === undefined ? {} : { signature: first.signature }),
      ...(first.containerName === undefined
        ? {}
        : { containerName: first.containerName }),
    };
    if (group?.length !== 1 || !defines || !announced(first)) return same;
    const both = joined(same, [first]);
    replaced.set(first, both);
    return both;
  });
  return read.filter((candidate) => !replaced.has(candidate));
}

function uniqueByNameRange(
  candidates: readonly DefinitionCandidate[],
): DefinitionCandidate[] {
  const byRange = new Map<string, DefinitionCandidate>();
  for (const candidate of candidates) {
    const key = `${rangeKey(rangeForNode(candidate.nameNode))}:${candidate.name}`;
    const previous = byRange.get(key);
    if (
      previous === undefined ||
      (candidate.kind === "method" && previous.kind !== "method") ||
      (candidate.definitionNode.hasError === false &&
        previous.definitionNode.hasError)
    ) {
      byRange.set(key, candidate);
    }
  }
  return [...byRange.values()].sort(
    (left, right) => left.nameNode.startIndex - right.nameNode.startIndex,
  );
}

function staticHclLabel(node: Node): string | undefined {
  /* node:coverage disable */
  if (node.type !== "string_lit") return undefined;
  /* node:coverage enable */
  const value = node.text;
  /* node:coverage disable */
  if (value.length < 2 || value[0] !== '"' || value.at(-1) !== '"')
    return undefined;
  /* node:coverage enable */
  const inner = value.slice(1, -1);
  // Escapes and template directives can change label identity. This analyzer
  // keeps only unambiguous literal labels and reports the rest as uncovered.
  if (inner.includes("\\") || inner.includes("${") || inner.includes("%{"))
    return undefined;
  return inner;
}

function blockParts(block: Node): {
  readonly typeNode: Node | undefined;
  readonly typeName: string | undefined;
  readonly labels: readonly {
    readonly node: Node;
    readonly value: string | undefined;
  }[];
  readonly body: Node | undefined;
} {
  const children = namedChildren(block);
  const startIndex = children.findIndex(
    (child) => child.type === "block_start",
  );
  /* node:coverage disable */
  const header = startIndex < 0 ? children : children.slice(0, startIndex);
  /* node:coverage enable */
  const typeNode = header.find((child) => child.type === "identifier");
  const labels = header
    .filter((child) => child.type === "string_lit")
    .map((node) => ({ node, value: staticHclLabel(node) }));
  const body = children.find((child) => child.type === "body");
  return {
    typeNode,
    typeName: typeNode?.text,
    labels,
    body,
  };
}

function terraformCandidate(
  block: Node,
  typeName: string,
  labels: readonly {
    readonly node: Node;
    readonly value: string | undefined;
  }[],
): DefinitionCandidate | undefined {
  const staticLabels = labels.map((label) => label.value);
  if (staticLabels.some((label) => label === undefined)) return undefined;
  const values = staticLabels as string[];
  const nameNode = labels.at(-1)?.node;
  const name = values.at(-1);
  /* node:coverage disable */
  if (nameNode === undefined || name === undefined) return undefined;
  /* node:coverage enable */
  const baseQualifiedName = `terraform:${typeName}[${values.map((label) => JSON.stringify(label)).join(",")}]`;
  return {
    name,
    kind: "unknown",
    nativeKind: `terraform:block:${typeName}`,
    definitionNode: block,
    nameNode,
    baseQualifiedName,
    qualifiedName: baseQualifiedName,
    isDefinition: false,
  };
}

function hclCandidate(block: Node): DefinitionCandidate | undefined {
  const parts = blockParts(block);
  /* node:coverage disable */
  if (parts.typeName === undefined || parts.labels.length === 0)
    return undefined;
  /* node:coverage enable */
  const values = parts.labels.map((label) => label.value);
  if (values.some((label) => label === undefined)) return undefined;
  const staticLabels = values as string[];
  const nameNode = parts.labels.at(-1)?.node;
  const name = staticLabels.at(-1);
  /* node:coverage disable */
  if (nameNode === undefined || name === undefined) return undefined;
  /* node:coverage enable */
  const baseQualifiedName = `hcl:${JSON.stringify([parts.typeName, ...staticLabels])}`;
  return {
    name,
    kind: "unknown",
    nativeKind: `hcl:block:${parts.typeName}`,
    definitionNode: block,
    nameNode,
    baseQualifiedName,
    qualifiedName: baseQualifiedName,
    isDefinition: false,
  };
}

function terraformLocalCandidate(
  attribute: Node,
): DefinitionCandidate | undefined {
  const nameNode = namedChildren(attribute).find(
    (child) => child.type === "identifier",
  );
  /* node:coverage disable */
  if (nameNode === undefined || nameNode.text.length === 0) return undefined;
  /* node:coverage enable */
  const baseQualifiedName = `terraform:local[${JSON.stringify(nameNode.text)}]`;
  return {
    name: nameNode.text,
    kind: "variable",
    nativeKind: "terraform:local_attribute",
    definitionNode: attribute,
    nameNode,
    baseQualifiedName,
    qualifiedName: baseQualifiedName,
    containerName: "locals",
    isDefinition: false,
  };
}

function topLevelBlocks(root: Node): Node[] {
  const top = namedChildren(root).find((node) => node.type === "body");
  return top === undefined
    ? []
    : namedChildren(top).filter((node) => node.type === "block");
}

function terraformCandidatesFromMatches(
  matches: readonly {
    readonly captures: readonly {
      readonly name: string;
      readonly node: Node;
    }[];
  }[],
): DefinitionCandidate[] {
  const candidates: DefinitionCandidate[] = [];
  const blockDefinitions = new Set([
    "definition.resource",
    "definition.data",
    "definition.module",
    "definition.variable",
    "definition.output",
  ]);
  for (const match of matches) {
    const definition = match.captures.find((capture) =>
      capture.name.startsWith("definition."),
    );
    if (definition === undefined) continue;
    if (definition.name === "definition.local") {
      const local = terraformLocalCandidate(definition.node);
      if (local !== undefined) candidates.push(local);
      continue;
    }
    /* node:coverage disable */
    if (!blockDefinitions.has(definition.name)) continue;
    /* node:coverage enable */
    const block = definition.node;
    const parts = blockParts(block);
    /* node:coverage disable */
    if (parts.typeName === undefined) continue;
    /* node:coverage enable */
    const candidate = terraformCandidate(block, parts.typeName, parts.labels);
    if (candidate !== undefined) candidates.push(candidate);
  }
  return candidates;
}

function collectHclCandidates(
  root: Node,
  language: "terraform" | "hcl",
  matches: readonly {
    readonly captures: readonly {
      readonly name: string;
      readonly node: Node;
    }[];
  }[],
  omissions: Omission[],
): DefinitionCandidate[] {
  const candidates =
    language === "terraform" ? terraformCandidatesFromMatches(matches) : [];
  const matchedBlocks = new Set(
    matches.flatMap((match) =>
      match.captures
        .filter((capture) =>
          language === "hcl"
            ? capture.name === "definition.block"
            : [
                "definition.resource",
                "definition.data",
                "definition.module",
                "definition.variable",
                "definition.output",
              ].includes(capture.name),
        )
        .map((capture) => capture.node.startIndex),
    ),
  );
  const matchedLocals = new Set(
    candidates
      .filter(
        (candidate) => candidate.nativeKind === "terraform:local_attribute",
      )
      .map((candidate) => candidate.nameNode.startIndex),
  );
  for (const block of topLevelBlocks(root)) {
    const parts = blockParts(block);
    /* node:coverage disable */
    if (parts.typeName === undefined) {
      omissions.push({
        node: block,
        code: "TREESITTER_HCL_BLOCK_TYPE_UNAVAILABLE",
        message: "A top-level configuration block has no static type label.",
        reason: "hcl-block-type-unavailable",
      });
      continue;
    }
    /* node:coverage enable */
    if (language === "hcl") {
      if (parts.labels.length === 0) {
        omissions.push({
          node: block,
          code: "TREESITTER_HCL_UNLABELED_BLOCK_OMITTED",
          message: "Unlabeled HCL blocks are not assigned a source identity.",
          reason: "unlabeled-hcl-block-omitted",
        });
      } else {
        // The HCL query captures every root block, so a labeled block
        // without a candidate has a dynamic or escaped label.
        const candidate = hclCandidate(block);
        if (candidate === undefined) {
          omissions.push({
            node: block,
            code: "TREESITTER_HCL_DYNAMIC_LABEL_OMITTED",
            message:
              "HCL labels must be static unescaped string literals to receive an identity.",
            reason: "hcl-dynamic-or-escaped-label-omitted",
          });
        } else {
          candidates.push(candidate);
        }
      }
      const nestedBlocks = allDescendants(block).filter(
        (node) => node.type === "block" && node.startIndex !== block.startIndex,
      );
      for (const nested of nestedBlocks) {
        omissions.push({
          node: nested,
          code: "TREESITTER_HCL_NESTED_BLOCK_OMITTED",
          message:
            "Nested HCL blocks are not emitted as top-level source identities.",
          reason: "nested-hcl-block-omitted",
        });
      }
      continue;
    }

    // Blocks that configure Terraform itself or refactor state declare no
    // addressable object, so they are neither symbols nor gaps. Nested
    // blocks (ingress, validation, lifecycle, dynamic) are arguments of the
    // block that holds them, never addressable on their own, so they belong
    // to its symbol and are no gap either.
    const metadataBlocks = new Set([
      "provider",
      "terraform",
      "moved",
      "import",
      "removed",
      "check",
    ]);
    if (metadataBlocks.has(parts.typeName)) continue;
    if (parts.typeName === "locals") {
      // A locals block holds attributes only; a block inside it is not read.
      for (const nested of allDescendants(block).filter(
        (node) => node.type === "block" && node.startIndex !== block.startIndex,
      )) {
        omissions.push({
          node: nested,
          code: "TREESITTER_TERRAFORM_NESTED_BLOCK_OMITTED",
          message: "A block inside locals is not read as a local value.",
          reason: "nested-terraform-block-omitted",
        });
      }
      const body = parts.body;
      /* node:coverage disable */
      const attributes = body === undefined ? [] : namedChildren(body);
      /* node:coverage enable */
      for (const attribute of attributes) {
        if (attribute.type !== "attribute") continue;
        if (attribute.hasError) {
          omissions.push({
            node: attribute,
            code: "TREESITTER_TERRAFORM_LOCAL_PARSE_ERROR",
            message: "A local value declaration contains incomplete syntax.",
            reason: "terraform-local-parse-error",
          });
          continue;
        }
        const nameNode = namedChildren(attribute).find(
          (child) => child.type === "identifier",
        );
        if (nameNode !== undefined && !matchedLocals.has(nameNode.startIndex)) {
          omissions.push({
            node: attribute,
            code: "TREESITTER_TERRAFORM_LOCAL_QUERY_CAPTURE_MISSING",
            message:
              "The Terraform locals query did not capture a supported local attribute.",
            reason: "terraform-local-query-capture-missing",
          });
        }
      }
      continue;
    }
    const knownBlocks = new Set([
      "resource",
      "data",
      "module",
      "variable",
      "output",
      "provider",
      "terraform",
      "locals",
    ]);
    if (!knownBlocks.has(parts.typeName)) {
      omissions.push({
        node: block,
        code: "TREESITTER_TERRAFORM_BLOCK_UNCLASSIFIED",
        message: `Terraform block '${parts.typeName}' is outside the structural catalog.`,
        reason: "unclassified-terraform-block-omitted",
      });
      continue;
    }
    const expectedLabels = ["resource", "data"].includes(parts.typeName)
      ? 2
      : 1;
    if (parts.labels.length !== expectedLabels) {
      omissions.push({
        node: block,
        code: "TREESITTER_TERRAFORM_LABEL_COUNT_UNSUPPORTED",
        message: `Terraform '${parts.typeName}' blocks require ${expectedLabels} static label${expectedLabels === 1 ? "" : "s"} for structural identity.`,
        reason: "terraform-label-count-unsupported",
      });
      continue;
    }
    if (parts.labels.some((label) => label.value === undefined)) {
      omissions.push({
        node: block,
        code: "TREESITTER_TERRAFORM_DYNAMIC_LABEL_OMITTED",
        message:
          "Terraform labels must be static unescaped string literals to receive an identity.",
        reason: "terraform-dynamic-or-escaped-label-omitted",
      });
      continue;
    }
    if (!matchedBlocks.has(block.startIndex)) {
      omissions.push({
        node: block,
        code: "TREESITTER_TERRAFORM_QUERY_CAPTURE_MISSING",
        message:
          "The Terraform structural query did not capture a supported block.",
        reason: "terraform-structural-query-capture-missing",
      });
    }
  }
  return candidates;
}

/** Text of a Prolog atom, without the quotes of a quoted atom. */
function prologAtomText(node: Node): string {
  const text = node.text;
  return text.length >= 2 && text.startsWith("'") && text.endsWith("'")
    ? text.slice(1, -1).replaceAll("''", "'")
    : text;
}

function prologArguments(term: Node): Node[] {
  const list = term.childForFieldName("arguments");
  /* node:coverage disable */
  return list === null
    ? []
    : namedChildren(list).filter((child) => child.type !== "comment");
  /* node:coverage enable */
}

function prologOperator(term: Node): string | undefined {
  return term.childForFieldName("operator")?.text;
}

/** `Name(Args)` or a bare atom, as name, arity and the name node. */
function prologCallable(
  term: Node,
): { name: string; arity: number; nameNode: Node } | undefined {
  if (term.type === "parenthesized_term") {
    const inner = namedChildren(term).find((child) => child.type !== "comment");
    /* node:coverage disable */
    return inner === undefined ? undefined : prologCallable(inner);
    /* node:coverage enable */
  }
  if (term.type === "atom") {
    return { name: prologAtomText(term), arity: 0, nameNode: term };
  }
  if (term.type === "compound_term") {
    const functor = term.childForFieldName("functor");
    /* node:coverage disable */
    if (functor === null) return undefined;
    /* node:coverage enable */
    return {
      name: prologAtomText(functor),
      arity: prologArguments(term).length,
      nameNode: functor,
    };
  }
  const operator = term.childForFieldName("operator");
  if (operator === null) return undefined;
  if (term.type === "binary_operation")
    return { name: operator.text, arity: 2, nameNode: operator };
  // The grammar has binary and prefix operator terms only.
  return { name: operator.text, arity: 1, nameNode: operator };
}

interface PrologHead {
  readonly name: string;
  readonly arity: number;
  readonly nameNode: Node;
  readonly head: Node;
  readonly qualifier?: string;
}

/**
 * The predicate a clause defines. Strips a module qualifier (`m:Head`), the
 * guard of a single-sided-unification rule (`Head, Guard => Body`) and DCG
 * pushback (`Head, Pushback --> Body`); DCG rules add two arguments.
 */
function prologClauseHead(clause: Node): PrologHead | undefined {
  let head = clause.childForFieldName("head");
  const neck = clause.childForFieldName("neck")?.text;
  /* node:coverage disable */
  if (head === null) return undefined;
  /* node:coverage enable */
  if (
    (neck === "=>" || neck === "-->") &&
    head.type === "binary_operation" &&
    prologOperator(head) === ","
  ) {
    head = head.childForFieldName("left");
    /* node:coverage disable */
    if (head === null) return undefined;
    /* node:coverage enable */
  }
  const read = prologQualifiedHead(head);
  return read && neck === "-->" ? { ...read, arity: read.arity + 2 } : read;
}

/** `Head` or `Module:Head` as the predicate it names. */
function prologQualifiedHead(term: Node): PrologHead | undefined {
  let head = term;
  let qualifier: string | undefined;
  if (head.type === "binary_operation" && prologOperator(head) === ":") {
    const module = head.childForFieldName("left");
    const inner = head.childForFieldName("right");
    if (module === null || inner === null || module.type !== "atom")
      return undefined;
    qualifier = prologAtomText(module);
    head = inner;
  }
  const callable = prologCallable(head);
  if (callable === undefined) return undefined;
  return {
    ...callable,
    head,
    ...(qualifier === undefined ? {} : { qualifier }),
  };
}

/**
 * The constraints in the head of a CHR rule (`Name @ Kept \\ Removed <=> Body`
 * or `Head ==> Body`), or undefined when the clause is no rule. The rule name
 * and each `# Id` or `# passive` are not constraints.
 */
function chrRuleHeads(clause: Node): (PrologHead | undefined)[] | undefined {
  if (clause.childForFieldName("neck") !== null) return undefined;
  const rule = clause.childForFieldName("head");
  if (
    rule?.type !== "binary_operation" ||
    !["<=>", "==>"].includes(prologOperator(rule) ?? "")
  )
    return undefined;
  // One list is filled as the head is walked: spreading a list per `,` would
  // copy a wide head over and over.
  const found: (PrologHead | undefined)[] = [];
  const walk = (term: Node, module: string | undefined): void => {
    if (term.type === "parenthesized_term") {
      const inner = namedChildren(term).find(
        (child) => child.type !== "comment",
      ) as Node;
      walk(inner, module);
      return;
    }
    const operator =
      term.type === "binary_operation" ? prologOperator(term) : undefined;
    const left = term.childForFieldName("left") as Node;
    const right = term.childForFieldName("right") as Node;
    if (operator === "," || operator === "\\") {
      walk(left, module);
      walk(right, module);
    } else if (operator === "@") walk(right, module);
    else if (operator === "#") walk(left, module);
    // `m:(a, b)` qualifies each of the constraints.
    else if (operator === ":" && left.type === "atom")
      walk(right, prologAtomText(left));
    else {
      const head = prologQualifiedHead(term);
      found.push(
        head && module !== undefined ? { ...head, qualifier: module } : head,
      );
    }
  };
  walk(rule.childForFieldName("left") as Node, undefined);
  return found;
}

/** Whether a directive loads CHR or declares constraints. */
function prologUsesChr(directive: Node): boolean {
  const body = directive.childForFieldName("body");
  if (body === null) return false;
  if (body.type === "prefix_operation")
    return prologOperator(body) === "chr_constraint";
  if (body.type !== "compound_term") return false;
  const functor = body.childForFieldName("functor")?.text;
  // `:- chr_constraint(a/1).` declares as the prefix operator does.
  if (functor === "chr_constraint") return true;
  return (
    (functor === "use_module" || functor === "ensure_loaded") &&
    /\blibrary\(\s*'?chr'?\s*\)/.test(prologArguments(body)[0]?.text ?? "")
  );
}

/** The module a `:- module(Name, Exports)` directive declares. */
function prologModuleName(directive: Node): string | undefined {
  const body = directive.childForFieldName("body");
  if (body === null || body.type !== "compound_term") return undefined;
  if (body.childForFieldName("functor")?.text !== "module") return undefined;
  const name = prologArguments(body)[0];
  return name?.type === "atom" ? prologAtomText(name) : undefined;
}

/** `begin_tests(Unit)` / `begin_tests(Unit, Options)` / `end_tests(Unit)`. */
function prologTestUnitDirective(
  directive: Node,
): { kind: "begin" | "end"; unit: string; unitNode: Node } | undefined {
  const body = directive.childForFieldName("body");
  if (body === null || body.type !== "compound_term") return undefined;
  const functor = body.childForFieldName("functor")?.text;
  const args = prologArguments(body);
  const unitNode = args[0];
  if (unitNode === undefined || unitNode.type !== "atom") return undefined;
  if (functor === "begin_tests" && (args.length === 1 || args.length === 2))
    return { kind: "begin", unit: prologAtomText(unitNode), unitNode };
  if (functor === "end_tests" && args.length === 1)
    return { kind: "end", unit: prologAtomText(unitNode), unitNode };
  return undefined;
}

/**
 * Where a predicate's span starts: its first clause, or the PlDoc block
 * (`%!` lines or a `/** ... *\/` comment) directly above it. Other comments
 * between the PlDoc block and the clause, such as `% implements` lines, stay
 * inside the span.
 */
function prologDocumentationStart(clause: Node): Node {
  const run: Node[] = [];
  let below = clause;
  let previous = clause.previousNamedSibling;
  while (
    previous !== null &&
    previous.type === "comment" &&
    previous.endPosition.row >= below.startPosition.row - 1
  ) {
    run.unshift(previous);
    below = previous;
    previous = previous.previousNamedSibling;
  }
  return (
    run.find(
      (comment) =>
        comment.text.startsWith("%!") || comment.text.startsWith("/**"),
    ) ?? clause
  );
}

interface PrologGroup {
  readonly name: string;
  readonly qualifiedName: string;
  readonly kind: SourceSymbolKind;
  readonly nativeKind: string;
  readonly nameNode: Node;
  /** Its clauses in file order: never empty. */
  readonly clauses: [Node, ...Node[]];
  readonly containerName?: string;
}

/**
 * One symbol per predicate (`Name/Arity`), spanning its PlDoc block and all
 * of its clauses; a predicate whose clauses are spread over the file spans
 * from its first to its last clause. Inside a plunit unit, `test(Name)`
 * clauses become test symbols and the unit becomes a container symbol.
 */
function collectPrologCandidates(
  content: string,
  root: Node,
  omissions: Omission[],
): DefinitionCandidate[] {
  const groups = new Map<string, PrologGroup>();
  const units: DefinitionCandidate[] = [];
  let unit: { name: string; begin: Node; nameNode: Node } | undefined;
  let fileModule: string | undefined;
  const nodes = namedChildren(root);
  // Elsewhere `<=>` and `==>` are a program's own operators.
  const chr = nodes.some(
    (node) => node.type === "directive" && prologUsesChr(node),
  );
  const addPrologClause = (
    node: Node,
    head: PrologHead | undefined,
    rule: boolean,
  ): void => {
    if (head === undefined) {
      omissions.push({
        node,
        code: "TREESITTER_PROLOG_HEAD_UNSUPPORTED",
        message:
          "The clause head is not an atom, compound term or operator term, so its predicate is unknown.",
        reason: "prolog-clause-head-unsupported",
      });
      return;
    }
    const indicator = `${head.name}/${head.arity}`;
    const testName =
      unit !== undefined &&
      head.qualifier === undefined &&
      head.name === "test" &&
      (head.arity === 1 || head.arity === 2) &&
      head.head.type === "compound_term"
        ? prologArguments(head.head)[0]
        : undefined;
    // `m:p(...)` in module m's own file defines its p/N.
    const qualifier =
      head.qualifier === fileModule ? undefined : head.qualifier;
    const prefix =
      unit !== undefined
        ? `${unit.name}:`
        : qualifier !== undefined
          ? `${qualifier}:`
          : "";
    const name =
      testName === undefined
        ? head.name
        : testName.type === "atom"
          ? prologAtomText(testName)
          : testName.text;
    const qualifiedName = `${prefix}${testName === undefined ? indicator : name}`;
    const existing = groups.get(qualifiedName);
    if (existing !== undefined) {
      existing.clauses.push(node);
      return;
    }
    groups.set(qualifiedName, {
      name,
      qualifiedName,
      kind: testName !== undefined ? "method" : "function",
      nativeKind:
        testName !== undefined
          ? "plunit_test"
          : rule
            ? "chr_constraint"
            : node.childForFieldName("neck")?.text === "-->"
              ? "dcg_rule"
              : "predicate",
      nameNode: testName ?? head.nameNode,
      clauses: [node],
      ...(unit === undefined ? {} : { containerName: unit.name }),
    });
  };
  for (const node of nodes) {
    if (node.type === "directive") {
      fileModule ??= prologModuleName(node);
      const directive = prologTestUnitDirective(node);
      if (directive?.kind === "begin") {
        if (unit !== undefined) {
          omissions.push({
            node,
            code: "TREESITTER_PROLOG_TEST_UNIT_NESTED",
            message: `begin_tests(${directive.unit}) starts inside unit '${unit.name}', which plunit does not allow.`,
            reason: "prolog-test-unit-nesting",
          });
          continue;
        }
        unit = {
          name: directive.unit,
          begin: node,
          nameNode: directive.unitNode,
        };
      } else if (directive?.kind === "end") {
        if (unit === undefined || unit.name !== directive.unit) {
          omissions.push({
            node,
            code: "TREESITTER_PROLOG_TEST_UNIT_UNMATCHED",
            message: `end_tests(${directive.unit}) does not close the open test unit.`,
            reason: "prolog-test-unit-unmatched",
          });
          continue;
        }
        const range = rangeForNode(unit.begin);
        const end = rangeForNode(node);
        units.push({
          name: unit.name,
          kind: "class",
          nativeKind: "plunit_unit",
          definitionNode: unit.begin,
          nameNode: unit.nameNode,
          range: { ...range, endLine: end.endLine, endColumn: end.endColumn },
          baseQualifiedName: unit.name,
          qualifiedName: unit.name,
          isDefinition: true,
        });
        unit = undefined;
      }
      continue;
    }
    if (node.type !== "clause" || node.hasError) continue;
    // A CHR rule is a clause of each constraint in its head.
    const rule = chr ? chrRuleHeads(node) : undefined;
    for (const head of rule ?? [prologClauseHead(node)])
      addPrologClause(node, head, rule !== undefined);
  }
  if (unit !== undefined) {
    omissions.push({
      node: unit.begin,
      code: "TREESITTER_PROLOG_TEST_UNIT_UNCLOSED",
      message: `begin_tests(${unit.name}) has no matching end_tests(${unit.name}).`,
      reason: "prolog-test-unit-unclosed",
    });
  }
  // A clause that is the first of any predicate starts at its PlDoc block,
  // for every predicate it belongs to: a CHR rule with two heads has two.
  const documented = new Map(
    [...groups.values()].map(({ clauses: [first] }) => [
      first.id,
      rangeForNode(prologDocumentationStart(first)).startLine,
    ]),
  );
  const predicates = [...groups.values()].map((group): DefinitionCandidate => {
    const first = group.clauses[0];
    const start = rangeForNode(prologDocumentationStart(first));
    const end = rangeForNode(group.clauses.at(-1) as Node);
    return {
      name: group.name,
      kind: group.kind,
      nativeKind: group.nativeKind,
      definitionNode: first,
      nameNode: group.nameNode,
      range: {
        startLine: start.startLine,
        startColumn: start.startColumn,
        endLine: end.endLine,
        endColumn: end.endColumn,
      },
      baseQualifiedName: group.qualifiedName,
      qualifiedName: group.qualifiedName,
      ...clauseRanges(
        group.clauses.map((clause) => ({
          startLine:
            documented.get(clause.id) ?? rangeForNode(clause).startLine,
          endLine: rangeForNode(clause).endLine,
        })),
      ),
      ...(group.containerName === undefined
        ? {}
        : { containerName: group.containerName }),
      isDefinition: true,
    };
  });
  return [...units, ...predicates];
}

function errorRanges(root: Node, most = MAX_DIAGNOSTICS): Node[] {
  const result: Node[] = [];
  const pending = [root];
  while (pending.length > 0 && result.length < most) {
    /* node:coverage disable */
    const node = pending.pop();
    if (node === undefined) break;
    /* node:coverage enable */
    if (node.type === "ERROR" || node.isMissing) {
      result.push(node);
      continue;
    }
    for (let index = node.childCount - 1; index >= 0; index -= 1) {
      const child = node.child(index);
      if (child !== null && (child.hasError || child.isMissing))
        pending.push(child);
    }
  }
  return result;
}

/**
 * Whether a GDScript declaration's name, or that of a class around it, is only
 * a piece of what the source spells. Where the parser stops inside a word it
 * cannot read, the rest of the word touches the name.
 */
function gdscriptNameCutShort(content: string, definitionNode: Node): boolean {
  return [definitionNode, ...ancestorsOf(definitionNode)].some((node) => {
    const name = node.childForFieldName("name");
    if (name === null) return false;
    return !(
      /^[\s\u2060\u200B]?$/.test(content.charAt(name.startIndex - 1)) &&
      /^[\s\u2060\u200B(:={,;#\\]?$/.test(content.charAt(name.endIndex))
    );
  });
}

const WORD_CHARACTER = /[\p{L}\p{M}\p{N}\p{Pc}\u00B7\u200C\u200D]/u;
const WHOLE_NAME_LANGUAGES: ReadonlySet<TreeSitterLanguage> = new Set([
  "kotlin",
  "swift",
]);

/** True where `left` and `right` are two halves of one word. */
function splitsWord(content: string, index: number): boolean {
  const left = [...content.slice(Math.max(0, index - 2), index)].at(-1) ?? "";
  const right = String.fromCodePoint(content.codePointAt(index) ?? 0);
  return WORD_CHARACTER.test(left) && WORD_CHARACTER.test(right);
}

/** A grammar that knows fewer letters than a source file holds ends a name in the
 *  middle of a word and reports no error, so the name is checked against the text. */
function nameCutShort(
  content: string,
  candidate: DefinitionCandidate,
): boolean {
  const names = [
    candidate.nameNode,
    ...[candidate.definitionNode, ...ancestorsOf(candidate.definitionNode)].map(
      (node) => node.childForFieldName("name"),
    ),
  ];
  return names.some(
    (name) => name !== null && splitsWord(content, name.endIndex),
  );
}

/** `add_user_signal(...)` or `self.add_user_signal(...)`; another object's signals are not this file's. */
function addsUserSignalToSelf(node: Node): boolean {
  if (namedChildren(node)[0]?.text !== "add_user_signal") return false;
  if (node.type === "call") return true;
  const receiver = node.previousNamedSibling;
  return receiver?.text === "self" && receiver.previousNamedSibling === null;
}

function dynamicOmissions(
  language: TreeSitterLanguage,
  root: Node,
  path: string,
): Omission[] {
  const nodes = isC(language)
    ? (root.descendantsOfType(FINDING_NODES) as Node[])
    : allDescendants(root);
  const omissions: Omission[] = [];
  const add = (
    node: Node,
    code: string,
    message: string,
    reason: string,
  ): void => {
    omissions.push({ node, code, message, reason });
  };
  if (language === "rust") {
    for (const node of nodes.filter(
      (item) => item.type === "macro_invocation",
    )) {
      add(
        node,
        "TREESITTER_MACRO_EXPANSION_UNAVAILABLE",
        "Rust macro invocations are not expanded and may introduce declarations.",
        "unexpanded-macro-may-declare-symbols",
      );
    }
  } else if (language === "python") {
    for (const node of nodes.filter(
      (item) => item.type === "decorated_definition",
    )) {
      add(
        node,
        DECORATOR_OMISSION_CODE,
        "Python decorators are not evaluated and may alter or synthesize declarations.",
        DECORATOR_OMISSION_REASON,
      );
    }
    for (const node of nodes.filter(
      (item) => item.type === "class_definition",
    )) {
      const superclasses = node.childForFieldName("superclasses");
      const usesMetaclass = superclasses
        ?.descendantsOfType("keyword_argument")
        .some(
          (argument) =>
            argument.childForFieldName("name")?.text === "metaclass",
        );
      if (usesMetaclass) {
        add(
          node,
          "TREESITTER_METACLASS_EXPANSION_UNAVAILABLE",
          "Python metaclasses are not evaluated and may synthesize declarations.",
          "metaclass-may-create-declarations",
        );
      }
    }
    for (const node of nodes.filter((item) => item.type === "call")) {
      if (node.childForFieldName("function")?.text === "exec") {
        add(
          node,
          "TREESITTER_DYNAMIC_DECLARATIONS_UNAVAILABLE",
          "Python exec() may create declarations absent from the syntax tree.",
          "dynamic-exec-may-create-declarations",
        );
      }
    }
  } else if (isC(language)) {
    const preprocessor = nodes.filter((node) =>
      node.type.startsWith("preproc_"),
    );
    const macros = new Set(
      preprocessor
        .filter((node) =>
          ["preproc_def", "preproc_function_def"].includes(node.type),
        )
        .map((node) => nodeName(node))
        .filter((name): name is string => name !== undefined),
    );
    for (const node of preprocessor) {
      if (node.type === "preproc_include") {
        add(
          node,
          "TREESITTER_PREPROCESSOR_INCLUDE_UNAVAILABLE",
          "Included declarations are not loaded into this file-level analysis.",
          "preprocessor-include-not-expanded",
        );
      } else if (
        [
          "preproc_if",
          "preproc_ifdef",
          "preproc_else",
          "preproc_elif",
        ].includes(node.type)
      ) {
        add(
          node,
          "TREESITTER_PREPROCESSOR_CONDITION_UNRESOLVED",
          "Conditional compilation is not evaluated; branch declarations may be mutually exclusive.",
          "conditional-compilation-unresolved",
        );
      }
    }
    if (macros.size > 0) {
      for (const call of nodes.filter(
        (node) => node.type === "call_expression",
      )) {
        const functionNode = call.childForFieldName("function");
        if (functionNode !== null && macros.has(functionNode.text)) {
          add(
            call,
            "TREESITTER_MACRO_EXPANSION_UNAVAILABLE",
            "The invoked C/C++ macro is not expanded and may introduce declarations.",
            "macro-may-declare-symbols",
          );
        }
      }
    }
  } else if (language === "ruby") {
    const dynamicNames = new Set([
      "define_method",
      "define_singleton_method",
      "class_eval",
      "module_eval",
      "instance_eval",
      "eval",
      "alias_method",
      "attr",
      "attr_reader",
      "attr_writer",
      "attr_accessor",
    ]);
    for (const call of nodes.filter((node) => node.type === "call")) {
      const method = call.childForFieldName("method");
      if (method !== null && dynamicNames.has(method.text)) {
        add(
          call,
          "TREESITTER_RUBY_DYNAMIC_METHODS_UNAVAILABLE",
          `Ruby ${method.text} can create or alter methods that are not explicit definitions.`,
          `ruby-dynamic-${method.text}`,
        );
      }
    }
  } else if (language === "lua") {
    for (const node of nodes) {
      const found = luaOmission(node);
      if (found !== undefined) omissions.push(found);
    }
  } else if (language === "powershell") {
    for (const node of nodes) {
      const found = powershellOmission(node);
      if (found !== undefined) omissions.push(found);
    }
  } else if (language === "gdscript") {
    for (const node of nodes.filter((item) =>
      ["call", "attribute_call"].includes(item.type),
    )) {
      if (!addsUserSignalToSelf(node)) continue;
      add(
        node,
        "TREESITTER_GDSCRIPT_DYNAMIC_SIGNALS_UNAVAILABLE",
        "GDScript add_user_signal() can declare a signal at run time that no signal statement names.",
        "gdscript-add-user-signal-may-declare-signals",
      );
    }
  } else if (language === "bash") {
    for (const node of nodes.filter((item) => item.type === "command")) {
      const commandName = node.childForFieldName("name")?.text;
      /* node:coverage disable */
      if (["eval", "source", "."].includes(commandName ?? "")) {
        /* node:coverage enable */
        add(
          node,
          "TREESITTER_BASH_DYNAMIC_DECLARATIONS_UNAVAILABLE",
          `Bash ${commandName} may define functions outside the current syntax tree.`,
          `bash-dynamic-${commandName}-may-declare-functions`,
        );
      }
    }
    for (const node of nodes.filter(
      (item) => item.type === "function_definition",
    )) {
      if (
        ancestorsOf(node).some((ancestor) =>
          [
            "if_statement",
            "while_statement",
            "for_statement",
            "case_statement",
          ].includes(ancestor.type),
        )
      ) {
        add(
          node,
          "TREESITTER_BASH_CONDITIONAL_FUNCTION_UNAVAILABLE",
          "A function declaration inside control flow may not execute in this shell run.",
          "conditional-bash-function-declaration",
        );
      }
    }
  } else if (language === "kotlin") {
    for (const node of nodes) {
      if (
        node.type === "call_expression" &&
        node.namedChild(0)?.text === "context" &&
        isAmongDeclarations(node)
      ) {
        // The range takes in whatever the call was read together with. The
        // code says nothing of a parse failure: the gap stays where it is.
        add(
          outermostExpression(node),
          "TREESITTER_CONTEXT_RECEIVERS_UNREAD",
          "A context receiver list is read as a call, so the declaration it precedes may be missing.",
          "context-receivers-unread",
        );
      }
    }
    for (const node of unreadKotlinDeclarations(root, nodes, path)) {
      add(
        node,
        "TREESITTER_KOTLIN_STATEMENT_UNREAD",
        "A declaration may have been read as an expression here, so it may be missing.",
        "expression-where-declaration-expected",
      );
    }
  } else if (language === "swift") {
    for (const node of nodes) {
      // `#if`, `#elseif` and `#else` open a branch; `#endif` closes them.
      if (node.type === "directive" && /^#(?:if|else)/.test(node.text)) {
        add(
          node,
          "TREESITTER_PREPROCESSOR_CONDITION_UNRESOLVED",
          "Conditional compilation is not evaluated; branch declarations may be mutually exclusive.",
          "conditional-compilation-unresolved",
        );
      }
    }
  } else if (language === "php") {
    for (const node of nodes) {
      if (
        [
          "include_expression",
          "include_once_expression",
          "require_expression",
          "require_once_expression",
        ].includes(node.type)
      ) {
        add(
          node,
          "TREESITTER_PHP_INCLUDED_DECLARATIONS_UNAVAILABLE",
          "Included PHP files are outside this file-level analysis.",
          "php-include-may-provide-declarations",
        );
      } else if (
        node.type === "function_call_expression" &&
        node.childForFieldName("function")?.text === "eval"
      ) {
        add(
          node,
          "TREESITTER_PHP_EVAL_UNAVAILABLE",
          "PHP eval calls can create declarations that are absent from the syntax tree.",
          "php-eval-may-create-declarations",
        );
      }
    }
  }
  return omissions;
}

const KOTLIN_TOP_LEVEL = new Set([
  "ERROR",
  "block_comment",
  "class_declaration",
  "file_annotation",
  "function_declaration",
  "import",
  "line_comment",
  "object_declaration",
  "package_header",
  "property_declaration",
  "shebang",
  "type_alias",
]);

/** The words that only ever open a declaration. */
const KOTLIN_DECLARATION_WORDS = new Set([
  "class",
  "fun",
  "interface",
  "object",
  "typealias",
  "val",
  "var",
]);

/** The places where a declaration was read as something else. A `.kt` file
 *  holds only declarations at top level. A script holds statements too, but a
 *  declaration word read as a name gives it away anywhere. */
function unreadKotlinDeclarations(
  root: Node,
  nodes: readonly Node[],
  path: string,
): Node[] {
  const statements = path.endsWith(".kts")
    ? []
    : root.namedChildren.filter(
        (node): node is Node =>
          node !== null && !KOTLIN_TOP_LEVEL.has(node.type),
      );
  const names = nodes.filter(
    (node) =>
      node.type === "identifier" &&
      KOTLIN_DECLARATION_WORDS.has(node.text) &&
      // `String::class` names the class of a type.
      node.parent?.type !== "navigation_expression",
  );
  return [...statements, ...names];
}

/** The expression a node is part of, as far out as expressions go. */
function outermostExpression(node: Node): Node {
  let outer = node;
  while (
    outer.parent !== null &&
    ["assignment", "call_expression", "infix_expression"].includes(
      outer.parent.type,
    )
  )
    outer = outer.parent;
  return outer;
}

/** Whether a Kotlin expression stands where a declaration would. */
function isAmongDeclarations(node: Node): boolean {
  // A class body holds no expressions: a call there is a syntax error.
  return outermostExpression(node).parent?.type === "source_file";
}

const SPECIFIERS = new Set([
  "class_specifier",
  "struct_specifier",
  "union_specifier",
  "enum_specifier",
]);

// What the C grammar takes for the name of `enum class E` in a C++ header.
const KEYWORD_NAMES = new Set(["class", "struct"]);

const PARAMETERS_AND_TYPES = new Set([
  "parameter_declaration",
  "optional_parameter_declaration",
  "type_descriptor",
  "new_expression",
]);

const DECLARATIONS = new Set([
  "declaration",
  "field_declaration",
  "type_definition",
]);

/**
 * Whether the tree shows that a type without a body is only used. A class
 * whose head the grammar cannot read, such as `class Foo FINAL {}`, is read as
 * a declaration or a function too, so each of these asks for a reading that
 * no class definition gets.
 */
function provenUse(specifier: Node): boolean {
  const parent = specifier.parent as Node;
  if (PARAMETERS_AND_TYPES.has(parent.type)) return !parent.hasError;
  let declarator = parent.childForFieldName("declarator");
  if (declarator === null || declarator.isMissing) return false;
  if (DECLARATIONS.has(parent.type)) {
    // A brace after no `=` may open the body of the class.
    const rest = parent.text.slice(specifier.endIndex - parent.startIndex);
    const brace = rest.indexOf("{");
    return (
      !parent.hasError && (brace < 0 || /=\s*$/.test(rest.slice(0, brace)))
    );
  }
  if (parent.type !== "function_definition") return false;
  const between = (parent.children as Node[]).filter(
    (node) =>
      node.startIndex >= specifier.endIndex &&
      node.startIndex <= (declarator as Node).startIndex,
  );
  if (between.some((node) => node.hasError || node.isMissing)) return false;
  while (declarator !== null && declarator.type !== "function_declarator")
    declarator = declarator.childForFieldName("declarator");
  if (declarator === null) return false;
  // `FINAL(x) {` or `X(a, b) {` after a class name reads as a function too, one
  // named as a macro or with bare words for parameters. A `;` after the braces
  // ends a class.
  const parameters = declarator.childForFieldName("parameters") as Node;
  return (
    !isMacro((declarator.childForFieldName("declarator") as Node).text) &&
    (parameters.namedChildren as Node[]).every(
      (parameter) =>
        parameter.childForFieldName("declarator") !== null ||
        parameter.childForFieldName("type")?.type === "primitive_type",
    ) &&
    parent.nextSibling?.text !== ";"
  );
}

/**
 * What a class, struct, union or enum candidate is: the definition; a use that
 * the tree proves, such as `class Foo x;` or `sizeof(enum E)`; or a forward
 * declaration, which names no declarator. Nothing where it may be either.
 */
function typeDeclaration({
  name,
  nameNode,
}: DefinitionCandidate): "definition" | "forward" | "use" | undefined {
  let specifier = nameNode.parent as Node;
  while (["qualified_identifier", "template_type"].includes(specifier.type))
    specifier = specifier.parent as Node;
  if (!SPECIFIERS.has(specifier.type) || KEYWORD_NAMES.has(name))
    return undefined;
  if (specifier.childForFieldName("body") !== null) return "definition";
  if (provenUse(specifier)) return "use";
  const declarator = (specifier.parent as Node).childForFieldName("declarator");
  // `static class M;` is read with a declarator that is missing.
  return (declarator?.isMissing ?? true) ? "forward" : undefined;
}

/**
 * One symbol for a class or enum and its forward declarations, in a scope, and
 * none for a use of a type the file declares there or around it. A name
 * declared inside a function or an anonymous namespace is another type than the
 * one outside it.
 */
function collapseForwardDeclarations(
  candidates: readonly DefinitionCandidate[],
): DefinitionCandidate[] {
  const groups = new Map<
    string,
    { definitions: DefinitionCandidate[]; forwards: DefinitionCandidate[] }
  >();
  // The local scopes each declared name is written in, without its tag.
  const declared = new Map<string, (number | string)[][]>();
  const uses: [DefinitionCandidate, (number | string)[]][] = [];
  const untagged = (locator: string) =>
    locator.replace(/^(?:struct|union|enum)\./, "");
  for (const candidate of candidates) {
    if (!["class", "enum"].includes(candidate.kind)) continue;
    const written = typeDeclaration(candidate);
    if (written === undefined) continue;
    const scope = ancestorsOf(candidate.nameNode)
      .filter(
        (node) =>
          node.type === "compound_statement" ||
          (node.type === "namespace_definition" &&
            node.childForFieldName("name") === null),
      )
      .map((node) =>
        node.type === "compound_statement" ? node.startIndex : "anonymous",
      );
    if (written === "use") {
      uses.push([candidate, scope]);
      continue;
    }
    const name = untagged(candidate.baseQualifiedName);
    declared.set(name, [...(declared.get(name) ?? []), scope]);
    const key = `${candidate.kind}:${candidate.baseQualifiedName}:${scope.join()}`;
    const group = groups.get(key) ?? { definitions: [], forwards: [] };
    group[`${written}s`].push(candidate);
    groups.set(key, group);
  }
  const removed = new Set<DefinitionCandidate>();
  // A use refers to a declaration of its scope or of one around it.
  for (const [candidate, scope] of uses) {
    const parts = untagged(candidate.baseQualifiedName).split(".");
    const scopes = parts.slice(0, -1);
    const names = [...parts.keys()].map((depth) =>
      [...scopes.slice(0, depth), parts.at(-1)].join("."),
    );
    if (
      names.some((name) =>
        declared
          .get(name)
          ?.some((around) => around.every((at) => scope.includes(at))),
      )
    )
      removed.add(candidate);
  }
  const whole = new Map<DefinitionCandidate, DefinitionCandidate>();
  for (const { definitions, forwards } of groups.values()) {
    if (definitions.length > 1) continue;
    const [first, ...rest] = [...definitions, ...forwards] as [
      DefinitionCandidate,
      ...DefinitionCandidate[],
    ];
    if (rest.length === 0) continue;
    for (const candidate of rest) removed.add(candidate);
    whole.set(first, joined(first, rest));
  }
  return candidates
    .filter((candidate) => !removed.has(candidate))
    .map((candidate) => whole.get(candidate) ?? candidate);
}

function collapseExactCDeclarations(
  language: TreeSitterLanguage,
  candidates: readonly DefinitionCandidate[],
): DefinitionCandidate[] {
  if (!isC(language)) return [...candidates];
  const groups = new Map<string, DefinitionCandidate[]>();
  for (const candidate of candidates) {
    if (
      !["function", "method"].includes(candidate.kind) ||
      candidate.signature === undefined
    )
      continue;
    const key = `${candidate.kind}:${candidate.baseQualifiedName}:${candidate.signature}`;
    const group = groups.get(key) ?? [];
    group.push(candidate);
    groups.set(key, group);
  }
  const removed = new Set<DefinitionCandidate>();
  const both = new Map<DefinitionCandidate, DefinitionCandidate>();
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const definitions = group.filter((candidate) => candidate.isDefinition);
    const [definition] = definitions;
    if (definitions.length === 1 && definition !== undefined) {
      const declarations = group.filter(
        (candidate) => candidate !== definition,
      );
      for (const candidate of declarations) removed.add(candidate);
      both.set(definition, joined(definition, declarations));
    }
  }
  return candidates
    .filter((candidate) => !removed.has(candidate))
    .map((candidate) => both.get(candidate) ?? candidate);
}

/**
 * One declaration for the ones that would share a locator and that no build
 * has together, such as `f` written in both branches of an `#if`: it spans
 * them and has a clause range for each.
 */
/**
 * An `@interface` and its `@implementation` are one class, and a property and
 * the getter written for it are one symbol. A method is told apart by `+` and
 * `-` only where both have its selector.
 */
const OBJC_CLASSES: ReadonlySet<string> = new Set([
  "class_interface",
  "class_implementation",
]);

function finishObjc(
  candidates: readonly DefinitionCandidate[],
): DefinitionCandidate[] {
  const named = new Map<string, DefinitionCandidate[]>();
  const signs = new Map<string, Set<string>>();
  const isProperty = (item: DefinitionCandidate) =>
    item.nativeKind.startsWith("property_");
  // C++ has class nodes of its own, which are not of this kind.
  const isClass = (item: DefinitionCandidate) =>
    OBJC_CLASSES.has(item.nativeKind);
  // `(class, getter=isOn)`, as written before the type.
  const attributes = (item: DefinitionCandidate) =>
    /^@property\s*\(([^)]*)\)/.exec(item.definitionNode.text)?.[1] ?? "";
  const written = (item: DefinitionCandidate) =>
    /\bgetter\s*=\s*(\w+)/.exec(attributes(item))?.[1];
  // A property is read through a method of its getter's name: of the class
  // for a class property.
  const signOf = (item: DefinitionCandidate) => {
    if (!isProperty(item)) return item.signature?.[0];
    return /(?:^|,)\s*class\s*(?:,|$)/.test(attributes(item)) ? "+" : "-";
  };
  // A property declared again, as in a class extension, keeps the getter it
  // was first given.
  const property = (item: DefinitionCandidate) =>
    `${signOf(item)} ${item.baseQualifiedName}`;
  const getters = new Map(
    candidates.flatMap((item) => {
      const name = isProperty(item) ? written(item) : undefined;
      return name === undefined ? [] : [[property(item), name] as const];
    }),
  );
  const getter = (item: DefinitionCandidate) =>
    isProperty(item) ? getters.get(property(item)) : undefined;
  // The keys of the properties that have a getter of another name.
  const renamedKeys = new Set<string>();
  // What names one symbol with another: a class, a property or its getter.
  const together = (item: DefinitionCandidate) => {
    const name = item.baseQualifiedName;
    if (isClass(item)) return `class ${name}`;
    const sign = signOf(item);
    if (sign !== "+" && sign !== "-") return undefined;
    const renamed = getter(item);
    if (renamed !== undefined)
      return `${sign} ${name.slice(0, -item.name.length)}${renamed}`;
    // A property named as another's getter is a property of its own.
    const own = isProperty(item) && renamedKeys.has(`${sign} ${name}`);
    return `${own ? "own " : ""}${sign} ${name}`;
  };
  for (const item of candidates)
    if (getter(item) !== undefined && getter(item) !== item.name)
      renamedKeys.add(together(item) as string);
  for (const candidate of candidates) {
    const key = together(candidate);
    if (key !== undefined)
      named.set(key, [...(named.get(key) ?? []), candidate]);
    const sign = signOf(candidate);
    if (sign === "+" || sign === "-")
      signs.set(
        candidate.baseQualifiedName,
        (signs.get(candidate.baseQualifiedName) ?? new Set()).add(sign),
      );
  }
  return candidates.flatMap((candidate) => {
    const { baseQualifiedName: name } = candidate;
    const written = named.get(together(candidate) as string) ?? [candidate];
    // A getter with a name of its own stands for its property.
    const main =
      written.find((item) => getter(item) !== undefined) ??
      written.find((item) => item.isDefinition) ??
      written[0];
    // Two declarations of one kind and locator are left to the collision.
    const paired = written.some((item) => isClass(item) || isProperty(item));
    if (paired && candidate !== main) return [];
    const whole = paired
      ? joined(
          candidate,
          written.filter((item) => item !== candidate),
        )
      : candidate;
    if (signs.get(name)?.size !== 2 || candidate.signature === undefined)
      return [whole];
    const scope = name.slice(0, -candidate.name.length);
    const told = `${scope}${candidate.signature}`;
    return [{ ...whole, baseQualifiedName: told, qualifiedName: told }];
  });
}

function mergeBranchDeclarations(
  language: TreeSitterLanguage,
  candidates: readonly DefinitionCandidate[],
  branches: readonly Conditional[],
): DefinitionCandidate[] {
  if (branches.length === 0) return [...candidates];
  const together = exclusive(branches);
  const groups = new Map<string, DefinitionCandidate[]>();
  for (const candidate of candidates) {
    const key = `${candidate.kind}:${locatorKey(language, candidate)}`;
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [candidate]);
    else group.push(candidate);
  }
  const merged = new Map<DefinitionCandidate, DefinitionCandidate>();
  const dropped = new Set<DefinitionCandidate>();
  for (const group of groups.values()) {
    const rows = group.map((candidate) => candidate.nameNode.startPosition.row);
    const apart = rows.every((row, index) =>
      rows.slice(index + 1).every((other) => together(row, other)),
    );
    if (group.length < 2 || !apart) continue;
    const [first, ...rest] = group as [
      DefinitionCandidate,
      ...DefinitionCandidate[],
    ];
    const ranges = group.map(linesOf).sort((a, b) => a.startLine - b.startLine);
    // One already written in two places brings the lines of each.
    const parts = group.flatMap(
      (candidate) => candidate.clauses ?? [linesOf(candidate)],
    );
    merged.set(first, {
      ...first,
      range: spanOf(ranges),
      ...clauseRanges(
        parts.map(({ startLine, endLine }) => ({ startLine, endLine })),
      ),
      ...(group.some((candidate) => candidate.apart)
        ? { apart: true as const }
        : {}),
    });
    for (const candidate of rest) dropped.add(candidate);
  }
  return candidates
    .filter((candidate) => !dropped.has(candidate))
    .map((candidate) => merged.get(candidate) ?? candidate);
}

function appendPartialCollisionLocators(
  language: TreeSitterLanguage,
  candidates: readonly DefinitionCandidate[],
  omissions: Omission[],
): DefinitionCandidate[] {
  const overloadGroups = new Map<string, DefinitionCandidate[]>();
  for (const candidate of candidates) {
    if (!["function", "method"].includes(candidate.kind)) continue;
    const key = `${candidate.kind}:${candidate.baseQualifiedName}`;
    const values = overloadGroups.get(key) ?? [];
    values.push(candidate);
    overloadGroups.set(key, values);
  }
  const overloadLocators = new Map<DefinitionCandidate, string>();
  for (const group of SIGNATURE_IDENTITY_LANGUAGES.has(language)
    ? overloadGroups.values()
    : []) {
    for (const candidate of group) {
      const signature = overload(candidate);
      if (signature === undefined) continue;
      overloadLocators.set(
        candidate,
        `${candidate.baseQualifiedName}${signature}`,
      );
    }
  }
  let result = candidates.map((candidate) => ({
    ...candidate,
    qualifiedName:
      overloadLocators.get(candidate) ?? candidate.baseQualifiedName,
  }));
  // PowerShell names ignore case, so `Get-A` and `GET-A` are one name.
  const byLocator = new Map<string, DefinitionCandidate[]>();
  for (const candidate of result) {
    const key =
      language === "powershell"
        ? candidate.qualifiedName.toLowerCase()
        : candidate.qualifiedName;
    const values = byLocator.get(key) ?? [];
    values.push(candidate);
    byLocator.set(key, values);
  }
  const collisions = [...byLocator.entries()].filter(
    ([, values]) => values.length > 1,
  );
  for (const [, group] of collisions) {
    const locator = (group[0] as DefinitionCandidate).qualifiedName;
    // One queried declaration keeps the name it had before others were read.
    const queried = group.filter((candidate) => !candidate.supplementary);
    for (const candidate of group) {
      if (queried.length === 1 && candidate === queried[0]) continue;
      const range = rangeForNode(candidate.nameNode);
      const sourceLocalIdentity = `@${range.startLine}:${range.startColumn}`;
      result = result.map((item) =>
        item === candidate
          ? {
              ...item,
              qualifiedName: `${item.qualifiedName}${sourceLocalIdentity}`,
            }
          : item,
      );
    }
    const first = group[0];
    if (first !== undefined) {
      omissions.push({
        node: first.definitionNode,
        code: "TREESITTER_LOCATOR_COLLISION",
        message: `Multiple syntactic declarations share '${locator}'. Source-local suffixes preserve distinct ranges but do not establish semantic identity.`,
        reason: "qualified-name-collision-source-local-disambiguation",
      });
    }
  }
  return result;
}

function buildSymbol(candidate: DefinitionCandidate): SourceSymbolAnalysisV2 {
  return {
    name: candidate.name,
    kind: candidate.kind,
    ...(candidate.range ?? rangeForNode(candidate.definitionNode)),
    qualifiedName: candidate.qualifiedName,
    nativeKind: candidate.nativeKind,
    nameRange: candidate.nameRange ?? rangeForNode(candidate.nameNode),
    ...(candidate.clauses === undefined ? {} : { clauses: candidate.clauses }),
    ...(candidate.apart === undefined ? {} : { apart: candidate.apart }),
    ...(candidate.signature === undefined
      ? {}
      : { signature: candidate.signature }),
    ...(candidate.containerName === undefined
      ? {}
      : { containerName: candidate.containerName }),
  };
}

/** Read with C's preprocessor: what holds for C holds for these. */
const isC = (language: TreeSitterLanguage): language is CPreprocessed =>
  language === "c" || isCpp(language) || language === "objc";

/** Read as C++: its classes, overloads and templates. */
const isCpp = (language: TreeSitterLanguage) =>
  language === "cpp" || language === "objcpp";

/** Read for Objective-C's classes, methods, properties and macros. */
const isObjc = (language: TreeSitterLanguage) =>
  language === "objc" || language === "objcpp";

type CPreprocessed = "c" | "cpp" | "objc" | "objcpp";

const C_FAMILY: ReadonlySet<TreeSitterLanguage> = new Set([
  "objc",
  "objcpp",
  "c",
  "cpp",
  "csharp",
]);

/** A declarator named by a macro call, and whether it is listed all the same. */
type MacroCall = { readonly node: Node; readonly listed: boolean };

// A reading is asked for its declarations more than once.
const collected = new WeakMap<Tree, ReturnType<typeof readCandidates>>();

/** The declarations of C, C++ and C# from every tree the file was read as. */
function collectCFamilyCandidates(
  language: CPreprocessed | "csharp",
  content: string,
  roots: readonly Node[],
  query: Query,
): ReturnType<typeof readCandidates> {
  const tree = roots[0]?.tree as Tree;
  const found =
    collected.get(tree) ?? readCandidates(language, content, roots, query);
  collected.set(tree, found);
  return found;
}

function readCandidates(
  language: CPreprocessed | "csharp",
  content: string,
  roots: readonly Node[],
  query: Query,
): {
  candidates: DefinitionCandidate[];
  exceeded: boolean;
  /** The declarators whose name is or may be a macro call. */
  calls: MacroCall[];
} {
  const trees: DefinitionCandidate[][] = [];
  const calls: MacroCall[] = [];
  let exceeded = false;
  // C# has no extern templates.
  const instantiated =
    language === "csharp" ? () => false : inExternTemplate(content);
  for (const root of roots) {
    const context = candidateContext(language, root);
    const matches = query.matches(root, { matchLimit: QUERY_MATCH_LIMIT });
    const queried = queryCandidates(language, content, root, matches, context);
    const added: DefinitionCandidate[] = [];
    exceeded ||= query.didExceedMatchLimit();
    for (const found of cFamilyDeclarations(language, root)) {
      // What a queried declaration reads there stays; nothing is added.
      if (instantiated(found.nameNode.startIndex)) continue;
      const candidate = cFamilyCandidate(language, root, context, found);
      if (candidate === undefined) continue;
      if (isCpp(language) && found.nameStart?.type === "operator") {
        added.push(fromSpecifiers(conversionsIn(content).starts, candidate));
      } else added.push(candidate);
    }
    // Queried declarations come first, so they keep their ranges.
    trees.push(
      uniqueByNameRange([...queried, ...added]).flatMap((candidate) => {
        if (language === "csharp") return [candidate];
        // `MACRO(name)(parameters)`, also after `S::`, is listed as written:
        // the name the macro makes is nowhere in the source.
        const { nameNode } = candidate;
        let named = nameNode;
        while (named.parent?.type === "qualified_identifier")
          named = named.parent;
        const inner = named.parent as Node;
        const outer = inner.parent as Node;
        if (
          inner.type === "function_declarator" &&
          outer.type === "function_declarator" &&
          isMacro(nameNode.text)
        ) {
          // Spaced and commented as parameter types are, so that reformatting
          // the arguments renames nothing.
          const written = (inner.children as Node[])
            .filter(
              (node) =>
                node.startIndex >= named.endIndex && node.type !== "comment",
            )
            .map((node) => normalizeTypeText(node))
            .join("")
            .replace(/ ?([()]) ?/g, "$1");
          const name = `${nameNode.text}${written}`;
          const scope = candidate.baseQualifiedName.slice(
            0,
            -candidate.name.length,
          );
          return [
            {
              ...candidate,
              name,
              baseQualifiedName: `${scope}${name}`,
              qualifiedName: `${scope}${name}`,
              signature: signatureFor(language, outer) as string,
            },
          ];
        }
        const call = macroCall(nameNode);
        if (call === undefined) return [candidate];
        calls.push({ node: nameNode.parent as Node, listed: call });
        return call ? [candidate] : [];
      }),
    );
  }
  return { candidates: acrossTrees(language, trees.flat()), exceeded, calls };
}

// Every locator of every tree, once, spanning what each tree gives it.
function acrossTrees(
  language: TreeSitterLanguage,
  candidates: readonly DefinitionCandidate[],
): DefinitionCandidate[] {
  const found = new Map<string, DefinitionCandidate>();
  for (const candidate of candidates) {
    const key = `${rangeKey(rangeForNode(candidate.nameNode))}:${locatorKey(language, candidate)}`;
    const previous = found.get(key);
    if (previous === undefined) {
      found.set(key, candidate);
      continue;
    }
    const chosen =
      candidate.kind === "method" && previous.kind !== "method"
        ? candidate
        : previous;
    const ranges = [linesOf(previous), linesOf(candidate)].sort(
      (a, b) => a.startLine - b.startLine,
    );
    found.set(key, { ...chosen, range: spanOf(ranges) });
  }
  return [...found.values()].sort(
    (left, right) => left.nameNode.startIndex - right.nameNode.startIndex,
  );
}

/**
 * The signature that tells overloads apart. An Objective-C method has none: its
 * selector names it, and what it carries instead is its sign.
 */
const overload = ({ signature }: DefinitionCandidate) =>
  signature === undefined || /^[-+]/.test(signature) ? undefined : signature;

/** The part of a locator that tells declarations apart, without its kind. */
function locatorKey(
  language: TreeSitterLanguage,
  candidate: DefinitionCandidate,
): string {
  const signature =
    SIGNATURE_IDENTITY_LANGUAGES.has(language) &&
    CALLABLE_KINDS.includes(candidate.kind)
      ? (overload(candidate) ?? "")
      : "";
  return `${candidate.baseQualifiedName}${signature}`;
}

function queryCandidates(
  language: TreeSitterLanguage,
  content: string,
  root: Node,
  matches: readonly QueryMatch[],
  context: CandidateContext,
): DefinitionCandidate[] {
  return matches.flatMap(
    ({ captures }) =>
      candidateFromMatch(language, content, root, context, captures) ?? [],
  );
}

/** What the trees of a C, C++ or C# file were read from. */
interface Reading {
  /** The conditionals a declaration may depend on, when read by passes. */
  readonly depends: readonly Conditional[];
  /** Where a limit stopped the passes. */
  readonly stopped?: Conditional;
  /** Where conditions could not be tied to each other. */
  readonly untied?: Conditional;
  /** The branches no reading compiles, their declarations unread. */
  readonly unreached?: readonly DeadBranch[];
  /** Whether some combination of branches did not read. */
  readonly failed?: boolean;
  /** The lines of the parts left out because of their macros, from 0. */
  readonly places?: Contained["places"];
  /** The trees of the file before those parts were blank. */
  readonly replaced?: readonly Tree[];
  /** The dead branches that were blanked, their declarations unread. */
  readonly omitted?: readonly DeadBranch[];
  /** The dead branches of the file. */
  readonly dead?: readonly DeadBranch[];
}

const AS_WRITTEN: Reading = { depends: [] };

// In C and C++ a finding for each conditional a declaration may depend on; in
// every language one where conditions could not be tied.
function conditionalOmissions(
  language: TreeSitterLanguage,
  content: string,
  { depends, untied, failed }: Reading,
): Omission[] {
  const at = placesIn(content);
  // C# is read in full from its passes, unless a combination is left out.
  const open = language !== "csharp" || failed;
  const found: Omission[] = (open ? depends : []).map((conditional) => ({
    node: at(conditional),
    code: "TREESITTER_PREPROCESSOR_CONDITION_UNRESOLVED",
    message:
      "Conditional compilation is not evaluated; branch declarations may be mutually exclusive.",
    reason: "conditional-compilation-unresolved",
  }));
  if (untied !== undefined)
    found.unshift({
      node: at(untied),
      code: "TREESITTER_CONDITIONAL_UNTIED",
      message:
        "This condition cannot be tied to others that test the same name; some reported declarations may exist in no build.",
      reason: "conditions-not-tied-may-list-absent-declarations",
    });
  return found;
}

/** The place of a conditional, from its `#if` to the end of its `#endif`. */
function placesIn(content: string): (conditional: Conditional) => Node {
  const lines = content.split("\n");
  return ({ directives, ends }) => {
    const last = ends.at(-1) as number;
    return {
      startPosition: { row: directives[0] as number, column: 0 },
      endPosition: {
        row: last,
        column: (lines[last] as string).trimEnd().length,
      },
    } as Node;
  };
}

/** Where a limit stopped the passes over a file. */
function passLimitOmission(content: string, stopped: Conditional): Omission {
  return {
    node: placesIn(content)(stopped),
    code: "TREESITTER_CONDITIONAL_PASS_LIMIT",
    message:
      "This file needs more readings of its conditional branches than one analysis makes; declarations in them may be missing.",
    reason: "conditional-pass-limit-may-hide-declarations",
  };
}

/** A dead branch whose text could not be read as code. */
const DEAD_UNREAD = {
  code: "TREESITTER_DISABLED_BLOCK_UNREAD",
  message:
    "This `#if 0` block could not be read; declarations in it are not reported.",
  reason: "disabled-block-not-read",
};

/** A branch that is in no reading of the file, for whatever reason. */
const UNREACHED = {
  code: "TREESITTER_CONDITIONAL_BRANCH_UNREAD",
  message:
    "No reading of this file compiles this branch; declarations in it are not reported.",
  reason: "conditional-branch-not-read",
};

function branchOmission(
  at: (place: Conditional) => Node,
  { conditional: { directives, ends }, branch }: DeadBranch,
  finding: typeof UNREACHED,
): Omission {
  const lines = {
    directives: [directives[branch] as number],
    ends: [ends[branch + 1] as number],
  };
  return { node: at(lines), ...finding };
}

/** The branches of the text that none of the readings keeps. */
function unreachedBranches(
  text: string,
  kept: ReadonlySet<number>,
  never: ReadonlySet<number> | undefined,
  csharp: boolean,
): DeadBranch[] {
  return (conditionals(text, csharp) ?? []).flatMap((conditional) =>
    conditional.directives
      .slice(0, -1)
      .flatMap((line, branch) =>
        kept.has(line) || never?.has(line) ? [] : [{ conditional, branch }],
      ),
  );
}

/** The lines inside these dead branches. */
function rowsInside(dead: readonly DeadBranch[]): Set<number> {
  const rows = new Set<number>();
  for (const { conditional, branch } of dead)
    for (
      let row = (conditional.ends[branch] as number) + 1;
      row < (conditional.directives[branch + 1] as number);
      row += 1
    )
      rows.add(row);
  return rows;
}

/** An `#if 0` that is the whole of its conditional. */
const closedOff = ({ conditional }: DeadBranch) =>
  conditional.directives.length === 2;

/**
 * Leaves out what an `#if 0` block declares again: an old copy of a live
 * declaration is never compiled and must not change what names the live one.
 */
function withoutDisabledCopies(
  language: TreeSitterLanguage,
  candidates: readonly DefinitionCandidate[],
  dead: readonly DeadBranch[],
): DefinitionCandidate[] {
  const rows = rowsInside(dead.filter(closedOff));
  const disabled = (candidate: DefinitionCandidate) =>
    rows.has(candidate.nameNode.startPosition.row);
  const key = (candidate: DefinitionCandidate) =>
    `${candidate.kind}:${locatorKey(language, candidate)}`;
  const live = new Set(
    candidates.filter((candidate) => !disabled(candidate)).map(key),
  );
  return candidates.filter(
    (candidate) => !disabled(candidate) || !live.has(key(candidate)),
  );
}

const rowIn = (
  { nameNode }: DefinitionCandidate,
  places: readonly (readonly [number, number, ...unknown[]])[],
) => {
  const { row } = nameNode.startPosition;
  return places.some(([from, to]) => from <= row && row <= to);
};

/**
 * The names the grammar had read without error inside the parts now left out:
 * they stay listed, at a place that says they are not vouched for.
 */
function keptInPlaces(
  language: TreeSitterLanguage,
  content: string,
  query: Query,
  found: readonly DefinitionCandidate[],
  { places = [], replaced = [] }: Reading,
): DefinitionCandidate[] {
  if (places.length === 0 || replaced.length === 0) return [];
  const taken = new Set(found.map(({ nameNode }) => nameNode.startIndex));
  return collectCFamilyCandidates(
    language as CPreprocessed,
    content,
    replaced.map((tree) => tree.rootNode),
    query,
  ).candidates.filter(
    (candidate) =>
      rowIn(candidate, places) &&
      !taken.has(candidate.nameNode.startIndex) &&
      !candidate.definitionNode.hasError,
  );
}

/** The parts and names that macros keep from being reported. */
function macroOmissions(
  content: string,
  calls: readonly MacroCall[],
  { places = [] }: Pick<Reading, "places">,
): Omission[] {
  const at = placesIn(content);
  return [
    ...places.map(([from, to, names, other]) => ({
      node: at({ directives: [from], ends: [to] }),
      code: MACRO_UNREAD,
      message: `Kibi cannot read a macro here (${names.join(", ")}); ${
        other === undefined
          ? "what this part declares or changes may be missing or listed without what the macro adds."
          : other > from
            ? `the names up to line ${other + 1} are listed without what it may add, such as a namespace.`
            : `it closes what line ${other + 1} opens.`
      }`,
      reason: "macro-not-read",
    })),
    ...calls.map(({ node, listed }) => {
      const written = (node.firstNamedChild as Node).text;
      return {
        node,
        code: MACRO_UNREAD,
        message: listed
          ? `A macro call may stand where a name does here (${written}); the name is listed as written.`
          : `A macro call stands where a name does here (${written}); the name it makes is not reported.`,
        reason: "macro-name-not-read",
      };
    }),
  ];
}

// A file's readings are each listed, and ask the same of its text.
let lastDoubted: [string, ReturnType<typeof doubtedHeads>] | undefined;
const doubtedIn = (content: string) => {
  if (lastDoubted?.[0] !== content)
    lastDoubted = [content, doubtedHeads(content)];
  return lastDoubted[1];
};

function analyzeInput(
  language: TreeSitterLanguage,
  content: string,
  roots: readonly [Node, ...Node[]],
  query: Query,
  path: string,
  reading: Reading,
  withLocals = false,
): AnalysisWorkerSuccess {
  const [root] = roots;
  const omissions: Omission[] = [];
  let exceededQueryLimit = false;
  let candidates: DefinitionCandidate[];
  let calls: readonly MacroCall[] = [];
  if (C_FAMILY.has(language)) {
    ({
      candidates,
      exceeded: exceededQueryLimit,
      calls,
    } = collectCFamilyCandidates(
      language as CPreprocessed | "csharp",
      content,
      roots,
      query,
    ));
  } else {
    const matches = query.matches(root, { matchLimit: QUERY_MATCH_LIMIT });
    exceededQueryLimit = query.didExceedMatchLimit();
    if (language === "terraform" || language === "hcl") {
      candidates = collectHclCandidates(root, language, matches, omissions);
    } else if (language === "prolog") {
      candidates = collectPrologCandidates(content, root, omissions);
    } else if (language === "elixir") {
      candidates = collectElixirCandidates(root, omissions);
    } else {
      candidates = queryCandidates(
        language,
        content,
        root,
        matches,
        candidateContext(language, root),
      );
    }
  }
  // `defimpl ... for:` repeats names per target; the C family is unique already.
  if (language !== "elixir" && !C_FAMILY.has(language))
    candidates = uniqueByNameRange(candidates);
  const cleanCandidates: DefinitionCandidate[] = [];
  for (const candidate of candidates) {
    if (
      candidate.definitionNode.hasError ||
      candidate.definitionNode.isMissing ||
      (language === "gdscript" &&
        gdscriptNameCutShort(content, candidate.definitionNode)) ||
      (WHOLE_NAME_LANGUAGES.has(language) && nameCutShort(content, candidate))
    ) {
      omissions.push({
        node: candidate.definitionNode,
        code: "TREESITTER_DECLARATION_PARSE_ERROR",
        message:
          "A captured declaration contains syntax errors and was omitted.",
        reason: "declaration-contains-parse-error",
      });
      continue;
    }
    cleanCandidates.push(candidate);
  }
  cleanCandidates.push(
    ...keptInPlaces(language, content, query, cleanCandidates, reading),
  );
  candidates = collapseExactCDeclarations(
    language,
    reconcileDeclarations(
      // What a function body builds with arguments is a variable.
      cleanCandidates.filter(
        ({ nameNode }) => withLocals || !localVariable(nameNode, language),
      ),
    ),
  );

  if (reading.dead !== undefined)
    candidates = withoutDisabledCopies(language, candidates, reading.dead);
  if (isC(language)) candidates = collapseForwardDeclarations(candidates);
  if (isObjc(language)) candidates = finishObjc(candidates);

  if (root.hasError) {
    const damaged = errorRanges(root);
    /* node:coverage disable */
    if (damaged.length === 0) {
      omissions.push({
        node: root,
        code: "TREESITTER_SYNTAX_ERROR",
        message: "Tree-sitter found incomplete or invalid syntax.",
        reason: "syntax-error-range-unavailable",
      });
      /* node:coverage enable */
    } else {
      for (const node of damaged) {
        omissions.push({
          node,
          code: "TREESITTER_SYNTAX_ERROR",
          message:
            "Tree-sitter found incomplete or invalid syntax; declarations around the error may be missing.",
          reason: "syntax-error-may-hide-declarations",
        });
      }
    }
  }
  // `#if 0` is no open condition: a block that reads is no finding.
  const closed = new Set(
    reading.dead
      ?.filter(closedOff)
      .map(({ conditional }) => conditional.directives[0]),
  );
  const stillOpen = ({ code, node }: Omission) =>
    code !== "TREESITTER_PREPROCESSOR_CONDITION_UNRESOLVED" ||
    !closed.has(node.startPosition.row);
  for (const tree of roots)
    omissions.push(...dynamicOmissions(language, tree, path).filter(stillOpen));
  const branches = C_FAMILY.has(language)
    ? conditionals(content, language === "csharp")
    : undefined;
  omissions.push(
    ...conditionalOmissions(language, content, reading).filter(stillOpen),
  );
  // Right after the first finding, so that the cap keeps both.
  const at = placesIn(content);
  omissions.splice(
    1,
    0,
    ...(reading.unreached ?? []).map((i) => branchOmission(at, i, UNREACHED)),
    ...(reading.omitted ?? []).map((i) => branchOmission(at, i, DEAD_UNREAD)),
  );
  // First, so that the cap on findings cannot drop it.
  if (reading.stopped !== undefined)
    omissions.unshift(passLimitOmission(content, reading.stopped));

  const uniqueCandidates = appendPartialCollisionLocators(
    language,
    mergeBranchDeclarations(language, candidates, branches ?? []),
    omissions,
  );
  const limitedCandidates = uniqueCandidates.slice(0, MAX_SYMBOLS);
  if (exceededQueryLimit || uniqueCandidates.length > MAX_SYMBOLS) {
    omissions.push({
      node: root,
      code: "TREESITTER_SYMBOL_LIMIT",
      message: `Symbol output was capped at ${MAX_SYMBOLS} declarations or query matches.`,
      reason: "symbol-limit-may-hide-declarations",
    });
  }

  const diagnostics: SourceAnalysisDiagnosticV2[] = [];
  const uncoveredRanges: SourceAnalysisUncoveredRangeV2[] = [];
  const seenFindings = new Set<string>();
  // Index of the omission behind the last diagnostic slot.
  let lastSlotOmission = -1;
  for (const [index, omission] of omissions.entries()) {
    if (diagnostics.length >= MAX_DIAGNOSTICS) break;
    const range = rangeForNode(omission.node);
    const key = `${omission.code}:${rangeKey(range)}:${omission.reason}`;
    if (seenFindings.has(key)) continue;
    seenFindings.add(key);
    diagnostics.push({
      code: omission.code,
      message: omission.message,
      range,
    });
    uncoveredRanges.push({ ...range, reason: omission.reason });
    lastSlotOmission = index;
  }
  const decoratorOnly =
    omissions.length > 0 &&
    omissions.every((omission) => omission.code === DECORATOR_OMISSION_CODE);
  if (
    decoratorOnly &&
    omissions.length > MAX_DIAGNOSTICS &&
    diagnostics.length === MAX_DIAGNOSTICS
  ) {
    // Every finding is an unevaluated decorator: the last slot summarizes
    // the rest as one decorator finding over their span, so the result stays
    // decorator-only (coordinates can still be refreshed from it) instead of
    // turning into a whole-file limit finding.
    const rest = omissions
      .slice(lastSlotOmission)
      .map((omission) => rangeForNode(omission.node));
    const span = spanOf(rest);
    diagnostics[MAX_DIAGNOSTICS - 1] = {
      code: DECORATOR_OMISSION_CODE,
      message: `Python decorators are not evaluated and may alter or synthesize declarations (${rest.length} decorated declarations from line ${span.startLine} to ${span.endLine}; diagnostics are capped at ${MAX_DIAGNOSTICS}).`,
      range: span,
    };
    uncoveredRanges[MAX_DIAGNOSTICS - 1] = {
      ...span,
      reason: DECORATOR_OMISSION_REASON,
    };
  } else if (
    omissions.length > MAX_DIAGNOSTICS &&
    diagnostics.length === MAX_DIAGNOSTICS &&
    omissions
      .slice(lastSlotOmission)
      .every(
        (omission) =>
          !WHOLE_FILE_OMISSION.test(`${omission.code} ${omission.reason}`),
      )
  ) {
    // The findings past the cap are all local gaps (nested blocks, macros,
    // includes): local gaps are coalesced into as few ranges as the cap
    // needs, closing first the gaps between them that hold no symbol start
    // and are shortest, so the symbols declared between gap groups keep their
    // coordinates instead of the whole file turning into a limit finding.
    const kept = new Set<number>();
    const local: SourceAnalysisRangeV2[] = [];
    const localKeys = new Map<string, (typeof omissions)[number]>();
    for (const [index, omission] of omissions.entries()) {
      const range = rangeForNode(omission.node);
      if (WHOLE_FILE_OMISSION.test(`${omission.code} ${omission.reason}`)) {
        if (index <= lastSlotOmission) kept.add(index);
        continue;
      }
      const key = rangeKey(range);
      if (localKeys.has(key)) continue;
      localKeys.set(key, omission);
      local.push(range);
    }
    const groups = coalesceRanges(
      local,
      MAX_DIAGNOSTICS - kept.size,
      limitedCandidates.map((candidate) => buildSymbol(candidate).startLine),
    );
    diagnostics.length = 0;
    uncoveredRanges.length = 0;
    for (const index of [...kept].sort((a, b) => a - b)) {
      const omission = omissions[index] as (typeof omissions)[number];
      const range = rangeForNode(omission.node);
      diagnostics.push({
        code: omission.code,
        message: omission.message,
        range,
      });
      uncoveredRanges.push({ ...range, reason: omission.reason });
    }
    for (const group of groups) {
      const single =
        group.count === 1 ? localKeys.get(rangeKey(group.range)) : undefined;
      if (single !== undefined) {
        diagnostics.push({
          code: single.code,
          message: single.message,
          range: group.range,
        });
        uncoveredRanges.push({ ...group.range, reason: single.reason });
        continue;
      }
      diagnostics.push({
        code: "TREESITTER_LOCAL_GAPS_SUMMARIZED",
        message: `${group.count} local analysis gap(s) from line ${group.range.startLine} to ${group.range.endLine} are summarized as one range; diagnostics are capped at ${MAX_DIAGNOSTICS}.`,
        range: group.range,
      });
      uncoveredRanges.push({
        ...group.range,
        reason: "local-gaps-summarized-past-cap",
      });
    }
  } else if (
    omissions.length > MAX_DIAGNOSTICS &&
    diagnostics.length === MAX_DIAGNOSTICS
  ) {
    diagnostics[MAX_DIAGNOSTICS - 1] = {
      code: "TREESITTER_DIAGNOSTIC_LIMIT",
      message: `Further analysis diagnostics were capped at ${MAX_DIAGNOSTICS}.`,
      range: fullSourceRange(content),
    };
    uncoveredRanges[MAX_DIAGNOSTICS - 1] = {
      ...fullSourceRange(content),
      reason: "diagnostic-limit-may-hide-analysis-gaps",
    };
  }
  // A change to a macro's place is judged by the lines of that place alone, so
  // every place is listed: the cap neither drops nor merges one.
  // The macros left out beside an Objective-C name are places of their own.
  const beside = isObjc(language)
    ? readObjc(content).unread.map(
        ([from, name, to]) => [from, to, [name]] as const,
      )
    : [];
  const objc = isObjc(language) ? roots : [];
  const doubted = isC(language) ? doubtedIn(content) : [];
  const places = [
    ...(reading.places ?? []),
    ...doubted,
    ...beside,
    ...objc.flatMap(macroBodies),
  ];
  const listedCalls = calls.map((call) => ({
    ...call,
    listed:
      call.listed &&
      !localVariable(call.node.firstNamedChild as Node, language),
  }));
  for (const omission of macroOmissions(content, listedCalls, { places })) {
    const range = rangeForNode(omission.node);
    const key = `${rangeKey(range)}:${omission.message}`;
    if (seenFindings.has(key)) continue;
    seenFindings.add(key);
    diagnostics.push({
      code: omission.code,
      message: omission.message,
      range,
    });
    uncoveredRanges.push({ ...range, reason: omission.reason });
  }
  return {
    ok: true,
    status: diagnostics.length === 0 ? "ok" : "partial",
    symbols: limitedCandidates.map(buildSymbol),
    diagnostics,
    uncoveredRanges,
  };
}

/**
 * Local gap ranges merged into at most `limit` groups. Adjacent ranges are
 * merged by closing the gaps between them that hold the fewest symbol start
 * lines, then the shortest, so a merge swallows as few declarations as the
 * cap allows.
 */
function coalesceRanges(
  ranges: readonly SourceAnalysisRangeV2[],
  limit: number,
  symbolStarts: readonly number[],
): { readonly range: SourceAnalysisRangeV2; readonly count: number }[] {
  const sorted = [...ranges].sort(
    (a, b) => a.startLine - b.startLine || a.startColumn - b.startColumn,
  );
  const starts = [...symbolStarts].sort((a, b) => a - b);
  const startsBetween = (after: number, before: number) => {
    let count = 0;
    for (const line of starts) if (line > after && line < before) count += 1;
    return count;
  };
  const gaps = sorted.slice(1).map((range, index) => {
    const previous = sorted[index] as SourceAnalysisRangeV2;
    const overlap = range.startLine <= previous.endLine;
    return {
      index,
      overlap,
      symbols: overlap ? 0 : startsBetween(previous.endLine, range.startLine),
      lines: Math.max(0, range.startLine - previous.endLine),
    };
  });
  const toClose = Math.max(
    gaps.filter((gap) => gap.overlap).length,
    sorted.length - Math.max(1, limit),
  );
  const closed = new Set(
    [...gaps]
      .sort(
        (a, b) =>
          Number(b.overlap) - Number(a.overlap) ||
          a.symbols - b.symbols ||
          a.lines - b.lines ||
          a.index - b.index,
      )
      .slice(0, toClose)
      .map((gap) => gap.index),
  );
  const groups: { range: SourceAnalysisRangeV2; count: number }[] = [];
  for (const [index, range] of sorted.entries()) {
    const current = groups.at(-1);
    if (current !== undefined && closed.has(index - 1)) {
      current.range = spanOf([current.range, range]);
      current.count += 1;
    } else {
      groups.push({ range, count: 1 });
    }
  }
  return groups;
}

/** Omissions that make the whole parse unreliable, never summarized as local. */
const WHOLE_FILE_OMISSION =
  /syntax|parse|timeout|timed[\s_-]*out|integrity|checksum|fail|error|limit/i;

/** The span from the first range's start to the latest end among them. */
function spanOf(
  ranges: readonly SourceAnalysisRangeV2[],
): SourceAnalysisRangeV2 {
  const first = ranges[0] as SourceAnalysisRangeV2;
  const last = ranges.reduce((latest, range) =>
    range.endLine > latest.endLine ||
    (range.endLine === latest.endLine && range.endColumn > latest.endColumn)
      ? range
      : latest,
  );
  return {
    startLine: first.startLine,
    startColumn: first.startColumn,
    endLine: last.endLine,
    endColumn: last.endColumn,
  };
}

const SUPPLEMENTAL_QUERIES: Readonly<
  Partial<Record<TreeSitterLanguage, string>>
> = {
  rust: "rust-extra.scm",
  java: "java-extra.scm",
  csharp: "csharp-extra.scm",
  cpp: "cpp-extra.scm",
  objcpp: "cpp-extra.scm",
};

interface LoadedGrammar {
  readonly parser: Parser;
  readonly query: Query;
}

// The worker is persistent: the WASM runtime initializes once and each
// grammar and its query compile once, then serve every later request.
let runtimeReady: Promise<void> | undefined;
const grammars = new Map<TreeSitterLanguage, Promise<LoadedGrammar>>();

async function loadGrammar(
  languageName: TreeSitterLanguage,
): Promise<LoadedGrammar> {
  runtimeReady ??= Parser.init();
  await runtimeReady;
  const grammar = grammarSource(languageName);
  const queryPath = new URL(
    `../assets/queries/${languageName}.scm`,
    import.meta.url,
  );
  const [language, upstreamQuery] = await Promise.all([
    Language.load(grammar),
    readFile(queryPath, "utf8"),
  ]);
  const supplementalName = SUPPLEMENTAL_QUERIES[languageName];
  const queryExtension =
    supplementalName === undefined
      ? ""
      : await readFile(
          new URL(`../assets/queries/${supplementalName}`, import.meta.url),
          "utf8",
        );
  const parser = new Parser();
  parser.setLanguage(language);
  return {
    parser,
    query: new Query(language, `${upstreamQuery}\n${queryExtension}`),
  };
}

function grammarFor(language: TreeSitterLanguage): Promise<LoadedGrammar> {
  let loaded = grammars.get(language);
  if (loaded === undefined) {
    loaded = loadGrammar(language);
    // A failed load must not poison later requests for the same grammar.
    loaded.catch(() => grammars.delete(language));
    grammars.set(language, loaded);
  }
  return loaded;
}

type FileRead = {
  trees: Tree[];
  reading: Reading;
  /** The text the trees are of, where it is not the file's by offsets. */
  content?: string;
} | null;

const readsClean = (read: FileRead) =>
  read?.trees.every((tree) => !tree.rootNode.hasError) === true;

const drop = (read: FileRead) => {
  for (const tree of read?.trees ?? []) tree.delete();
};

/** The symbols a reading of the file would report. */
function listed(
  language: CPreprocessed,
  content: string,
  query: Query,
  { trees, reading }: NonNullable<FileRead>,
) {
  const result = analyzeInput(
    language,
    content,
    trees.map((tree) => tree.rootNode) as [Node, ...Node[]],
    query,
    "",
    reading,
    // Readings are compared with all the grammar reads as declarations.
    true,
  );
  return result.ok ? result.symbols : [];
}

const POSITIONAL = /@\d+:\d+$/;

/**
 * Whether every part of the name, `aside` aside, stands in order in `other`,
 * which has none of `barred` among its other parts.
 */
function keepsScopes(
  name: string,
  other: string,
  aside: ReadonlySet<string>,
  barred: ReadonlySet<string>,
): boolean {
  // Without the parameters, and the position of one of several of a name.
  const scopes = (written: string) =>
    written.replace(/\(.*|@\d+:\d+$/, "").split(".");
  const parts = scopes(other);
  // The scopes `other` has: its last part is the name itself.
  const gained = new Set(parts.slice(0, -1).keys());
  let at = 0;
  const kept = scopes(name).every((part) => {
    if (aside.has(part)) return true;
    const found = parts.indexOf(part, at);
    gained.delete(found);
    at = found + 1;
    return at > 0;
  });
  return (
    kept &&
    ![...gained].some((index) => {
      const part = parts[index] as string;
      return barred.has(part) && !aside.has(part);
    })
  );
}

/**
 * Whether a declaration reported for the file as written is not reported past
 * the heads, or has lost a namespace or a class there. Where errors remain past
 * the heads, it must also gain no class, unless it stands in the body of a
 * class whose head was read past.
 */
function losesNames(
  language: CPreprocessed,
  content: string,
  query: Query,
  written: NonNullable<FileRead>,
  past: NonNullable<FileRead>,
  [text, heads]: readonly [string, string],
): boolean {
  const reported = (read: NonNullable<FileRead>) =>
    listed(language, content, query, read);
  const rows = [text.split("\n"), heads.split("\n")] as const;
  // A name that was read past is a macro, and no declaration to keep.
  const readPast = ({
    startLine,
    startColumn,
    endColumn,
  }: SourceAnalysisRangeV2) => {
    const [was, is] = rows.map((lines) =>
      lines[startLine - 1]?.slice(startColumn, endColumn),
    );
    return was !== is;
  };
  // Where past the heads nothing is in error, a declaration that is found at
  // the same place with the same locator is listed, at less cost than a listing.
  if (readsClean(past)) {
    const found = ({ trees }: NonNullable<FileRead>) =>
      collectCFamilyCandidates(
        language,
        content,
        trees.map((tree) => tree.rootNode),
        query,
      ).candidates;
    const at = (candidate: DefinitionCandidate) =>
      `${candidate.nameNode.startIndex}:${locatorKey(language, candidate)}`;
    const before = found(written);
    const now = found(past);
    const after = new Set(now.map(at));
    // A locator that more declarations share past the heads may turn a name
    // positional, which only a listing tells.
    const shared = (candidates: readonly DefinitionCandidate[]) => {
      const count = new Map<string, number>();
      for (const candidate of candidates) {
        const key = locatorKey(language, candidate);
        count.set(key, (count.get(key) ?? 0) + 1);
      }
      return count;
    };
    const was = shared(before);
    const is = shared(now);
    if (
      [...was].every(([key, count]) => (is.get(key) ?? 0) <= count) &&
      before.every(
        (candidate) =>
          readPast(rangeForNode(candidate.nameNode)) ||
          after.has(at(candidate)),
      )
    )
      return false;
  }
  const clean = readsClean(past);
  const bodies = clean ? [] : classBodies(text);
  if (bodies === undefined) return true;
  const lineStarts = [0];
  for (const { index } of text.matchAll(/\n/g)) lineStarts.push(index + 1);
  const inBody = ({ startLine, startColumn }: SourceAnalysisRangeV2) => {
    const offset = (lineStarts[startLine - 1] as number) + startColumn;
    return bodies.some(([from, to]) => from < offset && offset < to);
  };
  const after = reported(past);
  const classes = new Set(
    after.filter(({ kind }) => kind === "class").map(({ name }) => name),
  );
  const none = new Set<string>();
  // The reading as written may take a macro that was read past for a scope.
  const leftOut = new Set(
    [...text.matchAll(/[A-Za-z_]\w*/g)]
      .filter(({ index }) => heads[index] !== text[index])
      .map(([word]) => word),
  );
  // Declarations of several branches are one symbol, with a range for each.
  const covers = (symbol: SourceSymbolAnalysisV2, line: number) =>
    (symbol.clauses ?? [symbol]).some(
      ({ startLine, endLine }) => startLine <= line && line <= endLine,
    );
  // Nor is a use of a type that is listed past the heads.
  const used = new Set(
    collectCFamilyCandidates(
      language,
      content,
      written.trees.map((tree) => tree.rootNode),
      query,
    )
      .candidates.filter((candidate) => typeDeclaration(candidate) === "use")
      .map((candidate) => rangeKey(rangeForNode(candidate.nameNode))),
  );
  const names = new Set(after.map(({ name }) => name));
  return reported(written).some(
    ({ name, nameRange, qualifiedName, signature }) =>
      !readPast(nameRange as SourceAnalysisRangeV2) &&
      !(
        names.has(name) &&
        used.has(rangeKey(nameRange as SourceAnalysisRangeV2))
      ) &&
      !after.some(
        (now) =>
          now.name === name &&
          // A constructor is not the class that has its name.
          now.signature === signature &&
          covers(now, (nameRange as SourceAnalysisRangeV2).startLine) &&
          // A position in the locator where there was none is another name.
          (POSITIONAL.test(qualifiedName as string) ||
            !POSITIONAL.test(now.qualifiedName as string)) &&
          keepsScopes(
            qualifiedName as string,
            now.qualifiedName as string,
            leftOut,
            clean || inBody(nameRange as SourceAnalysisRangeV2)
              ? none
              : classes,
          ),
      ),
  );
}

/**
 * Whether every declaration the grammar read outside the places is still read
 * once they are blank, with the locator it had where it had read it without
 * error.
 */
function keepsOutside(
  language: CPreprocessed,
  content: string,
  query: Query,
  [written, contained]: readonly [NonNullable<FileRead>, NonNullable<FileRead>],
  places: Contained["places"],
  // Asks only for what was read without an error.
  soundOnly = false,
): boolean {
  const read = ({ trees }: NonNullable<FileRead>) =>
    collectCFamilyCandidates(
      language,
      content,
      trees.map((tree) => tree.rootNode),
      query,
    ).candidates;
  const at = (candidate: DefinitionCandidate) =>
    `${candidate.nameNode.startIndex}:${locatorKey(language, candidate)}`;
  const after = read(contained);
  const names = new Set(after.map(at));
  const positions = new Set(after.map(({ nameNode }) => nameNode.startIndex));
  const kept = read(written).every(
    (candidate) =>
      names.has(at(candidate)) ||
      (soundOnly && candidate.definitionNode.hasError) ||
      rowIn(candidate, places) ||
      // What the grammar misread may be read under another locator.
      (ancestorsOf(candidate.nameNode).some((node) => node.type === "ERROR") &&
        positions.has(candidate.nameNode.startIndex)),
  );
  if (!kept) return false;
  // A name that gets a position among what is now read has another locator.
  const positioned = new Set(
    listed(language, content, query, contained).map(({ qualifiedName }) =>
      POSITIONAL.test(qualifiedName as string)
        ? (qualifiedName as string).replace(POSITIONAL, "")
        : "",
    ),
  );
  return listed(language, content, query, written).every(
    ({ qualifiedName, nameRange }) =>
      !positioned.has(qualifiedName as string) ||
      places.some(([from, to]) => {
        const row = (nameRange as SourceAnalysisRangeV2).startLine - 1;
        return from <= row && row <= to;
      }),
  );
}

function readTrees(
  parser: Parser,
  language: TreeSitterLanguage,
  content: string,
  query: Query,
): FileRead {
  const written = isObjc(language) ? readObjc(content).text : content;
  // The C# grammar needs the newline that ends a last `#endif`.
  const text = isC(language)
    ? blankForParsing(written, isCpp(language) ? "cpp" : "c", false)
    : language === "csharp" && !content.endsWith("\n")
      ? `${content}\n`
      : content;
  if (!isC(language)) return readDead(parser, language, text);
  const conversions = isCpp(language) ? conversionsIn(written) : undefined;
  let used = text;
  let read = readPastHeads(parser, language, content, query, text);
  if (read !== null && conversions?.specifiers.size) {
    const { text: respelled, specifiers } = conversions;
    const past = readPastHeads(parser, language, content, query, respelled);
    const kept = reread(language, content, query, read, past, specifiers);
    if (kept !== read) [used, read] = [respelled, kept];
  }
  if (read === null || (readsClean(read) && !read.reading.places?.length))
    return read;
  const lone = pastLoneMacros(used, [
    ...read.trees.flatMap((tree) =>
      errorRanges(tree.rootNode, Number.POSITIVE_INFINITY).map(
        (node) => [node.startPosition.row, node.endPosition.row] as const,
      ),
    ),
    ...(read.reading.places ?? []),
  ]);
  if (lone === undefined) return read;
  const past = readPastHeads(parser, language, content, query, lone.text);
  const places = [...(past?.reading.places ?? []), ...lone.places];
  return reread(
    language,
    content,
    query,
    read,
    past && { ...past, reading: { ...past.reading, places } },
  );
}

/**
 * `past`, a reading of the file in another spelling, where it lists what `read`
 * does (`keepsListed`), else `read`. The trees of the other are deleted.
 */
function reread(
  language: CPreprocessed,
  content: string,
  query: Query,
  read: NonNullable<FileRead>,
  past: FileRead,
  respelled?: ReadonlyMap<number, number>,
): NonNullable<FileRead> {
  if (past === null) return read;
  const kept = keepsListed(
    content,
    listed(language, content, query, read),
    listed(language, content, query, past),
    [readsClean(read), readsClean(past)],
    respelled,
  );
  const unused = kept ? read : past;
  for (const tree of [...unused.trees, ...(unused.reading.replaced ?? [])])
    tree.delete();
  return kept ? past : read;
}

// C and C++ are read past the macros of class heads. Where that does not parse,
// the parts that only macros keep from parsing are left out, if what is left
// parses and still declares what the grammar had read outside them.
function readPastHeads(
  parser: Parser,
  language: CPreprocessed,
  content: string,
  query: Query,
  text: string,
): FileRead {
  let heads = pastClassHeads(text);
  let first = readDead(parser, language, heads);
  if (first !== null && heads !== text) {
    // Past the heads no declaration must be lost.
    const written = readDead(parser, language, text);
    if (
      written !== null &&
      ((readsClean(written) && !readsClean(first)) ||
        losesNames(language, content, query, written, first, [text, heads]))
    ) {
      drop(first);
      [heads, first] = [text, written];
    } else drop(written);
  }
  if (first === null || readsClean(first) || first.reading.stopped)
    return first;
  const pair = pairedMacros(heads);
  if (pair === undefined)
    return contained(parser, language, content, query, heads, first) ?? first;
  const paired = readDead(parser, language, pair.text);
  if (paired === null) return first;
  const written = pair.rewritten ? pair.text : content;
  const read = readsClean(paired)
    ? paired
    : contained(parser, language, written, query, pair.text, paired, pair.ends);
  if (read === undefined) {
    drop(paired);
    return first;
  }
  // With the macros only blank, no declaration outside their lines and the
  // parts left out may move from where the file as written has it.
  const bare = pair.rewritten ? readDead(parser, language, pair.blank) : read;
  const apart = [...pair.lines, ...(read.reading.places ?? [])];
  const kept =
    bare !== null &&
    keepsOutside(language, content, query, [first, bare], apart, true);
  if (bare !== read) drop(bare);
  if (!kept) {
    drop(read);
    if (read !== paired) drop(paired);
    return first;
  }
  drop(first);
  const places = [...pair.places, ...(read.reading.places ?? [])];
  return {
    ...read,
    reading: { ...read.reading, places },
    ...(pair.rewritten && { content: written }),
  };
}

/**
 * `base`, the reading of `text`, without the parts that only macros keep from
 * parsing, or undefined where that cannot be done.
 */
function contained(
  parser: Parser,
  language: CPreprocessed,
  content: string,
  query: Query,
  text: string,
  base: NonNullable<FileRead>,
  ends?: readonly number[],
): NonNullable<FileRead> | undefined {
  const errors = base.trees.flatMap((tree) =>
    errorRanges(tree.rootNode, Number.POSITIVE_INFINITY).map(
      (node) => [node.startPosition.row, node.endPosition.row] as const,
    ),
  );
  const parses = (piece: string) => {
    parser.reset();
    const tree = parser.parse(asParsed(language, piece));
    const clean = tree?.rootNode.hasError === false;
    tree?.delete();
    return clean;
  };
  const found = contain(
    text,
    errors,
    parses,
    ends,
    isObjc(language) ? objcClasses(skeleton(text)) : undefined,
  );
  if (found === undefined) return undefined;
  const read = readDead(parser, language, found.text);
  if (
    read === null ||
    !readsClean(read) ||
    !keepsOutside(language, content, query, [base, read], found.places)
  ) {
    drop(read);
    return undefined;
  }
  const { places } = found;
  return {
    ...read,
    reading: { ...read.reading, places, replaced: base.trees },
  };
}

// The Objective-C grammar reads no method after the name of `#ifdef`, and does
// after `#if`: respelled so for the parser, at the columns of the code.
function asParsed(language: TreeSitterLanguage, text: string): string {
  if (!isObjc(language)) return text;
  // A line that is only `\` joins nothing to the directive after it.
  const { code } = readSource(text.replace(/^([^\S\n]*)\\(?=\r?$)/gm, "$1 "));
  const lines = text.split("\n").map((line, row) => {
    const [all, head = "", not] =
      /^(\s*(?:#|%:)\s*(?:if|elif))(n?)def\b/.exec(code[row] as string) ?? [];
    if (all === undefined) return line;
    return `${line.slice(0, head.length)}   ${not && "!"}${line.slice(all.length)}`;
  });
  return lines.join("\n");
}

// Dead branches are read like any other. Where the file does not read with
// them, those that are no code are blanked, then if need be all of them.
function readDead(
  parser: Parser,
  language: TreeSitterLanguage,
  text: string,
): FileRead {
  const csharp = language === "csharp";
  const dead = C_FAMILY.has(language) ? deadBranches(text, csharp) : [];
  if (dead.length === 0) return readText(parser, language, text);
  const lines = text.split("\n");
  const span = ({ conditional, branch }: DeadBranch) =>
    [
      (conditional.ends[branch] as number) + 1,
      conditional.directives[branch + 1] as number,
    ] as const;
  const readsAlone = (item: DeadBranch) => {
    parser.reset();
    const piece = `${lines.slice(...span(item)).join("\n")}\n`;
    const tree = parser.parse(asParsed(language, piece));
    const clean = tree?.rootNode.hasError === false;
    tree?.delete();
    return clean;
  };
  const without = (omitted: readonly DeadBranch[]) => {
    const rows = rowsInside(omitted);
    const read = readText(
      parser,
      language,
      lines
        .map((line, row) =>
          rows.has(row) ? line.replace(/[^\r]/g, " ") : line,
        )
        .join("\n"),
      new Set(
        omitted.map(
          ({ conditional, branch }) => conditional.directives[branch] as number,
        ),
      ),
    );
    return (
      read && {
        trees: read.trees,
        reading: { ...read.reading, omitted, dead },
      }
    );
  };
  let kept = without([]);
  if (readsClean(kept)) return kept;
  const prose = dead.filter((item) => !readsAlone(item));
  if (prose.length > 0) {
    drop(kept);
    kept = without(prose);
    if (readsClean(kept)) return kept;
  }
  if (prose.length === dead.length) return kept;
  // The file has errors with the branches read. Without them it may have none.
  const bare = without(dead);
  const [used, unused] = readsClean(bare) ? [bare, kept] : [kept, bare];
  drop(unused);
  return used;
}

// A C, C++ or C# file that does not parse as written is read once for each
// pass, where those read every branch; else its own tree stays, with errors.
function readText(
  parser: Parser,
  language: TreeSitterLanguage,
  text: string,
  never?: ReadonlySet<number>,
): { trees: Tree[]; reading: Reading } | null {
  const parse = (text: string) => {
    parser.reset();
    return parser.parse(asParsed(language, text));
  };
  const whole = (text: string) => {
    const tree = parse(text);
    if (tree !== null && !tree.rootNode.hasError) return tree;
    tree?.delete();
    return undefined;
  };
  const written = parse(text);
  /* node:coverage disable */
  if (written === null) return null;
  /* node:coverage enable */
  const asWritten = { trees: [written], reading: AS_WRITTEN };
  if (!C_FAMILY.has(language) || !written.rootNode.hasError) return asWritten;
  const csharp = language === "csharp";
  const nodes = written.rootNode.descendantCount;
  const passes = passTexts(text, nodes, never, csharp);
  if (passes === undefined) return asWritten;
  const { depends, stopped, untied, keeps } = passes;
  const trees: Tree[] = [];
  // The branches no reading has read so far.
  const unread = new Set(keeps.flat());
  let failed = false;
  for (const [index, pass] of passes.branches.entries()) {
    const tree = whole(pass);
    if (tree === undefined) failed = true;
    else {
      trees.push(tree);
      for (const line of keeps[index] as number[]) unread.delete(line);
    }
  }
  // An unread combination is no build, if its branches are read in others.
  if (trees.length === 0 || unread.size > 0) {
    for (const read of trees) read.delete();
    return {
      trees: [written],
      reading: { ...AS_WRITTEN, ...(stopped && { stopped }) },
    };
  }
  written.delete();
  const kept = new Set(keeps.flat());
  const unreached = unreachedBranches(text, kept, never, csharp);
  return {
    trees,
    reading: {
      depends,
      ...(unreached.length > 0 && { unreached }),
      ...(untied && { untied }),
      ...(failed && { failed }),
    },
  };
}

async function run(input: AnalysisWorkerInput): Promise<AnalysisWorkerResult> {
  const timingEnabled = input.performanceTimingEnabled === true;
  const totalAnalysisStartedAt = timingEnabled ? performance.now() : 0;
  try {
    const parserInitializationStartedAt = timingEnabled ? performance.now() : 0;
    const { parser, query } = await grammarFor(input.language);
    const parserInitializationWallMs = timingEnabled
      ? performance.now() - parserInitializationStartedAt
      : 0;
    const parseStartedAt = timingEnabled ? performance.now() : 0;
    const read = readTrees(parser, input.language, input.content, query);
    const parseWallMs = timingEnabled ? performance.now() - parseStartedAt : 0;
    /* node:coverage disable */
    if (read === null) {
      return {
        ok: false,
        code: "TREESITTER_PARSE_FAILED",
        message: "The Tree-sitter runtime returned no syntax tree.",
      };
    }
    /* node:coverage enable */
    const { trees, reading } = read;
    try {
      const analysisStartedAt = timingEnabled ? performance.now() : 0;
      const result = analyzeInput(
        input.language,
        read.content ?? input.content,
        trees.map((tree) => tree.rootNode) as [Node, ...Node[]],
        query,
        input.path ?? "",
        reading,
      );
      if (!timingEnabled) return result;
      return {
        ...result,
        performanceTimings: {
          parserInitializationWallMs,
          parseWallMs,
          analysisWallMs: performance.now() - analysisStartedAt,
          totalAnalysisWallMs: performance.now() - totalAnalysisStartedAt,
        },
      };
    } finally {
      for (const tree of [...trees, ...(reading.replaced ?? [])]) tree.delete();
    }
  } catch (error) {
    if (error instanceof LanguagePackError)
      return { ok: false, code: error.code, message: error.message };
    return {
      ok: false,
      code: "TREESITTER_RUNTIME_ERROR",
      message:
        error instanceof Error
          ? error.message
          : "Unknown parser runtime error.",
    };
  }
}

/** Parse once and read one reference extract; nothing in the file runs. */
async function runReferences(
  input: AnalysisWorkerInput & { readonly references: ReferenceRequest },
): Promise<ReferenceRead> {
  if (!isReferenceLanguage(input.language))
    return {
      ok: false,
      code: "TREESITTER_REFERENCES_UNSUPPORTED",
      message: `no reference reader for ${input.language}`,
    };
  try {
    const { parser } = await grammarFor(input.language);
    parser.reset();
    const tree = parser.parse(
      input.language === "c"
        ? blankForParsing(input.content, "c")
        : input.content,
    );
    /* node:coverage disable */
    if (tree === null)
      return {
        ok: false,
        code: "TREESITTER_PARSE_FAILED",
        message: "The Tree-sitter runtime returned no syntax tree.",
      };
    /* node:coverage enable */
    try {
      return extractReferences(input.language, tree.rootNode, input.references);
    } finally {
      tree.delete();
    }
  } catch (error) {
    if (error instanceof LanguagePackError)
      return { ok: false, code: error.code, message: error.message };
    return {
      ok: false,
      code: "TREESITTER_RUNTIME_ERROR",
      message:
        error instanceof Error
          ? error.message
          : "Unknown parser runtime error.",
    };
  }
}

if (parentPort === null)
  throw new Error("Tree-sitter worker requires a parent port.");
globalThis.fetch = async () => {
  throw new Error(
    "Network access is disabled in Tree-sitter analysis workers.",
  );
};
const port = parentPort;
// The host sends one request at a time and waits for its reply.
port.on("message", (input: AnalysisWorkerInput) => {
  const { references } = input;
  const result =
    references === undefined
      ? run(input)
      : runReferences({ ...input, references });
  void result.then((value: AnalysisWorkerResult | ReferenceRead) =>
    port.postMessage({ id: input.id, result: value }),
  );
});
