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

  // Names the file declares: helpers, test aliases and assert imports.
  const functions = new Map<string, TS.FunctionLikeDeclaration>();
  const variables = new Map<string, TS.Expression>();
  const assertImports = new Set<string>();
  const testImports = new Set<string>();
  const collect = (node: TS.Node): void => {
    if (ts.isFunctionDeclaration(node) && node.name) {
      functions.set(node.name.text, node);
    } else if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer
    ) {
      const value = node.initializer;
      if (ts.isArrowFunction(value) || ts.isFunctionExpression(value)) {
        functions.set(node.name.text, value);
      } else {
        variables.set(node.name.text, value);
      }
    } else if (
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
    if (root === "test" || root === "it") return !functions.has(root);
    const alias = variables.get(root);
    return (
      alias !== undefined &&
      !seen.has(root) &&
      isTestReference(alias, new Set([...seen, root]))
    );
  };

  // Whether each local helper asserts. A helper is entered as false before its
  // body is read, which ends recursion between helpers.
  const helperAsserts = new Map<string, boolean>();

  // `expect(x);`, `void expect(x)` and `expect(x).toBeTruthy;` call no matcher,
  // so they check nothing. chai asserts by property, after `.to`. A file's own
  // function named `expect` is read as the helper it is.
  const isMatcherlessExpect = (call: TS.CallExpression): boolean => {
    const [root, modifier, ...more] = chain(call.expression);
    if (root !== "expect" || functions.has("expect") || more.length > 0) {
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

  // Whether the file's own function of this name asserts.
  const localAsserts = (name: string): boolean => {
    const helper = functions.get(name);
    if (helper === undefined) return false;
    const known = helperAsserts.get(name);
    if (known !== undefined) return known;
    helperAsserts.set(name, false);
    const asserts = hasAssertion(helper, false);
    helperAsserts.set(name, asserts);
    return asserts;
  };

  const isAssertionCall = (call: TS.CallExpression): boolean => {
    if (isMatcherlessExpect(call)) return false;
    const names = chain(call.expression);
    const root = names[0];
    const last = names.at(-1);
    if (root === undefined || last === undefined) return false;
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
    if (names.length === 1 && localAsserts(root)) return true;
    // `items.forEach(check)` runs the helper it names.
    return call.arguments.some(
      (argument) => ts.isIdentifier(argument) && localAsserts(argument.text),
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

  // A call with a title and a function, or one named like a test, that may
  // declare a test under a name this analyzer does not know.
  const looksLikeTest = (call: TS.CallExpression): boolean => {
    const names = chain(call.expression);
    const [title, ...rest] = call.arguments;
    if (names.some((name) => NOT_TEST_CALLS.has(name))) return false;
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
        const title = ts.isStringLiteralLike(titleNode)
          ? titleNode.text
          : titleNode.getText(file);
        // A callback imported from another file cannot be read here.
        const body = ts.isIdentifier(callback)
          ? functions.get(callback.text)
          : callback;
        if (body) judge(title, lineOf(node), body);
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
