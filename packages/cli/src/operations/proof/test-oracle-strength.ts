/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import path from "node:path";
import type * as TS from "typescript";
import type { ForbiddenMockSymbol } from "../test-plan/derive-test-plan.js";
import { requireTypeScript } from "./typescript-parser.js";

export type OracleFindingKind =
  | "zero_assertions"
  | "tautological_assertion"
  | "unguarded_conditional_assertion"
  | "forbidden_target_mock"
  | "no_test_read";

export type OracleStrengthFinding = Readonly<{
  kind: OracleFindingKind;
  line: number;
  testTitle?: string;
  message: string;
}>;

export type OracleStrengthOptions = Readonly<{
  testFile: string;
  forbiddenMockSymbols?: readonly ForbiddenMockSymbol[];
  /** Names of assertion helpers that neither start with `expect` nor `assert`. */
  assertionHelpers?: readonly string[];
  /** Workspace whose TypeScript install is preferred. Default: the current directory. */
  workspaceRoot?: string;
}>;

export type OracleStrengthReport = Readonly<{
  testFile: string;
  passed: boolean;
  testCount: number;
  findings: readonly OracleStrengthFinding[];
}>;

// Modifiers that keep a test/it call a test declaration. `describe`, hooks,
// `step` and the like are not listed, so they are not read as tests.
const TEST_MODIFIERS = new Set([
  "concurrent",
  "each",
  "effect",
  "extend",
  "failing",
  "failingIf",
  "fails",
  "fixme",
  "for",
  "if",
  "live",
  "only",
  "runIf",
  "scoped",
  "scopedLive",
  "sequential",
  "serial",
  "skip",
  "skipIf",
  "slow",
  "todo",
  "todoIf",
]);
// Calls that take a title or a name and a function but declare no test.
const NOT_TEST_CALLS = new Set([
  "addEventListener",
  "afterAll",
  "afterEach",
  "beforeAll",
  "beforeEach",
  "context",
  "describe",
  "doMock",
  "fdescribe",
  "mock",
  "module",
  "on",
  "once",
  "spyOn",
  "suite",
  "xdescribe",
]);
const ASSERT_MODULES = new Set([
  "assert",
  "assert/strict",
  "node:assert",
  "node:assert/strict",
  "chai",
]);
const ASSERTION_NAME_RE = /^(?:expect|assert)(?:$|[A-Z_])|^prop_assert$/;
const MODULE_MOCKS = new Set([
  "mock.module",
  "vi.mock",
  "vi.doMock",
  "jest.mock",
  "jest.doMock",
]);
// `expect.any(x)` and its like build an expected value; they check nothing.
const ASYMMETRIC_MATCHERS = new Set([
  "any",
  "anything",
  "arrayContaining",
  "closeTo",
  "objectContaining",
  "stringContaining",
  "stringMatching",
]);
const EQUALITY_MATCHERS = new Set(["toBe", "toEqual", "toStrictEqual"]);
const ASSERT_EQUALITIES = new Set([
  "equal",
  "strictEqual",
  "deepEqual",
  "deepStrictEqual",
]);

type Declaration =
  | Readonly<{ kind: "function"; node: TS.FunctionLikeDeclaration }>
  | Readonly<{ kind: "value"; node: TS.Expression; constant: boolean }>
  /** A loop binding over an array literal: the expression of each row. */
  | Readonly<{ kind: "row"; values: readonly TS.Expression[] }>
  /** A parameter, an import, a class and other names with nothing to read. */
  | Readonly<{ kind: "opaque" }>;

const OPAQUE: Declaration = { kind: "opaque" };

/** What a name means where it is used, by lexical scope. */
function lexicalScopes(ts: typeof TS) {
  const binds = (name: TS.BindingName, wanted: string): boolean =>
    ts.isIdentifier(name)
      ? name.text === wanted
      : name.elements.some(
          (element) =>
            ts.isBindingElement(element) && binds(element.name, wanted),
        );

  const variable = (
    list: TS.VariableDeclarationList,
    name: string,
  ): Declaration | undefined => {
    for (const declaration of list.declarations) {
      if (!binds(declaration.name, name)) continue;
      const value = declaration.initializer;
      if (!ts.isIdentifier(declaration.name) || !value) return OPAQUE;
      if (ts.isArrowFunction(value) || ts.isFunctionExpression(value)) {
        return { kind: "function", node: value };
      }
      const constant = (list.flags & ts.NodeFlags.Const) !== 0;
      return { kind: "value", node: value, constant };
    }
    return undefined;
  };

  const inStatements = (
    statements: readonly TS.Statement[],
    name: string,
  ): Declaration | undefined => {
    for (const statement of statements) {
      if (ts.isVariableStatement(statement)) {
        const found = variable(statement.declarationList, name);
        if (found) return found;
      } else if (ts.isFunctionDeclaration(statement)) {
        if (statement.name?.text === name) {
          return { kind: "function", node: statement };
        }
      } else if (ts.isClassDeclaration(statement)) {
        if (statement.name?.text === name) return OPAQUE;
      } else if (ts.isImportDeclaration(statement)) {
        const clause = statement.importClause;
        const bindings = clause?.namedBindings;
        const names = !bindings
          ? []
          : ts.isNamespaceImport(bindings)
            ? [bindings.name]
            : bindings.elements.map((element) => element.name);
        if ([clause?.name, ...names].some((id) => id?.text === name)) {
          return OPAQUE;
        }
      }
    }
    return undefined;
  };

  // `for (const [a, b] of [["x", "y"]])`: what `b` is in each row.
  const loopBinding = (
    loop: TS.ForOfStatement,
    name: string,
  ): Declaration | undefined => {
    const list = loop.initializer;
    if (!ts.isVariableDeclarationList(list)) return undefined;
    const bound = list.declarations[0]?.name;
    if (!bound || !binds(bound, name)) return undefined;
    let source: TS.Expression = loop.expression;
    while (ts.isAsExpression(source)) source = source.expression;
    if (!ts.isArrayLiteralExpression(source)) return OPAQUE;
    if (ts.isIdentifier(bound)) {
      return { kind: "row", values: [...source.elements] };
    }
    if (!ts.isArrayBindingPattern(bound)) return OPAQUE;
    const at = bound.elements.findIndex(
      (element) =>
        ts.isBindingElement(element) &&
        ts.isIdentifier(element.name) &&
        element.name.text === name,
    );
    const values = source.elements.flatMap((row) => {
      const value = ts.isArrayLiteralExpression(row)
        ? row.elements[at]
        : undefined;
      return value ? [value] : [];
    });
    return { kind: "row", values };
  };

  const inScope = (node: TS.Node, name: string): Declaration | undefined => {
    if (ts.isSourceFile(node) || ts.isBlock(node) || ts.isModuleBlock(node)) {
      return inStatements(node.statements, name);
    }
    if (ts.isCaseBlock(node)) {
      return inStatements(
        node.clauses.flatMap((clause) => [...clause.statements]),
        name,
      );
    }
    if (ts.isForOfStatement(node)) return loopBinding(node, name);
    if (ts.isForStatement(node) || ts.isForInStatement(node)) {
      const list = node.initializer;
      return list && ts.isVariableDeclarationList(list)
        ? variable(list, name) && OPAQUE
        : undefined;
    }
    if (ts.isCatchClause(node)) {
      const caught = node.variableDeclaration?.name;
      return caught && binds(caught, name) ? OPAQUE : undefined;
    }
    if (ts.isFunctionLike(node)) {
      if (node.parameters.some((p) => binds(p.name, name))) return OPAQUE;
      return ts.isFunctionExpression(node) && node.name?.text === name
        ? { kind: "function", node }
        : undefined;
    }
    return undefined;
  };

  const declarationOf = (
    name: string,
    from: TS.Node,
  ): Declaration | undefined => {
    for (let at: TS.Node | undefined = from; at; at = at.parent) {
      const found = inScope(at, name);
      if (found) return found;
    }
    return undefined;
  };

  return {
    declarationOf,
    functionOf: (name: string, from: TS.Node) => {
      const found = declarationOf(name, from);
      return found?.kind === "function" ? found.node : undefined;
    },
    initializerOf: (name: string, from: TS.Node) => {
      const found = declarationOf(name, from);
      return found?.kind === "value" ? found.node : undefined;
    },
  };
}

/**
 * Inspect a TypeScript/JavaScript test file, through its syntax tree, for
 * weak-oracle patterns: tests with no assertion, assertions that cannot fail,
 * tests whose assertions all sit under an `if`, and mocks of forbidden target
 * symbols (`implements` / `constrained_by`). A file with calls that look like
 * tests, none of which it can read, does not pass.
 *
 * Limits: a `throw` is an assertion only in the test's own body (its blocks,
 * loops and `if`s), not in a helper or in a function nested in that body. A
 * helper asserts through an assertion call, by name or passed by reference.
 * Tests are read from `test`, `it`, their imported or assigned aliases and
 * their known modifiers.
 *
 * `testFile` and each forbidden symbol's `sourceFile` are relative to the same
 * root, so that relative mock specifiers can be resolved.
 */
export function analyzeTestOracleStrength(
  source: string,
  options: OracleStrengthOptions,
): OracleStrengthReport {
  const ts = requireTypeScript(options.workspaceRoot ?? process.cwd());
  const file = ts.createSourceFile(
    options.testFile,
    source,
    ts.ScriptTarget.Latest,
    true,
  );
  const findings: OracleStrengthFinding[] = [];
  const lineOf = (node: TS.Node) =>
    file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;

  // Names the file imports: assert modules and test declarations.
  const assertImports = new Set<string>();
  const testImports = new Set<string>();
  const collect = (node: TS.Node): void => {
    if (
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier) &&
      ASSERT_MODULES.has(node.moduleSpecifier.text)
    ) {
      const clause = node.importClause;
      if (clause?.name) assertImports.add(clause.name.text);
      const named = clause?.namedBindings;
      if (named && ts.isNamespaceImport(named)) {
        assertImports.add(named.name.text);
      } else if (named) {
        for (const element of named.elements) {
          assertImports.add(element.name.text);
        }
      }
    }
    if (ts.isImportSpecifier(node)) {
      const imported = (node.propertyName ?? node.name).text;
      if (imported === "test" || imported === "it") {
        testImports.add(node.name.text);
      }
    }
    ts.forEachChild(node, collect);
  };
  collect(file);

  const { declarationOf, functionOf, initializerOf } = lexicalScopes(ts);

  // The dotted names of a callee: `test.skipIf(x)` is ["test", "skipIf"] and
  // `expect(a).not.toBe` is ["expect", "not", "toBe"].
  const chain = (node: TS.Expression): string[] => {
    if (ts.isIdentifier(node)) return [node.text];
    if (ts.isPropertyAccessExpression(node)) {
      return [...chain(node.expression), node.name.text];
    }
    if (
      ts.isCallExpression(node) ||
      ts.isNonNullExpression(node) ||
      ts.isParenthesizedExpression(node)
    ) {
      return chain(node.expression);
    }
    if (ts.isTaggedTemplateExpression(node)) return chain(node.tag);
    return [];
  };

  const isTestReference = (
    node: TS.Expression,
    seen: ReadonlySet<string> = new Set(),
  ): boolean => {
    if (ts.isConditionalExpression(node)) {
      return (
        isTestReference(node.whenTrue, seen) ||
        isTestReference(node.whenFalse, seen)
      );
    }
    const [root, ...modifiers] = chain(node);
    if (root === undefined) return false;
    if (!modifiers.every((name) => TEST_MODIFIERS.has(name))) return false;
    if (testImports.has(root)) return true;
    if (root === "test" || root === "it") return !functionOf(root, node);
    const alias = initializerOf(root, node);
    return (
      alias !== undefined &&
      !seen.has(root) &&
      isTestReference(alias, new Set([...seen, root]))
    );
  };

  // Whether each local helper asserts. A helper is entered as false before its
  // body is read, which ends recursion between helpers.
  const helperAsserts = new Map<TS.Node, boolean>();

  // `expect(x);`, `void expect(x)` and `expect(x).toBeTruthy;` call no matcher,
  // so they check nothing. chai asserts by property, after `.to`. A file's own
  // function named `expect` is read as the helper it is.
  const isMatcherlessExpect = (call: TS.CallExpression): boolean => {
    const [root, modifier, ...more] = chain(call.expression);
    if (root !== "expect" || functionOf(root, call) || more.length > 0) {
      return false;
    }
    if (modifier && modifier !== "soft" && modifier !== "poll") return false;
    let node: TS.Expression = call;
    const members: string[] = [];
    for (;;) {
      const parent: TS.Node = node.parent;
      if (ts.isPropertyAccessExpression(parent)) {
        members.push(parent.name.text);
      } else if (
        !ts.isParenthesizedExpression(parent) &&
        !ts.isAwaitExpression(parent) &&
        !ts.isVoidExpression(parent) &&
        !ts.isNonNullExpression(parent)
      ) {
        break;
      }
      node = parent as TS.Expression;
    }
    if (members.includes("to")) return false;
    // Discarded: a statement, or all a callback such as `() => expect(x)` does.
    const { parent } = node;
    return (
      ts.isExpressionStatement(parent) ||
      (ts.isArrowFunction(parent) && ts.isCallExpression(parent.parent))
    );
  };

  // Whether a local helper's body asserts.
  const helperBodyAsserts = (helper: TS.FunctionLikeDeclaration): boolean => {
    const known = helperAsserts.get(helper);
    if (known !== undefined) return known;
    helperAsserts.set(helper, false);
    const asserts = hasAssertion(helper, false);
    helperAsserts.set(helper, asserts);
    return asserts;
  };

  // The local functions a called expression can stand for: a helper by name,
  // or members of an object literal, such as `{ a: first, b: second }[key]`.
  // A key known only when the test runs can stand for any member.
  const candidates = (
    node: TS.Expression,
    seen: Set<TS.Node>,
  ): TS.FunctionLikeDeclaration[] => {
    if (ts.isFunctionExpression(node) || ts.isArrowFunction(node))
      return [node];
    if (ts.isIdentifier(node)) {
      const found = declarationOf(node.text, node);
      if (found?.kind === "function") return [found.node];
      if (found?.kind !== "value" || seen.has(found.node)) return [];
      return candidates(found.node, seen.add(found.node));
    }
    return membersOf(node, seen).flatMap((member) => {
      if (ts.isMethodDeclaration(member)) return [member];
      if (ts.isShorthandPropertyAssignment(member)) {
        return candidates(member.name, seen);
      }
      return ts.isPropertyAssignment(member)
        ? candidates(member.initializer, seen)
        : [];
    });
  };

  // The object literal members that `object.name` or `object[key]` can read.
  const membersOf = (
    node: TS.Expression,
    seen: Set<TS.Node>,
  ): TS.ObjectLiteralElementLike[] => {
    let key: string | undefined;
    if (ts.isPropertyAccessExpression(node)) key = node.name.text;
    else if (ts.isElementAccessExpression(node)) {
      const argument = node.argumentExpression;
      if (ts.isStringLiteralLike(argument)) key = argument.text;
    } else return [];
    return objectsOf(node.expression, seen).flatMap((object) =>
      object.properties.filter(
        (member) =>
          key === undefined ||
          (member.name !== undefined && propertyName(member.name) === key),
      ),
    );
  };

  const objectsOf = (
    node: TS.Expression,
    seen: Set<TS.Node>,
  ): TS.ObjectLiteralExpression[] => {
    if (ts.isObjectLiteralExpression(node)) return [node];
    if (
      ts.isParenthesizedExpression(node) ||
      ts.isAsExpression(node) ||
      ts.isSatisfiesExpression(node) ||
      ts.isNonNullExpression(node)
    ) {
      return objectsOf(node.expression, seen);
    }
    // `Object.freeze({ ... })`
    if (ts.isCallExpression(node)) {
      const [argument] = node.arguments;
      return chain(node.expression).join(".") === "Object.freeze" && argument
        ? objectsOf(argument, seen)
        : [];
    }
    if (ts.isIdentifier(node)) {
      const value = initializerOf(node.text, node);
      if (!value || seen.has(value)) return [];
      return objectsOf(value, seen.add(value));
    }
    return membersOf(node, seen).flatMap((member) =>
      ts.isPropertyAssignment(member)
        ? objectsOf(member.initializer, seen)
        : [],
    );
  };

  const propertyName = (name: TS.PropertyName): string | undefined =>
    ts.isIdentifier(name) || ts.isStringLiteralLike(name)
      ? name.text
      : undefined;

  const callsAsserting = (callee: TS.Expression): boolean =>
    candidates(callee, new Set()).some(helperBodyAsserts);

  const isAssertionCall = (call: TS.CallExpression): boolean => {
    if (isMatcherlessExpect(call)) return false;
    const names = chain(call.expression);
    const root = names[0];
    const last = names.at(-1);
    if (root !== undefined && last !== undefined) {
      if (root === "expect" && ASYMMETRIC_MATCHERS.has(last)) return false;
      if (
        assertImports.has(root) ||
        names.includes("assert") ||
        names.includes("expect") ||
        ASSERTION_NAME_RE.test(last) ||
        (options.assertionHelpers ?? []).includes(last)
      ) {
        return true;
      }
    }
    if (callsAsserting(call.expression)) return true;
    // `items.forEach(check)` runs the helper it names.
    return call.arguments.some(
      (argument) => ts.isIdentifier(argument) && callsAsserting(argument),
    );
  };

  // The functions that are a test's own body: its callback, or the function a
  // wrapper such as `withWorkspace(...)` is given. A `throw` elsewhere (a stub,
  // a callback, a helper's guard) is not the test's check.
  const testBodies = new Set<TS.Node>();
  const ownsThrows = (node: TS.Node, outer: boolean): boolean =>
    outer && (!ts.isFunctionLike(node) || testBodies.has(node));

  const hasAssertion = (node: TS.Node, own: boolean): boolean => {
    if (own && ts.isThrowStatement(node)) return true;
    if (ts.isCallExpression(node) && isAssertionCall(node)) return true;
    return (
      ts.forEachChild(
        node,
        (child) => hasAssertion(child, ownsThrows(child, own)) || undefined,
      ) ?? false
    );
  };

  // Whether some assertion runs whatever the `if` conditions turn out to be.
  const assertsOnEveryPath = (node: TS.Node, own: boolean): boolean => {
    const every = (child: TS.Node) =>
      assertsOnEveryPath(child, ownsThrows(child, own));
    if (own && ts.isThrowStatement(node)) return true;
    if (ts.isNewExpression(node) && resolvesOnlyAfterAsserting(node)) {
      return true;
    }
    if (ts.isBlock(node) && coveredByTwoIfs(node, every)) return true;
    if (ts.isCallExpression(node) && isAssertionCall(node)) {
      return true;
    }
    if (ts.isIfStatement(node)) {
      if (every(node.expression)) return true;
      // `if (bad) throw ...` and `if (bad) assert.fail()` are the assertion.
      if (failsOutright(node.thenStatement, own)) return true;
      const otherwise = node.elseStatement;
      if (!otherwise) return false;
      if (failsOutright(otherwise, own)) return true;
      return every(node.thenStatement) && every(otherwise);
    }
    return ts.forEachChild(node, (child) => every(child) || undefined) ?? false;
  };

  // `if (ok) ...; if (!ok) ...`, side by side: one of the two runs. The
  // condition must be one that reads the same twice.
  const coveredByTwoIfs = (
    block: TS.Block,
    every: (node: TS.Node) => boolean,
  ): boolean =>
    block.statements.some((first, index) => {
      const second = block.statements[index + 1];
      return (
        second !== undefined &&
        ts.isIfStatement(first) &&
        ts.isIfStatement(second) &&
        !first.elseStatement &&
        !second.elseStatement &&
        opposite(first.expression, second.expression) &&
        !mayChange(first.expression, first.thenStatement) &&
        every(first.thenStatement) &&
        every(second.thenStatement)
      );
    });

  const opposite = (a: TS.Expression, b: TS.Expression): boolean => {
    const text = (node: TS.Expression): string =>
      ts.isParenthesizedExpression(node)
        ? text(node.expression)
        : node.getText(file);
    const negates = (node: TS.Expression, other: TS.Expression) =>
      ts.isPrefixUnaryExpression(node) &&
      node.operator === ts.SyntaxKind.ExclamationToken &&
      text(node.operand) === text(other);
    if (negates(a, b) || negates(b, a)) return true;
    if (!ts.isBinaryExpression(a) || !ts.isBinaryExpression(b)) return false;
    const inverse: Partial<Record<TS.SyntaxKind, TS.SyntaxKind>> = {
      [ts.SyntaxKind.EqualsEqualsEqualsToken]:
        ts.SyntaxKind.ExclamationEqualsEqualsToken,
      [ts.SyntaxKind.ExclamationEqualsEqualsToken]:
        ts.SyntaxKind.EqualsEqualsEqualsToken,
      [ts.SyntaxKind.EqualsEqualsToken]: ts.SyntaxKind.ExclamationEqualsToken,
      [ts.SyntaxKind.ExclamationEqualsToken]: ts.SyntaxKind.EqualsEqualsToken,
    };
    return (
      inverse[a.operatorToken.kind] === b.operatorToken.kind &&
      text(a.left) === text(b.left) &&
      text(a.right) === text(b.right)
    );
  };

  // Whether running `body` could give the condition another value: the
  // condition calls something, or the body assigns a name it reads.
  const mayChange = (condition: TS.Expression, body: TS.Node): boolean => {
    const read = new Set<string>();
    let calls = false;
    const names = (node: TS.Node): void => {
      if (ts.isCallExpression(node)) calls = true;
      if (ts.isIdentifier(node)) read.add(node.text);
      ts.forEachChild(node, names);
    };
    names(condition);
    const writes = (node: TS.Node): boolean => {
      if (
        ts.isBinaryExpression(node) &&
        node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
        node.operatorToken.kind <= ts.SyntaxKind.LastAssignment &&
        read.has(node.left.getText(file).split(/[.[]/)[0] ?? "")
      ) {
        return true;
      }
      return ts.forEachChild(node, (c) => writes(c) || undefined) ?? false;
    };
    return calls || writes(body);
  };

  // A test that returns or awaits `new Promise((resolve, reject) => ...)` can
  // pass only through `resolve`. When every `resolve` comes after an
  // assertion, the other outcomes reject or time out, and the test fails.
  const resolvesOnlyAfterAsserting = (node: TS.NewExpression): boolean => {
    const { parent } = node;
    const awaited =
      ts.isReturnStatement(parent) ||
      ts.isAwaitExpression(parent) ||
      (ts.isArrowFunction(parent) && parent.body === node);
    const executor = node.arguments?.[0];
    if (
      !awaited ||
      node.expression.getText(file) !== "Promise" ||
      !executor ||
      !(ts.isArrowFunction(executor) || ts.isFunctionExpression(executor))
    ) {
      return false;
    }
    const resolve = executor.parameters[0]?.name;
    if (!resolve || !ts.isIdentifier(resolve)) return false;
    const uses: TS.Identifier[] = [];
    const find = (child: TS.Node): void => {
      if (ts.isIdentifier(child) && child.text === resolve.text) {
        uses.push(child);
      }
      ts.forEachChild(child, find);
    };
    find(executor.body);
    return (
      uses.length > 0 &&
      uses.every(
        (use) =>
          ts.isCallExpression(use.parent) &&
          use.parent.expression === use &&
          assertedBefore(use.parent, executor),
      )
    );
  };

  // Whether an assertion always runs before `node` is reached inside `outer`.
  const assertedBefore = (node: TS.Node, outer: TS.Node): boolean => {
    for (let at = node; at !== outer; at = at.parent) {
      const { parent } = at;
      if (!ts.isBlock(parent)) continue;
      const earlier = parent.statements.slice(
        0,
        parent.statements.indexOf(at as TS.Statement),
      );
      if (earlier.some((s) => assertsOnEveryPath(s, false))) return true;
    }
    return false;
  };

  const failsOutright = (node: TS.Statement, own: boolean): boolean => {
    if (ts.isBlock(node)) {
      return node.statements.some((child) => failsOutright(child, own));
    }
    if (ts.isThrowStatement(node)) return own;
    return (
      ts.isExpressionStatement(node) &&
      ts.isCallExpression(node.expression) &&
      chain(node.expression.expression).at(-1) === "fail"
    );
  };

  const isLiteral = (node: TS.Expression): boolean =>
    ts.isNumericLiteral(node) ||
    ts.isStringLiteral(node) ||
    node.kind === ts.SyntaxKind.TrueKeyword ||
    node.kind === ts.SyntaxKind.FalseKeyword ||
    node.kind === ts.SyntaxKind.NullKeyword;

  const sameLiteral = (a?: TS.Expression, b?: TS.Expression): boolean =>
    a !== undefined &&
    b !== undefined &&
    isLiteral(a) &&
    isLiteral(b) &&
    a.getText(file) === b.getText(file);

  const isSize = (node: TS.Expression): boolean =>
    ts.isPropertyAccessExpression(node) &&
    (node.name.text === "length" || node.name.text === "size");

  const alwaysTrue = (node?: TS.Expression): boolean =>
    node !== undefined &&
    (node.kind === ts.SyntaxKind.TrueKeyword ||
      (ts.isBinaryExpression(node) &&
        node.operatorToken.kind === ts.SyntaxKind.GreaterThanEqualsToken &&
        isSize(node.left) &&
        node.right.getText(file) === "0"));

  // `expect(actual)[.not|.resolves|.rejects].matcher(expected)`
  const expectation = (call: TS.CallExpression) => {
    if (!ts.isPropertyAccessExpression(call.expression)) return null;
    const matcher = call.expression.name.text;
    let target: TS.Expression = call.expression.expression;
    let negated = false;
    while (ts.isPropertyAccessExpression(target)) {
      if (target.name.text === "not") negated = true;
      target = target.expression;
    }
    if (!ts.isCallExpression(target)) return null;
    if (chain(target.expression)[0] !== "expect") return null;
    const actual = target.arguments[0];
    return { actual, matcher, negated, expected: call.arguments[0] };
  };

  const isTautology = (call: TS.CallExpression): boolean => {
    const found = expectation(call);
    if (found) {
      const { actual, matcher, negated, expected } = found;
      if (negated || actual === undefined) return false;
      if (matcher === "toBeGreaterThanOrEqual") {
        return isSize(actual) && expected?.getText(file) === "0";
      }
      if (matcher === "toBeTruthy") return alwaysTrue(actual);
      if (!EQUALITY_MATCHERS.has(matcher)) return false;
      return (
        sameLiteral(actual, expected) ||
        (expected?.kind === ts.SyntaxKind.TrueKeyword && alwaysTrue(actual))
      );
    }
    const names = chain(call.expression);
    const root = names[0] ?? "";
    if (root !== "assert" && !assertImports.has(root)) return false;
    const last = names.at(-1) ?? "";
    const [first, second] = call.arguments;
    if (ASSERT_EQUALITIES.has(last)) return sameLiteral(first, second);
    return (last === "ok" || last === root) && alwaysTrue(first);
  };

  const judge = (title: string, line: number, body: TS.Node): void => {
    testBodies.add(body);
    if (ts.isCallExpression(body)) {
      for (const argument of body.arguments) testBodies.add(argument);
    }
    if (!hasAssertion(body, true)) {
      findings.push({
        kind: "zero_assertions",
        line,
        testTitle: title,
        message: `Test "${title}" has zero assertions.`,
      });
      return;
    }

    const assertions: TS.CallExpression[] = [];
    const gather = (node: TS.Node): void => {
      if (ts.isCallExpression(node) && isAssertionCall(node)) {
        // The outermost call of `expect(x).toBe(y)` stands for the assertion.
        assertions.push(node);
        for (const argument of node.arguments) gather(argument);
        return;
      }
      ts.forEachChild(node, gather);
    };
    gather(body);

    for (const assertion of assertions) {
      const found = expectation(assertion);
      const loneDefined =
        assertions.length === 1 &&
        found?.matcher === "toBeDefined" &&
        !found.negated;
      if (loneDefined || isTautology(assertion)) {
        findings.push({
          kind: "tautological_assertion",
          line: lineOf(assertion),
          testTitle: title,
          message: loneDefined
            ? `Test "${title}" asserts only .toBeDefined().`
            : `Test "${title}" has an assertion that cannot fail.`,
        });
      }
    }

    if (!assertsOnEveryPath(body, true)) {
      findings.push({
        kind: "unguarded_conditional_assertion",
        line,
        testTitle: title,
        message: `Test "${title}" places its assertions only inside an unguarded conditional branch.`,
      });
    }
  };

  const forbidden = options.forbiddenMockSymbols ?? [];
  const moduleStem = (filePath: string): string =>
    path.posix
      .normalize(filePath.replace(/\\/g, "/"))
      .replace(/\.(?:[cm]?[jt]s|[jt]sx)$/, "")
      .replace(/\/index$/, "");

  const reportMock = (call: TS.CallExpression, sym: ForbiddenMockSymbol) => {
    findings.push({
      kind: "forbidden_target_mock",
      line: lineOf(call),
      message: `Test mocks forbidden target ${sym.name} (${sym.sourceFile}, ${sym.relationship}).`,
    });
  };

  const checkMock = (call: TS.CallExpression): void => {
    const names = chain(call.expression);
    const [first, second] = call.arguments;
    if (names.at(-1) === "spyOn") {
      if (!second || !ts.isStringLiteralLike(second)) return;
      for (const sym of forbidden) {
        if (sym.name === second.text) reportMock(call, sym);
      }
      return;
    }
    if (!MODULE_MOCKS.has(names.join("."))) return;
    // `vi.mock(import("./x"))` mocks the module it imports.
    const specifier =
      first &&
      ts.isCallExpression(first) &&
      first.expression.kind === ts.SyntaxKind.ImportKeyword
        ? first.arguments[0]
        : first;
    if (!specifier || !ts.isStringLiteralLike(specifier)) return;
    if (!specifier.text.startsWith(".")) return;
    const mocked = moduleStem(
      path.posix.join(path.posix.dirname(options.testFile), specifier.text),
    );
    const targets = forbidden.filter(
      (sym) => moduleStem(sym.sourceFile) === mocked,
    );
    const [target] = targets;
    if (target) {
      reportMock(call, {
        ...target,
        name: targets.map((sym) => sym.name).join(", "),
      });
    }
  };

  // What a title says: the text of a literal, of a constant, or of each row a
  // loop takes it from. A part that cannot be read stays as `${...}`.
  const titleParts = (node: TS.Expression, seen: Set<TS.Node>): string[] => {
    if (ts.isStringLiteralLike(node)) return [node.text];
    if (ts.isTemplateExpression(node)) {
      return [
        node.templateSpans.reduce(
          (text, span) =>
            `${text}${part(span.expression, seen)}${span.literal.text}`,
          node.head.text,
        ),
      ];
    }
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.PlusToken
    ) {
      const sides = [node.left, node.right];
      return sides.some((side) => titleParts(side, new Set(seen)).length > 0)
        ? [sides.map((side) => part(side, seen)).join("")]
        : [];
    }
    if (!ts.isIdentifier(node)) return [];
    const found = declarationOf(node.text, node);
    if (found?.kind === "value" && found.constant && !seen.has(found.node)) {
      return titleParts(found.node, seen.add(found.node));
    }
    return found?.kind === "row"
      ? found.values.flatMap((value) => titleParts(value, seen))
      : [];
  };

  const part = (node: TS.Expression, seen: Set<TS.Node>): string => {
    const [text, ...more] = titleParts(node, new Set(seen));
    return text !== undefined && more.length === 0
      ? text
      : `\${${node.getText(file)}}`;
  };

  const titleOf = (node: TS.Expression): string => {
    const values = titleParts(node, new Set());
    return values.length > 0 ? values.join(" | ") : "<dynamic title>";
  };

  // The parameter of `fn` that the argument at `index` arrives in.
  const parameterFor = (
    fn: TS.FunctionLikeDeclaration,
    index: number,
  ): string | undefined => {
    const parameter =
      fn.parameters[index] ??
      fn.parameters.find((each) => each.dotDotDotToken !== undefined);
    return parameter && ts.isIdentifier(parameter.name)
      ? parameter.name.text
      : undefined;
  };

  // Whether `node` hands `name` on rather than only calling it here: a call of
  // it inside a function that is handed on runs later, so that counts too.
  const hands = (node: TS.Node, name: string, deferred = false): boolean => {
    if (ts.isIdentifier(node)) return node.text === name;
    if (ts.isPropertyAccessExpression(node)) {
      return hands(node.expression, name, deferred);
    }
    if (
      !deferred &&
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === name
    ) {
      return node.arguments.some((arg) => hands(arg, name));
    }
    const later = deferred || ts.isFunctionLike(node);
    return (
      ts.forEachChild(
        node,
        (child) => hands(child, name, later) || undefined,
      ) ?? false
    );
  };

  // Whether a local function may declare a test with the function it is given at
  // `index`: it hands it to a call this file does not define, or to a local one
  // that does.
  const passesOn = (
    fn: TS.FunctionLikeDeclaration,
    index: number,
    seen: Set<TS.Node> = new Set(),
  ): boolean => {
    const name = parameterFor(fn, index);
    if (name === undefined || seen.has(fn)) return false;
    seen.add(fn);
    const inside = (node: TS.Node): boolean => {
      if (ts.isCallExpression(node)) {
        const local = ts.isIdentifier(node.expression)
          ? functionOf(node.expression.text, node)
          : undefined;
        const passed = node.arguments.some((arg, at) =>
          local
            ? hands(arg, name) && passesOn(local, at, seen)
            : hands(arg, name),
        );
        if (passed) return true;
      }
      return (
        ts.forEachChild(node, (child) => inside(child) || undefined) ?? false
      );
    };
    return fn.body !== undefined && inside(fn.body);
  };

  // `function scenario(name, run) { test(name, run); }`: which arguments of a
  // call of it are the test's title and body.
  const declaredBy = (
    fn: TS.FunctionLikeDeclaration,
  ): { title: number; body: number } | undefined => {
    const position = (node: TS.Expression | undefined): number =>
      node && ts.isIdentifier(node)
        ? fn.parameters.findIndex(
            (each) =>
              ts.isIdentifier(each.name) && each.name.text === node.text,
          )
        : -1;
    const inside = (
      node: TS.Node,
    ): { title: number; body: number } | undefined => {
      if (ts.isCallExpression(node) && isTestReference(node.expression)) {
        const [title, callback] = node.arguments;
        const body = position(callback);
        if (body >= 0) return { title: Math.max(position(title), 0), body };
      }
      return ts.forEachChild(node, inside);
    };
    return fn.body && inside(fn.body);
  };

  // A call with a title and a function, or one named like a test, that may
  // declare a test under a name this analyzer does not know.
  const looksLikeTest = (call: TS.CallExpression): boolean => {
    const names = chain(call.expression);
    const [title, ...rest] = call.arguments;
    if (names.some((name) => NOT_TEST_CALLS.has(name))) return false;
    // A function the file declares itself declares a test only if it hands the
    // function it is given on.
    const local =
      names[0] !== undefined ? functionOf(names[0], call) : undefined;
    if (local && !rest.some((_, at) => passesOn(local, at + 1))) return false;
    if (!title || rest.length === 0) return false;
    if (!ts.isStringLiteralLike(title) && !ts.isTemplateExpression(title)) {
      return false;
    }
    return (
      names.some((name) => ["it", "specify", "test"].includes(name)) ||
      rest.some(
        (arg) => ts.isArrowFunction(arg) || ts.isFunctionExpression(arg),
      )
    );
  };

  let testCount = 0;
  let candidate: TS.CallExpression | undefined;
  const visit = (node: TS.Node): void => {
    if (ts.isCallExpression(node)) {
      if (forbidden.length > 0) checkMock(node);
      if (!candidate && looksLikeTest(node)) candidate = node;
      const [titleNode, ...rest] = node.arguments;
      // `test.each(table)` and `test.skipIf(x)` only build the test function;
      // the call that names the test takes the title and the callback.
      const callback =
        rest.find(
          (arg) => ts.isArrowFunction(arg) || ts.isFunctionExpression(arg),
        ) ??
        rest.find((arg) => ts.isIdentifier(arg) || ts.isCallExpression(arg));
      if (titleNode && callback && isTestReference(node.expression)) {
        testCount++;
        const title = titleOf(titleNode);
        // A callback imported from another file cannot be read here.
        const body = ts.isIdentifier(callback)
          ? functionOf(callback.text, callback)
          : callback;
        if (body) judge(title, lineOf(node), body);
      }
      // A call of a local function that passes its arguments to `test`.
      const wrapper = ts.isIdentifier(node.expression)
        ? functionOf(node.expression.text, node)
        : undefined;
      const slot = wrapper && declaredBy(wrapper);
      const given = slot && node.arguments[slot.body];
      if (slot && given) {
        const body = ts.isIdentifier(given)
          ? functionOf(given.text, given)
          : ts.isArrowFunction(given) || ts.isFunctionExpression(given)
            ? given
            : undefined;
        if (body) {
          testCount++;
          const title = titleOf(node.arguments[slot.title] as TS.Expression);
          judge(title, lineOf(node), body);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  if (testCount === 0 && candidate) {
    findings.push({
      kind: "no_test_read",
      line: lineOf(candidate),
      message: `No test was read from this file, although \`${candidate.expression.getText(file)}(...)\` looks like one; declare tests with test, it or an alias of them.`,
    });
  }

  return {
    testFile: options.testFile,
    passed: findings.length === 0,
    testCount,
    findings,
  };
}
