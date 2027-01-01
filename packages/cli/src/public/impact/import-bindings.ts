import { createHash } from "node:crypto";
import { loadTypeScript } from "../../operations/proof/source-code-readers.js";
import type { ExtractedSymbol } from "../../traceability/symbol-extract.js";
import { type PairedSymbol, symbolSpans } from "./firm-edit-code.js";

/**
 * What a JS or TS file imports and where it uses what it imports, for the
 * firm-edit gate: an import line belongs to no declaration, so a change of
 * imports is judged by the code that uses them. Every other language, and a
 * file the parser cannot read cleanly, has no reading here, and the gate
 * treats it as it treats any other line.
 *
 * Besides `import` statements, only top-level variables that take a whole
 * module or one of its exports by name from `require("m")` or `await
 * import("m")` are read as imports (see `requireBindings`). Anything else,
 * such as a nested pattern, a rest element or a computed key, is ordinary
 * code. Names are matched by their text, not by scope, so a parameter or local
 * named like an import counts as a use of it, which only errs toward asking.
 */

type TS = typeof import("typescript");
type Node = import("typescript").Node;
type Statement = import("typescript").Statement;
type BindingName = import("typescript").BindingName;
type BindingElement = import("typescript").BindingElement;
type Identifier = import("typescript").Identifier;
type Expression = import("typescript").Expression;
type ImportDeclaration = import("typescript").ImportDeclaration;
type ImportEquals = import("typescript").ImportEqualsDeclaration;
type ExternalModuleReference = import("typescript").ExternalModuleReference;
type ImportAttributes = import("typescript").ImportAttributes;
type StringLiteral = import("typescript").StringLiteral;

type ImportBinding = {
  /** Module, imported name and type-only mark: what the local name stands for. */
  readonly key: string;
  readonly typeOnly: boolean;
};

export type FileImports = {
  /**
   * Local name of each top-level import binding, the simple `require` and
   * `await import` variables among them (see `requireBindings`).
   */
  readonly bindings: ReadonlyMap<string, ImportBinding>;
  /** The `import "m"` statements, in order. */
  readonly sideEffects: string;
  /** The import statements that hold a comment, whitespace aside, sorted. */
  readonly commented: string;
  /** The `"use ..."` lines that stand before any statement, imports included. */
  readonly directives: string;
  /** The 1-based lines on which each name is used outside import statements. */
  readonly uses: ReadonlyMap<string, ReadonlySet<number>>;
  /** The names a top-level statement declares here, ambient ones aside. */
  readonly declared: ReadonlySet<string>;
  /** The file's text without its import statements and their blank lines. */
  readonly rest: string;
};

function scriptKind(ts: TS, filePath: string) {
  const extension = /\.([cm]?[jt]s|[jt]sx)$/i.exec(filePath)?.[1];
  if (extension === undefined) return undefined;
  const lower = extension.toLowerCase();
  if (lower === "tsx") return ts.ScriptKind.TSX;
  // The JavaScript kind reads JSX too.
  return lower.endsWith("ts") ? ts.ScriptKind.TS : ts.ScriptKind.JS;
}

/** The statements that import a module, `export import` not among them. */
function importStatement(
  ts: TS,
  node: Node,
): node is ImportDeclaration | ImportEquals {
  return (
    ts.isImportDeclaration(node) ||
    (ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference) &&
      node.modifiers === undefined)
  );
}

/**
 * The names and values of `with { ... }`, however they are spaced, quoted or
 * ordered; empty without one.
 */
function attributeKey(attributes: ImportAttributes | undefined): string {
  if (attributes === undefined) return "";
  return JSON.stringify(
    attributes.elements
      .map(({ name, value }) => [name.text, (value as StringLiteral).text])
      .sort(),
  );
}

/** The bindings and side-effect module of one import statement. */
function readStatement(
  ts: TS,
  node: ImportDeclaration | ImportEquals,
  bind: (local: string, key: unknown[], typeOnly: boolean) => void,
  sideEffect: (module: string) => void,
): void {
  if (ts.isImportEqualsDeclaration(node)) {
    const { expression } = node.moduleReference as ExternalModuleReference;
    bind(
      node.name.text,
      [expression.getText().slice(1, -1), "="],
      node.isTypeOnly,
    );
    return;
  }
  const specifier = node.moduleSpecifier.getText().slice(1, -1);
  const module = `${specifier}${attributeKey(node.attributes)}`;
  const clause = node.importClause;
  if (clause === undefined) {
    sideEffect(module);
    return;
  }
  const typeOnly = clause.isTypeOnly;
  const named = clause.namedBindings;
  if (clause.name !== undefined)
    bind(clause.name.text, [module, "default"], typeOnly);
  if (named === undefined) return;
  if (ts.isNamespaceImport(named)) {
    bind(named.name.text, [module, "*"], typeOnly);
    return;
  }
  // `import {} from "m"` binds nothing and still runs the module.
  if (named.elements.length === 0 && clause.name === undefined && !typeOnly)
    sideEffect(module);
  for (const element of named.elements)
    bind(
      element.name.text,
      [module, (element.propertyName ?? element.name).text],
      typeOnly || element.isTypeOnly,
    );
}

/** The names a top-level statement declares that hold something at run time. */
function declaredNames(
  ts: TS,
  statement: Statement,
  declare: (name: string) => void,
): void {
  const { modifiers } = statement as { modifiers?: readonly Node[] };
  if (modifiers?.some((each) => each.kind === ts.SyntaxKind.DeclareKeyword))
    return;
  const pattern = (name: BindingName): void => {
    if (ts.isIdentifier(name)) declare(name.text);
    else
      for (const element of name.elements)
        if (ts.isBindingElement(element)) pattern(element.name);
  };
  if (ts.isVariableStatement(statement))
    for (const each of statement.declarationList.declarations)
      pattern(each.name);
  else if (
    ts.isFunctionDeclaration(statement) ||
    ts.isClassDeclaration(statement) ||
    ts.isEnumDeclaration(statement) ||
    ts.isModuleDeclaration(statement)
  ) {
    const name = statement.name?.text;
    if (name !== undefined) declare(name);
  }
}

/** The expression inside any parentheses around it. */
function unwrapped(ts: TS, node: Expression): Expression {
  return ts.isParenthesizedExpression(node)
    ? unwrapped(ts, node.expression)
    : node;
}

/**
 * The module a `require("m")` call or an `await import("m")` names, undefined
 * for anything else.
 */
function requiredModule(ts: TS, node: Expression): string | undefined {
  let call = unwrapped(ts, node);
  const awaited = ts.isAwaitExpression(call);
  if (ts.isAwaitExpression(call)) call = unwrapped(ts, call.expression);
  if (!ts.isCallExpression(call) || call.arguments.length !== 1)
    return undefined;
  const loads = awaited
    ? call.expression.kind === ts.SyntaxKind.ImportKeyword
    : ts.isIdentifier(call.expression) && call.expression.text === "require";
  const [module] = call.arguments as unknown as [Node];
  return loads && ts.isStringLiteral(module) ? module.text : undefined;
}

/**
 * `a`, `b: c` or `"b": c` in an object pattern, with or without a default:
 * one name for one property.
 */
function plainElement(ts: TS, element: BindingElement): boolean {
  const { name, propertyName, dotDotDotToken } = element;
  return (
    ts.isIdentifier(name) &&
    dotDotDotToken === undefined &&
    (propertyName === undefined ||
      ts.isIdentifier(propertyName) ||
      ts.isStringLiteral(propertyName))
  );
}

/**
 * The names a top-level `const`, `let` or `var` takes from a module in one of
 * the simple forms: `x = require("m")`, `{ a, b: c = d } = require("m")` and
 * `x = require("m").y`, each also with `await import("m")`. Anything more is
 * ordinary code.
 */
function requireBindings(
  ts: TS,
  statement: Statement,
  bind: (local: string, key: unknown[]) => void,
): void {
  if (
    !ts.isVariableStatement(statement) ||
    // `using` holds a resource to dispose of, not a module.
    statement.declarationList.flags & ts.NodeFlags.Using
  )
    return;
  for (const { name, initializer } of statement.declarationList.declarations) {
    if (initializer === undefined) continue;
    const module = requiredModule(ts, initializer);
    if (module !== undefined) {
      if (ts.isIdentifier(name)) bind(name.text, [module, "="]);
      else if (
        ts.isObjectBindingPattern(name) &&
        name.elements.every((element) => plainElement(ts, element))
      )
        for (const element of name.elements)
          bind((element.name as Identifier).text, [
            module,
            ((element.propertyName ?? element.name) as Identifier).text,
          ]);
    } else if (
      ts.isPropertyAccessExpression(initializer) &&
      ts.isIdentifier(name)
    ) {
      const owner = requiredModule(ts, initializer.expression);
      if (owner !== undefined) bind(name.text, [owner, initializer.name.text]);
    }
  }
}

/** Whether an identifier only names a property, member or export. */
function namesNoBinding(ts: TS, node: Node): boolean {
  const parent = node.parent;
  if (ts.isPropertyAccessExpression(parent)) return parent.name === node;
  if (ts.isQualifiedName(parent)) return parent.right === node;
  if (ts.isBindingElement(parent)) return parent.propertyName === node;
  if (ts.isExportSpecifier(parent))
    return (
      parent.parent.parent.moduleSpecifier !== undefined ||
      (parent.propertyName !== undefined && parent.name === node)
    );
  return (
    (ts.isPropertyAssignment(parent) ||
      ts.isPropertyDeclaration(parent) ||
      ts.isPropertySignature(parent) ||
      ts.isMethodDeclaration(parent) ||
      ts.isMethodSignature(parent) ||
      ts.isGetAccessorDeclaration(parent) ||
      ts.isSetAccessorDeclaration(parent) ||
      ts.isEnumMember(parent) ||
      ts.isJsxAttribute(parent)) &&
    parent.name === node
  );
}

/**
 * The text less the marked import statements, with the blank lines beside
 * them: what is left is the same however the imports are ordered or grouped.
 */
function withoutImports(marked: string, mark: string): string {
  const out: string[] = [];
  let blank: string[] = [];
  let afterImport = false;
  const rows = marked.split("\n");
  // The newline at the end of the file stays, whatever stood on the last line.
  const end = marked.endsWith("\n") ? "\n" : "";
  if (end !== "") rows.pop();
  for (const row of rows) {
    const text = row.split(mark).join("");
    if (text !== row && text.trim() === "") {
      blank = [];
      afterImport = true;
    } else if (text.trim() === "") {
      if (!afterImport) blank.push(text);
    } else {
      out.push(...blank, text);
      blank = [];
      afterImport = false;
    }
  }
  return [...out, ...blank].join("\n") + end;
}

/**
 * The imports of a JS or TS file, or undefined for another language or a text
 * the parser does not read cleanly.
 */
export function readImports(
  content: string,
  filePath: string,
): FileImports | undefined {
  const ts = loadTypeScript(process.cwd());
  if (ts === null) return undefined;
  const kind = scriptKind(ts, filePath);
  if (kind === undefined) return undefined;
  const source = ts.createSourceFile(
    filePath,
    content,
    ts.ScriptTarget.Latest,
    true,
    kind,
  );
  const { parseDiagnostics } = source as unknown as {
    parseDiagnostics: readonly unknown[];
  };
  if (parseDiagnostics.length > 0) return undefined;

  const bindings = new Map<string, ImportBinding>();
  const sideEffects: string[] = [];
  const directives: string[] = [];
  const declared = new Set<string>();
  const commented: string[] = [];
  const bind = (local: string, key: unknown[], typeOnly: boolean) => {
    const earlier = bindings.get(local);
    bindings.set(local, {
      key: `${earlier?.key ?? ""}${JSON.stringify([...key, typeOnly])}`,
      typeOnly: typeOnly && (earlier?.typeOnly ?? true),
    });
  };
  // Stands for a removed statement, so it must be text the file does not
  // hold: a string may hold a literal NUL. Its one NUL stands first, so no
  // occurrence can straddle the mark and the file's own text.
  // rationale: started empty, the loop below still ends on a text the file
  // does not hold, which reads every file the same.
  // Stryker disable next-line StringLiteral
  let mark = "\u0000";
  while (content.includes(mark)) mark += "\u0001";
  let marked = "";
  let copied = 0;
  let prologue = true;
  for (const statement of source.statements) {
    prologue &&=
      ts.isExpressionStatement(statement) &&
      ts.isStringLiteral(statement.expression);
    if (prologue) directives.push(statement.getText());
    if (!importStatement(ts, statement)) {
      declaredNames(ts, statement, (name) => declared.add(name));
      // What a loaded module binds is imported, not declared by the file.
      requireBindings(ts, statement, (local, key) => {
        bind(local, key, false);
        declared.delete(local);
      });
      continue;
    }
    marked += content.slice(copied, statement.getStart()) + mark;
    copied = statement.getEnd();
    // A module path such as "https://..." reads as a comment too, which only
    // asks that its statement stay as written.
    const text = statement.getText();
    if (/\/[/*]/.test(text)) commented.push(text.replace(/\s+/g, " "));
    readStatement(ts, statement, bind, (module) => sideEffects.push(module));
  }

  const uses = new Map<string, Set<number>>();
  const starts = [0];
  for (let at = content.indexOf("\n"); at >= 0; at = content.indexOf("\n", at))
    starts.push(++at);
  const lineAt = (position: number) => {
    let line = starts.length;
    while ((starts[line - 1] as number) > position) line--;
    return line;
  };
  const visit = (node: Node): void => {
    if (importStatement(ts, node)) return;
    if (ts.isIdentifier(node) && !namesNoBinding(ts, node)) {
      const lines = uses.get(node.text) ?? new Set<number>();
      uses.set(node.text, lines.add(lineAt(node.getStart())));
    }
    ts.forEachChild(node, visit);
  };
  ts.forEachChild(source, visit);

  return {
    bindings,
    sideEffects: JSON.stringify(sideEffects),
    commented: JSON.stringify(commented.sort()),
    directives: JSON.stringify(directives),
    uses,
    declared,
    rest: withoutImports(marked + content.slice(copied), mark),
  };
}

/** The local names whose binding differs, type-only ones included. */
function differingBindings(before: FileImports, after: FileImports): string[] {
  return [...new Set([...before.bindings.keys(), ...after.bindings.keys()])]
    .filter(
      (name) =>
        before.bindings.get(name)?.key !== after.bindings.get(name)?.key,
    )
    .sort();
}

/**
 * The local names that stand for something else after the change. A name that
 * is only a type on each side that has it changes nothing that runs.
 */
export function changedBindings(
  before: FileImports,
  after: FileImports,
): string[] {
  return differingBindings(before, after).filter(
    (name) =>
      !(
        (before.bindings.get(name)?.typeOnly ?? true) &&
        (after.bindings.get(name)?.typeOnly ?? true)
      ),
  );
}

/** Of `names`, those used on the symbol's own lines. */
function usedBy(
  imports: FileImports,
  symbol: PairedSymbol,
  names: Iterable<string>,
): string[] {
  const spans = symbolSpans(symbol);
  const others = symbol.otherLines?.();
  return [...names].filter((name) =>
    [...(imports.uses.get(name) ?? new Set<number>())].some(
      (line) =>
        !others?.has(line) &&
        spans.some((span) => span.startLine <= line && line <= span.endLine),
    ),
  );
}

/**
 * For each symbol whose lines use a name the change binds to something else,
 * those names. A name the file declared itself before and imports now has
 * moved, not been swapped, and is not counted: editing that declaration asked
 * nothing of its callers either, and the moved code is judged where it went.
 * Empty when either text has no reading.
 */
export function changedImportUses(input: {
  filePath: string;
  content: string;
  baseContent: string;
  symbols: readonly ExtractedSymbol[];
}): Map<ExtractedSymbol, readonly string[]> {
  const found = new Map<ExtractedSymbol, readonly string[]>();
  const after = readImports(input.content, input.filePath);
  const before = readImports(input.baseContent, input.filePath);
  if (after === undefined || before === undefined) return found;
  const changed = changedBindings(before, after).filter(
    (name) => !before.declared.has(name),
  );
  for (const symbol of input.symbols) {
    const names = usedBy(after, symbol, changed);
    if (names.length > 0) found.set(symbol, names);
  }
  return found;
}

/**
 * Whether the change to a file only reorders or regroups its imports, or adds
 * or removes bindings no other line uses: nothing outside the import
 * statements differs, the side-effect imports, the directives and the import
 * statements that hold a comment are the same, and every binding the file
 * uses, type-only ones included, stands for what it did.
 */
export function unusedImportOnlyChange(input: {
  filePath: string;
  content: string;
  baseContent: string;
}): boolean {
  if (input.content === input.baseContent) return false;
  const after = readImports(input.content, input.filePath);
  const before = readImports(input.baseContent, input.filePath);
  return (
    after !== undefined &&
    before !== undefined &&
    after.rest === before.rest &&
    after.sideEffects === before.sideEffects &&
    after.directives === before.directives &&
    after.commented === before.commented &&
    differingBindings(before, after).every((name) => !after.uses.has(name))
  );
}

/**
 * A hash of what every imported name the symbol's lines use stands for, which
 * a review records so that it goes stale when one of them is swapped.
 * Undefined when the file has no reading.
 */
export function symbolImportsHash(
  content: string,
  filePath: string,
  symbol: PairedSymbol,
): string | undefined {
  const imports = readImports(content, filePath);
  if (imports === undefined) return undefined;
  const used = usedBy(imports, symbol, imports.bindings.keys())
    .sort()
    .map(
      (name) => `${name}\0${(imports.bindings.get(name) as ImportBinding).key}`,
    );
  return `sha256:${createHash("sha256").update(used.join("\n")).digest("hex")}`;
}
