// Elixir declares through macro calls, so the syntax tree only shows calls:
// `defmodule`, `def` and their relatives are read here. Each function is one
// symbol per module, name and arity, spanning all of its clauses.
import type { Node } from "web-tree-sitter";
import {
  type DefinitionCandidate,
  type Omission,
  clauseRanges,
  namedChildren,
} from "./syntax.js";

const FUNCTION_DEFINERS = new Set([
  "def",
  "defp",
  "defmacro",
  "defmacrop",
  "defguard",
  "defguardp",
  "defdelegate",
]);

/** Attributes that describe the declaration they precede. */
const FUNCTION_ATTRIBUTES = new Set(["doc", "spec", "impl", "typedoc"]);

/** Attributes that declare a type or a behaviour's callback. */
const DECLARING_ATTRIBUTES: Readonly<Record<string, "type" | "callback">> = {
  type: "type",
  typep: "type",
  opaque: "type",
  callback: "callback",
  macrocallback: "callback",
};

interface Clauses {
  readonly name: string;
  readonly qualifiedName: string;
  readonly definer: string;
  readonly kind: "function" | "type";
  readonly module: string;
  readonly nameNode: Node;
  /** Its clauses in file order: never empty. */
  readonly clauses: [Node, ...Node[]];
}

/** The named children that are code: a reader picks some of them by place. */
function codeChildren(node: Node): Node[] {
  return namedChildren(node, "code");
}

/** The name of a call to a local macro or function, such as `defmodule`. */
function calledName(node: Node): string | undefined {
  if (node.type !== "call") return undefined;
  const target = node.childForFieldName("target");
  return target?.type === "identifier" ? target.text : undefined;
}

function argumentsOf(call: Node): Node[] {
  return namedChildren(call)
    .filter((child) => child.type === "arguments")
    .flatMap(codeChildren);
}

function descendsInto(node: Node, matches: (node: Node) => boolean): boolean {
  return (
    matches(node) ||
    namedChildren(node).some((child) => descendsInto(child, matches))
  );
}

function dynamic(node: Node): Omission {
  return {
    node,
    code: "TREESITTER_ELIXIR_DYNAMIC_DEFINITION_UNAVAILABLE",
    message:
      "The name of this definition is built by code, so it is only known when that code runs.",
    reason: "elixir-unquoted-definition-name",
  };
}

interface Head {
  readonly name: string;
  readonly arity: number;
  readonly nameNode: Node;
}

/** `:"Elixir.Name"` is written out; `:"a#{b}"` is built. */
function isWrittenAtom(node: Node): boolean {
  return (
    node.type === "quoted_atom" &&
    namedChildren(node).every((child) => child.type !== "interpolation")
  );
}

/** `name(a, b) when guard`, a bare `name`, or an operator definition. */
function functionHead(argument: Node): Head | undefined {
  let head = argument;
  if (
    head.type === "binary_operator" &&
    head.childForFieldName("operator")?.type === "when"
  )
    head = head.childForFieldName("left") as Node;
  // `def (a ++ b)` defines the operator between the parentheses.
  if (head.type === "block" && codeChildren(head).length === 1)
    head = codeChildren(head)[0] as Node;
  if (head.type === "identifier")
    return { name: head.text, arity: 0, nameNode: head };
  if (head.type === "binary_operator" || head.type === "unary_operator") {
    const operator = head.childForFieldName("operator") as Node;
    return {
      name: operator.text,
      arity: head.type === "binary_operator" ? 2 : 1,
      nameNode: operator,
    };
  }
  const target =
    head.type === "call" ? head.childForFieldName("target") : undefined;
  if (target?.type !== "identifier" || target.text === "unquote")
    return undefined;
  const parameters = argumentsOf(head);
  if (parameters.some((item) => calledName(item) === "unquote_splicing"))
    return undefined;
  return { name: target.text, arity: parameters.length, nameNode: target };
}

/** The head of `@type head :: ...` or `@callback head :: ... when ...`. */
function attributeHead(argument: Node): Head | undefined {
  let typed = argument;
  if (
    typed.type === "binary_operator" &&
    typed.childForFieldName("operator")?.type === "when"
  )
    typed = typed.childForFieldName("left") as Node;
  return functionHead(
    typed.type === "binary_operator" &&
      typed.childForFieldName("operator")?.type === "::"
      ? (typed.childForFieldName("left") as Node)
      : typed,
  );
}

/** Whether a `defimpl` target names its module in the source. */
function isWrittenModule(node: Node): boolean {
  return (
    node.type === "alias" ||
    node.type === "atom" ||
    isWrittenAtom(node) ||
    node.text === "__MODULE__" ||
    (node.type === "dot" &&
      node.childForFieldName("left")?.text === "__MODULE__")
  );
}

/** `Elixir.Top` is `Top`: the prefix only says the name is written whole. */
function unprefixed(node: Node): string {
  return node.text.replace(/^(:"?)?Elixir\./, "$1").replace(/^:"(.*)"$/, "$1");
}

/** An atom or `Elixir.` name is whole; any other is nested in its module. */
function isAbsolute(node: Node): boolean {
  return /^(:|Elixir\.)/.test(node.text);
}

/** Whether `name` in `call` puts code of the run time into the module. */
function evaluatesIntoModule(call: Node): boolean {
  const target = call.childForFieldName("target")?.text;
  if (target === "Module.eval_quoted") return true;
  return (
    (target === "Code.eval_quoted" || target === "Code.eval_string") &&
    argumentsOf(call).some((item) =>
      ["__ENV__", "__MODULE__"].includes(item.text),
    )
  );
}

/** The macros a module runs before it compiles, when it names its own. */
function beforeCompileMacros(root: Node): Set<string> {
  const names = new Set(["__before_compile__"]);
  for (const node of root.descendantsOfType("unary_operator")) {
    const call = codeChildren(node as Node)[0];
    if (!call || calledName(call) !== "before_compile") continue;
    const hook = argumentsOf(call)[0];
    if (hook?.type !== "tuple") continue;
    const [module, name] = codeChildren(hook);
    if (module?.text === "__MODULE__" && name)
      names.add(name.text.replace(/^:/, ""));
  }
  return names;
}

/** Where a function's span starts: the `@doc`, `@spec` or `@impl` above it. */
function documentationStart(clause: Node): Node {
  let start = clause;
  let previous = clause.previousNamedSibling;
  while (previous !== null) {
    const attribute =
      previous.type === "unary_operator" ? codeChildren(previous)[0] : null;
    if (
      previous.type !== "comment" &&
      !(attribute && FUNCTION_ATTRIBUTES.has(String(calledName(attribute))))
    )
      break;
    if (previous.type !== "comment") start = previous;
    previous = previous.previousNamedSibling;
  }
  return start;
}

/** The module names a `defimpl` creates: `Protocol.Target` for each target. */
function implementationNames(
  call: Node,
  module: string | undefined,
): { names: string[]; nameNode: Node } | undefined {
  const [protocol, ...rest] = argumentsOf(call);
  if (protocol === undefined || !isWrittenModule(protocol)) return undefined;
  const target = rest
    .filter((item) => item.type === "keywords")
    .flatMap(codeChildren)
    .find((pair) => pair.childForFieldName("key")?.text.trim() === "for:")
    ?.childForFieldName("value");
  const written =
    target === null || target === undefined
      ? []
      : target.type === "list"
        ? codeChildren(target)
        : [target];
  if (!written.every(isWrittenModule)) return undefined;
  const targets =
    target === null || target === undefined
      ? module === undefined
        ? []
        : [module]
      : written.map((item) =>
          unprefixed(item).replace(/^__MODULE__/, module ?? "__MODULE__"),
        );
  return {
    names: targets.map((item) => `${unprefixed(protocol)}.${item}`),
    nameNode: protocol,
  };
}

function moduleCandidate(
  call: Node,
  name: string,
  nameNode: Node,
  kind: "class" | "interface",
  definer: string,
): DefinitionCandidate {
  return {
    name,
    kind,
    nativeKind: definer,
    definitionNode: call,
    nameNode,
    baseQualifiedName: name,
    qualifiedName: name,
    isDefinition: true,
  };
}

export function collectElixirCandidates(
  root: Node,
  omissions: Omission[],
): DefinitionCandidate[] {
  const modules: DefinitionCandidate[] = [];
  const hooks = beforeCompileMacros(root);
  const functions = new Map<string, Clauses>();

  const body = (call: Node, module: string): void => {
    for (const child of namedChildren(call))
      if (child.type === "do_block" || child.type === "arguments")
        visit(child, module);
  };

  const addClause = (clause: Omit<Clauses, "clauses">, node: Node) => {
    const known = functions.get(clause.qualifiedName);
    if (known === undefined)
      functions.set(clause.qualifiedName, { ...clause, clauses: [node] });
    else known.clauses.push(node);
  };

  /** `@type`, `@opaque` and `@callback` in a module. */
  const attribute = (node: Node, module: string): void => {
    const call = codeChildren(node)[0];
    if (call === undefined) return;
    const definer = String(calledName(call));
    // An attribute's name is the source's own, `@constructor` among them.
    const declares = Object.hasOwn(DECLARING_ATTRIBUTES, definer)
      ? DECLARING_ATTRIBUTES[definer]
      : undefined;
    const argument = argumentsOf(call)[0];
    if (declares === undefined || argument === undefined) return;
    const head = attributeHead(argument);
    if (head === undefined) {
      omissions.push(dynamic(node));
      return;
    }
    addClause(
      {
        name: head.name,
        qualifiedName: `${module}.${declares}:${head.name}/${head.arity}`,
        definer,
        kind: declares === "type" ? "type" : "function",
        module,
        nameNode: head.nameNode,
      },
      node,
    );
  };

  const visit = (node: Node, module: string | undefined): void => {
    const definer = calledName(node);
    // Quoted code is inserted elsewhere, by whoever evaluates it.
    if (definer === "quote") return;
    if (module !== undefined && node.type === "unary_operator") {
      if (node.childForFieldName("operator")?.type === "@") {
        attribute(node, module);
        return;
      }
    }
    if (
      module !== undefined &&
      node.type === "call" &&
      evaluatesIntoModule(node)
    ) {
      omissions.push({
        node,
        code: "TREESITTER_ELIXIR_DYNAMIC_DEFINITION_UNAVAILABLE",
        message:
          "Code evaluated into this module may define what only the run time knows.",
        reason: "elixir-evaluated-into-module",
      });
      return;
    }
    if (
      node.type === "call" &&
      node.childForFieldName("target")?.text === "Module.create"
    ) {
      omissions.push({
        node,
        code: "TREESITTER_ELIXIR_DYNAMIC_DEFINITION_UNAVAILABLE",
        message:
          "`Module.create` builds a module from quoted code, so it is only known at run time.",
        reason: "elixir-module-create",
      });
      return;
    }
    if (definer === "defmodule" || definer === "defprotocol") {
      const alias = argumentsOf(node)[0];
      if (alias === undefined) return;
      // Outside a module there is no `__MODULE__` to read it as.
      if (
        !isWrittenModule(alias) ||
        (module === undefined && alias.text.startsWith("__MODULE__"))
      ) {
        omissions.push(dynamic(node));
        return;
      }
      // A module written inside another one is nested in its namespace.
      const own = unprefixed(alias);
      const name =
        module === undefined || isAbsolute(alias)
          ? own
          : own.startsWith("__MODULE__")
            ? own.replace("__MODULE__", module)
            : `${module}.${own}`;
      modules.push(
        moduleCandidate(
          node,
          name,
          alias,
          definer === "defprotocol" ? "interface" : "class",
          definer,
        ),
      );
      body(node, name);
      return;
    }
    if (definer === "defimpl") {
      const implementation = implementationNames(node, module);
      if (implementation === undefined) {
        omissions.push(dynamic(node));
        return;
      }
      for (const name of implementation.names) {
        modules.push(
          moduleCandidate(
            node,
            name,
            implementation.nameNode,
            "class",
            definer,
          ),
        );
        body(node, name);
      }
      return;
    }
    if (
      module !== undefined &&
      (definer === "defstruct" || definer === "defexception")
    ) {
      modules.push({
        name: "__struct__",
        kind: "type",
        nativeKind: definer,
        definitionNode: node,
        nameNode: node.childForFieldName("target") as Node,
        baseQualifiedName: `${module}.__struct__`,
        qualifiedName: `${module}.__struct__`,
        containerName: module,
        isDefinition: true,
      });
      return;
    }
    if (
      module !== undefined &&
      definer !== undefined &&
      FUNCTION_DEFINERS.has(definer)
    ) {
      const argument = argumentsOf(node)[0];
      if (argument === undefined) return;
      const head = functionHead(argument);
      if (head === undefined) {
        omissions.push(dynamic(node));
        return;
      }
      // `use`ing this module, or compiling it, defines what the macro quotes.
      if (
        (head.name === "__using__" || hooks.has(head.name)) &&
        descendsInto(node, (item) => calledName(item) === "quote") &&
        namedChildren(node).some((child) =>
          descendsInto(child, (item) =>
            item.id === argument.id
              ? false
              : FUNCTION_DEFINERS.has(String(calledName(item))),
          ),
        )
      )
        omissions.push({
          node,
          code: "TREESITTER_ELIXIR_INJECTED_DEFINITIONS_UNAVAILABLE",
          message:
            "`__using__` and `@before_compile` macros define functions when a module compiles; they are not read.",
          reason: "elixir-using-macro-injects-definitions",
        });
      const qualifiedName = `${module}.${head.name}/${head.arity}`;
      addClause(
        {
          name: head.name,
          qualifiedName,
          definer,
          kind: "function",
          module,
          nameNode: head.nameNode,
        },
        node,
      );
      return;
    }
    for (const child of namedChildren(node)) visit(child, module);
  };

  visit(root, undefined);
  return [
    ...modules,
    ...[...functions.values()].map((group): DefinitionCandidate => {
      const first = group.clauses[0];
      const start = documentationStart(first).startPosition;
      const end = (group.clauses.at(-1) as Node).endPosition;
      return {
        name: group.name,
        kind: group.kind,
        nativeKind: group.definer,
        definitionNode: first,
        nameNode: group.nameNode,
        range: {
          startLine: start.row + 1,
          startColumn: start.column,
          endLine: end.row + 1,
          endColumn: end.column,
        },
        ...clauseRanges(
          group.clauses.map((clause) => ({
            startLine:
              clause === first ? start.row + 1 : clause.startPosition.row + 1,
            endLine: clause.endPosition.row + 1,
          })),
        ),
        baseQualifiedName: group.qualifiedName,
        qualifiedName: group.qualifiedName,
        containerName: group.module,
        isDefinition: true,
      };
    }),
  ].sort((a, b) => a.nameNode.startIndex - b.nameNode.startIndex);
}
