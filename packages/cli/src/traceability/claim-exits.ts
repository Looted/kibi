/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

/**
 * Claim exits (report-only spike).
 *
 * A requirement's claim promises an outcome for every subject that meets its
 * condition. The code that implements it can only break that promise at an
 * exit: a point on the path from an implementing symbol to the verdict where a
 * subject stops being judged or is judged another way. This module derives
 * those exits from code, never from prose:
 *
 *   skip   a conditional return of an empty or constant value, a `continue`
 *          under a guard, a `.filter` drop
 *   abort  a `throw` or a process exit
 *   miss   a regex test/match or a Set/Map/key lookup whose failure selects
 *          the path
 *
 * Every implementing TypeScript/JavaScript symbol is walked with its
 * workspace callees (depth 3). A callee that itself implements a requirement
 * is a boundary: it accounts for its own exits. Nothing here is stored in the
 * knowledge base and nothing changes a proof status.
 */

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { signalTokens } from "@getkibi/agent-core/retrieval-tokens";
import { createBuiltinTsMorphSourceAnalysisProvider } from "@getkibi/plugin-builtin";
import { load as parseYAML } from "js-yaml";
import { Node, Project, SyntaxKind } from "ts-morph";
import { matchDeclarationTitle } from "../extractors/symbol-title-match.js";
import { readAllShards } from "../relationships/shards.js";

export type ExitKind = "skip" | "abort" | "miss";

export type ExitReadKind = "identifier" | "property" | "callee" | "literal";

export interface ExitRead {
  readonly kind: ExitReadKind;
  readonly text: string;
  /** The definition or callee this read was followed into, when not local. */
  readonly via?: string;
}

/** How an exit touches a collection: see `ExitWalker.carriersFor`. */
export type TieRelation =
  | "within"
  | "filter"
  | "before"
  | "mentions"
  | "inherited";

/**
 * A value that carries a collection of subjects an exit can drop or bypass:
 * the expression the surrounding code iterates, filters or judges.
 */
export interface ExitCarrier {
  /** The expression, as written (`input.requirementIds`, `held`). */
  readonly key: string;
  /** Stemmed signal tokens of the expression and of its element type. */
  readonly tokens: readonly string[];
  readonly relation: TieRelation;
  /** The collection is a parameter of the implementing symbol itself. */
  readonly rootParam: boolean;
}

export interface ClaimExit {
  readonly exitId: string;
  /** Hash of the container, kind, shape and position among its siblings: it
   *  survives a change of predicate, which `exitId` does not. */
  readonly siteId: string;
  /** Collections of subjects this exit can drop or bypass. */
  readonly carriers: readonly ExitCarrier[];
  readonly kind: ExitKind;
  readonly shape: string;
  readonly file: string;
  /** The `return`, `throw`, `continue` or lookup that takes the exit. */
  readonly line: number;
  readonly endLine: number;
  /** First line of the predicate that decides it (the guard condition). */
  readonly predicateLine: number;
  readonly predicate: string;
  readonly reads: readonly ExitRead[];
  /** Function that contains the exit. */
  readonly container: string;
  /** Hops from the implementing symbol (0 = its own body). */
  readonly depth: number;
  readonly via: readonly string[];
  /** Calls made by the predicate (and one definition back). */
  readonly guardCalls: readonly GuardCall[];
  /** Set when the predicate is an emptiness test of this collection. */
  readonly emptiness?: string;
}

export interface GuardCall {
  readonly name: string;
  /** Ids of recorded symbols this call resolves to. */
  readonly symbolIds: readonly string[];
}

export interface ImplementingSymbol {
  readonly id: string;
  readonly title: string;
  readonly sourceFile: string;
  readonly requirements: readonly string[];
}

export interface SymbolExits {
  readonly symbol: ImplementingSymbol;
  readonly resolved: boolean;
  readonly failure?: string;
  readonly exits: readonly ClaimExit[];
}

export const WALK_DEPTH = 3;

interface Iteration {
  /** The loop statement, array-method call or spread. */
  readonly node: Node;
  /** The expressions whose members it walks. */
  readonly subjects: readonly Node[];
  /** The loop body or callbacks that run once per member. */
  readonly bodies: readonly Node[];
}

const ITERATION_METHODS: ReadonlySet<string> = new Set([
  "filter",
  "map",
  "flatMap",
  "forEach",
  "some",
  "every",
  "find",
  "findIndex",
  "findLast",
  "findLastIndex",
  "reduce",
  "reduceRight",
  "sort",
  "toSorted",
]);

/** Array methods whose result is still a view of their receiver's members. */
const CHAIN_METHODS: ReadonlySet<string> = new Set([
  ...ITERATION_METHODS,
  "slice",
  "concat",
  "flat",
  "reverse",
  "toReversed",
  "entries",
  "keys",
  "values",
]);
const MAX_PREDICATE = 240;
const MAX_READS = 60;
const CODE_FILE = /\.(?:[cm]?[jt]sx?)$/;

// ---------------------------------------------------------------- loading

interface RawSymbol {
  id?: string;
  title?: string;
  sourceFile?: string;
  status?: string;
  relationships?: Array<{ type?: string; target?: string }>;
  links?: Array<string | { type?: string; target?: string }>;
}

/**
 * The symbols that implement a requirement, from `.kb/symbols.yaml` and the
 * relationship shards, through the readers the rest of Kibi uses.
 */
export function loadImplementingSymbols(
  workspaceRoot: string,
): ImplementingSymbol[] {
  const kbRoot = path.join(workspaceRoot, ".kb");
  const manifest = parseYAML(
    fs.readFileSync(path.join(kbRoot, "symbols.yaml"), "utf8"),
  ) as { symbols?: RawSymbol[] } | null;
  const implemented = new Map<string, Set<string>>();
  const add = (symbolId: string, req: string): void => {
    const set = implemented.get(symbolId) ?? new Set<string>();
    set.add(req);
    implemented.set(symbolId, set);
  };
  for (const symbol of manifest?.symbols ?? []) {
    if (!symbol.id) continue;
    for (const rel of symbol.relationships ?? [])
      if (rel.type === "implements" && rel.target) add(symbol.id, rel.target);
    for (const link of symbol.links ?? [])
      if (typeof link === "object" && link.type === "implements" && link.target)
        add(symbol.id, link.target);
  }
  for (const rel of readAllShards(kbRoot))
    if (rel.type === "implements") add(rel.from, rel.to);
  const result: ImplementingSymbol[] = [];
  for (const symbol of manifest?.symbols ?? []) {
    if (!symbol.id || !symbol.title || !symbol.sourceFile) continue;
    if (symbol.status === "retired" || symbol.status === "deleted") continue;
    const reqs = implemented.get(symbol.id);
    if (!reqs || reqs.size === 0) continue;
    result.push({
      id: symbol.id,
      title: symbol.title,
      sourceFile: symbol.sourceFile,
      requirements: [...reqs].sort(),
    });
  }
  return result.sort((a, b) => a.id.localeCompare(b.id));
}

// ---------------------------------------------------------------- helpers

const FN_KINDS = new Set<SyntaxKind>([
  SyntaxKind.FunctionDeclaration,
  SyntaxKind.FunctionExpression,
  SyntaxKind.ArrowFunction,
  SyntaxKind.MethodDeclaration,
  SyntaxKind.Constructor,
  SyntaxKind.GetAccessor,
  SyntaxKind.SetAccessor,
]);

function isFnLike(node: Node): boolean {
  return FN_KINDS.has(node.getKind());
}

function clip(text: string, limit = MAX_PREDICATE): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > limit ? `${flat.slice(0, limit - 1)}…` : flat;
}

function normalizePredicate(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, "");
}

function hashId(parts: readonly string[]): string {
  return createHash("sha256")
    .update(parts.join("\u0000"))
    .digest("hex")
    .slice(0, 12);
}

function lineOf(node: Node): number {
  return node.getStartLineNumber();
}

function negate(expr: Node, negated: boolean): string {
  const text = clip(expr.getText());
  if (!negated) return text;
  if (
    Node.isPrefixUnaryExpression(expr) &&
    expr.getOperatorToken() === SyntaxKind.ExclamationToken
  )
    return clip(expr.getOperand().getText());
  return `!(${text})`;
}

function unwrap(node: Node): Node {
  let current = node;
  while (
    Node.isParenthesizedExpression(current) ||
    Node.isAsExpression(current) ||
    Node.isNonNullExpression(current)
  )
    current = current.getExpression();
  return current;
}

/** A value that carries no information of its own: empty or constant. */
function isEmptyOrConstant(node: Node | undefined): boolean {
  if (node === undefined) return true;
  const expr = unwrap(node);
  switch (expr.getKind()) {
    case SyntaxKind.NullKeyword:
    case SyntaxKind.TrueKeyword:
    case SyntaxKind.FalseKeyword:
    case SyntaxKind.NumericLiteral:
    case SyntaxKind.StringLiteral:
    case SyntaxKind.NoSubstitutionTemplateLiteral:
    case SyntaxKind.RegularExpressionLiteral:
      return true;
    case SyntaxKind.Identifier:
      return expr.getText() === "undefined";
    case SyntaxKind.VoidExpression:
      return true;
    case SyntaxKind.PrefixUnaryExpression:
      return isEmptyOrConstant(
        (expr as import("ts-morph").PrefixUnaryExpression).getOperand(),
      );
    case SyntaxKind.ArrayLiteralExpression:
      return (expr as import("ts-morph").ArrayLiteralExpression)
        .getElements()
        .every(isEmptyOrConstant);
    case SyntaxKind.ObjectLiteralExpression:
      return (expr as import("ts-morph").ObjectLiteralExpression)
        .getProperties()
        .every(
          (prop) =>
            Node.isPropertyAssignment(prop) &&
            isEmptyOrConstant(prop.getInitializer()),
        );
    case SyntaxKind.NewExpression: {
      const created = expr as import("ts-morph").NewExpression;
      return (
        ["Set", "Map", "WeakSet", "WeakMap"].includes(
          created.getExpression().getText(),
        ) && created.getArguments().length === 0
      );
    }
    default:
      return false;
  }
}

const EMPTY_LENGTH = /^(?:length|size)$/;

/**
 * The collection an expression tests for emptiness, when the expression is
 * true exactly when it is empty: `x.length === 0`, `!x.length`, `x.size < 1`,
 * `isEmpty(x)`. `negated` flips the sense (the exit is taken when the
 * expression is false).
 */
export function emptinessOf(expr: Node, negated: boolean): string | undefined {
  const node = unwrap(expr);
  if (
    Node.isPrefixUnaryExpression(node) &&
    node.getOperatorToken() === SyntaxKind.ExclamationToken
  )
    return emptinessOf(node.getOperand(), !negated);
  const lengthOf = (side: Node): string | undefined => {
    const inner = unwrap(side);
    if (
      Node.isPropertyAccessExpression(inner) &&
      EMPTY_LENGTH.test(inner.getName())
    )
      return clip(inner.getExpression().getText(), 80);
    return undefined;
  };
  if (!negated && Node.isPropertyAccessExpression(node)) return undefined;
  if (negated && Node.isPropertyAccessExpression(node)) return lengthOf(node);
  if (!negated && Node.isCallExpression(node)) {
    const callee = node.getExpression().getText();
    if (/(?:^|\.)isEmpty$/.test(callee) && node.getArguments().length === 1)
      return clip(node.getArguments()[0]?.getText() ?? "", 80);
    return undefined;
  }
  if (Node.isBinaryExpression(node)) {
    const op = node.getOperatorToken().getText();
    const left = unwrap(node.getLeft());
    const right = unwrap(node.getRight());
    if (!Node.isNumericLiteral(right)) return undefined;
    const value = Number(right.getText());
    const collection = lengthOf(left);
    if (collection === undefined) return undefined;
    const emptyWhenTrue =
      ((op === "===" || op === "==" || op === "<=") && value === 0) ||
      (op === "<" && value === 1);
    const nonEmptyWhenTrue =
      ((op === ">" || op === "!==" || op === "!=") && value === 0) ||
      (op === ">=" && value === 1);
    if (!negated && emptyWhenTrue) return collection;
    if (negated && nonEmptyWhenTrue) return collection;
  }
  return undefined;
}

function guardOf(
  node: Node,
  stopAtLoop: boolean,
): { text: string; expr?: Node; negated: boolean } | undefined {
  let child: Node = node;
  let parent = node.getParent();
  while (parent && !isFnLike(parent)) {
    if (Node.isIfStatement(parent)) {
      if (child === parent.getThenStatement())
        return {
          text: negate(parent.getExpression(), false),
          expr: parent.getExpression(),
          negated: false,
        };
      if (child === parent.getElseStatement())
        return {
          text: negate(parent.getExpression(), true),
          expr: parent.getExpression(),
          negated: true,
        };
    }
    if (Node.isCaseClause(parent))
      return {
        text: clip(
          `${parent.getParentIfKind(SyntaxKind.CaseBlock)?.getParent()?.getExpression().getText() ?? "?"} === ${parent.getExpression().getText()}`,
        ),
        negated: false,
      };
    if (Node.isCatchClause(parent)) {
      const tried = parent.getParent();
      const calls = Node.isTryStatement(tried)
        ? tried
            .getTryBlock()
            .getDescendantsOfKind(SyntaxKind.CallExpression)
            .slice(0, 3)
            .map((call) => call.getExpression().getText())
        : [];
      return { text: clip(`catch(${calls.join(", ")})`), negated: false };
    }
    if (
      stopAtLoop &&
      (Node.isForStatement(parent) ||
        Node.isForOfStatement(parent) ||
        Node.isForInStatement(parent) ||
        Node.isWhileStatement(parent) ||
        Node.isDoStatement(parent))
    )
      return undefined;
    child = parent;
    parent = parent.getParent();
  }
  return undefined;
}

// ----------------------------------------------------------------- walker

interface Local {
  readonly kind: ExitKind;
  readonly shape: string;
  readonly node: Node;
  readonly predicate: string;
  readonly predicateNode: Node | undefined;
  readonly emptiness?: string;
}

const BUILTIN_RECEIVER_TYPES = new Set([
  "Set",
  "Map",
  "WeakSet",
  "WeakMap",
  "ReadonlySet",
  "ReadonlyMap",
]);

export class ExitWalker {
  readonly project: Project;
  private readonly root: string;
  private readonly provider = createBuiltinTsMorphSourceAnalysisProvider();
  private readonly nodeSymbols = new Map<Node, string[]>();
  private readonly localCache = new Map<Node, Local[]>();
  private readonly calleeCache = new Map<Node, Node[]>();

  private readonly iterationCache = new Map<Node, Iteration[]>();
  private readonly siteCache = new Map<Node, Map<Node, Node[]>>();
  private readonly breaks: boolean;

  constructor(workspaceRoot: string, options: { breaks?: boolean } = {}) {
    this.root = workspaceRoot;
    this.breaks = options.breaks ?? true;
    const tsconfig = path.join(workspaceRoot, "tsconfig.json");
    this.project = new Project({
      ...(fs.existsSync(tsconfig) ? { tsConfigFilePath: tsconfig } : {}),
      skipAddingFilesFromTsConfig: true,
      skipFileDependencyResolution: false,
      compilerOptions: { allowJs: true, noEmit: true },
    });
  }

  /** The declaration node a symbol title names, or why none was found. */
  resolveSymbol(symbol: ImplementingSymbol): { node?: Node; failure?: string } {
    if (!CODE_FILE.test(symbol.sourceFile))
      return { failure: "not a TypeScript/JavaScript file" };
    const absolute = path.resolve(this.root, symbol.sourceFile);
    if (!fs.existsSync(absolute)) return { failure: "file not found" };
    const source = this.project.addSourceFileAtPathIfExists(absolute);
    if (!source) return { failure: "file not readable" };
    const analysis = this.provider.analyzeText(
      symbol.sourceFile,
      source.getFullText(),
    );
    const match = matchDeclarationTitle(
      symbol.title,
      analysis.symbols as unknown as Array<
        import("../extractors/symbol-title-match.js").TitledDeclaration
      >,
      symbol.sourceFile,
    );
    if ("failure" in match) return { failure: match.failure };
    // Coordinates are 0-based and begin at the declaration's name; the
    // symbol is the innermost callable declaration around them.
    const at = (line: number, column: number): number =>
      source.compilerNode.getPositionOfLineAndCharacter(
        Math.max(0, line - 1),
        Math.max(0, column),
      );
    const start = at(match.symbol.startLine, match.symbol.startColumn);
    const end = Math.max(
      start,
      at(match.symbol.endLine, match.symbol.endColumn),
    );
    const node = source
      .getDescendants()
      .filter(
        (candidate) =>
          candidate.getStart() <= start &&
          candidate.getEnd() >= end &&
          this.declaresCallable(candidate),
      )
      .sort(
        (x, y) => x.getEnd() - x.getStart() - (y.getEnd() - y.getStart()),
      )[0];
    if (!node) return { failure: "no callable declaration at the coordinates" };
    return { node: this.callableBody(node) };
  }

  private declaresCallable(node: Node): boolean {
    if (isFnLike(node) || Node.isClassDeclaration(node)) return true;
    if (Node.isVariableDeclaration(node)) {
      const init = node.getInitializer();
      return init !== undefined && isFnLike(unwrap(init));
    }
    return false;
  }

  private callableBody(node: Node): Node {
    if (Node.isVariableDeclaration(node)) {
      const init = node.getInitializer();
      if (init) return unwrap(init);
    }
    return node;
  }

  register(node: Node, symbolId: string): void {
    const list = this.nodeSymbols.get(node) ?? [];
    list.push(symbolId);
    this.nodeSymbols.set(node, list);
  }

  /** Exits of one resolved symbol and its callees to WALK_DEPTH. */
  exitsFor(symbol: ImplementingSymbol, root: Node): ClaimExit[] {
    const out: ClaimExit[] = [];
    const seen = new Set<Node>();
    interface Step {
      fn: Node;
      via: string[];
      inherited: ExitCarrier[];
    }
    let frontier: Step[] = [{ fn: root, via: [], inherited: [] }];
    for (let depth = 0; depth <= WALK_DEPTH && frontier.length > 0; depth++) {
      const next: Step[] = [];
      for (const { fn, via, inherited } of frontier) {
        if (seen.has(fn)) continue;
        seen.add(fn);
        const container = this.containerName(fn);
        const counts = new Map<string, number>();
        const sites = new Map<string, number>();
        for (const local of this.localExits(fn)) {
          const normalized = normalizePredicate(local.predicate);
          const key = `${local.kind}:${normalized}`;
          const occurrence = counts.get(key) ?? 0;
          counts.set(key, occurrence + 1);
          const siteKey = `${local.kind}:${local.shape}`;
          const site = sites.get(siteKey) ?? 0;
          sites.set(siteKey, site + 1);
          const file = this.relativeFile(fn);
          const reads = this.readsOf(local.predicateNode ?? local.node);
          const carriers = this.carriersFor(
            fn,
            local,
            depth === 0 && fn === root ? root : undefined,
          );
          for (const carrier of inherited)
            if (
              !carriers.some(
                (known) =>
                  known.key === carrier.key && known.relation === "inherited",
              )
            )
              carriers.push(carrier);
          out.push({
            exitId: hashId([
              `${file}#${container}`,
              local.kind,
              normalized,
              String(occurrence),
            ]),
            siteId: hashId([
              `${file}#${container}`,
              local.kind,
              local.shape,
              String(site),
            ]),
            carriers,
            kind: local.kind,
            shape: local.shape,
            file,
            line: lineOf(local.node),
            endLine: local.node.getEndLineNumber(),
            predicateLine: lineOf(local.predicateNode ?? local.node),
            predicate: local.predicate,
            reads: reads.reads,
            container,
            depth,
            via,
            guardCalls: reads.calls,
            ...(local.emptiness ? { emptiness: local.emptiness } : {}),
          });
        }
        if (depth < WALK_DEPTH)
          for (const [callee, calls] of this.calleeSites(fn)) {
            if (this.nodeSymbols.has(callee) || seen.has(callee)) continue;
            // A callee called per member of a collection judges each member.
            const passed = new Map<string, ExitCarrier>();
            for (const carrier of inherited) passed.set(carrier.key, carrier);
            for (const call of calls)
              for (const carrier of this.withinCarriers(fn, call))
                passed.set(carrier.key, {
                  ...carrier,
                  relation: "inherited",
                  rootParam: false,
                });
            next.push({
              fn: callee,
              via: [...via, this.containerName(callee)],
              inherited: [...passed.values()],
            });
          }
      }
      frontier = next;
    }
    void symbol;
    return out;
  }

  private relativeFile(node: Node): string {
    return path
      .relative(this.root, node.getSourceFile().getFilePath())
      .split(path.sep)
      .join("/");
  }

  private containerName(fn: Node): string {
    if (Node.isClassDeclaration(fn)) return fn.getName() ?? "<class>";
    const parent = fn.getParent();
    if (
      (Node.isFunctionDeclaration(fn) || Node.isMethodDeclaration(fn)) &&
      fn.getName()
    ) {
      const cls = fn.getFirstAncestorByKind(SyntaxKind.ClassDeclaration);
      return cls
        ? `${cls.getName() ?? "<class>"}.${fn.getName()}`
        : (fn.getName() as string);
    }
    if (parent && Node.isVariableDeclaration(parent)) return parent.getName();
    if (Node.isConstructorDeclaration(fn)) {
      const cls = fn.getFirstAncestorByKind(SyntaxKind.ClassDeclaration);
      return `${cls?.getName() ?? "<class>"}.constructor`;
    }
    return `<anonymous@${lineOf(fn)}>`;
  }

  // ------------------------------------------------------------- local exits

  private localExits(fn: Node): Local[] {
    const cached = this.localCache.get(fn);
    if (cached) return cached;
    const out: Local[] = [];
    const push = (local: Local): void => {
      out.push({ ...local, predicate: clip(local.predicate) });
    };
    fn.forEachDescendant((node) => {
      switch (node.getKind()) {
        case SyntaxKind.ReturnStatement: {
          const ret = node as import("ts-morph").ReturnStatement;
          if (!isEmptyOrConstant(ret.getExpression())) break;
          const guard = guardOf(ret, false);
          if (!guard) break;
          push({
            kind: "skip",
            shape: "return-constant",
            node: ret,
            predicate: guard.text,
            predicateNode: guard.expr,
            ...(guard.expr && emptinessOf(guard.expr, guard.negated)
              ? { emptiness: emptinessOf(guard.expr, guard.negated) as string }
              : {}),
          });
          break;
        }
        case SyntaxKind.ContinueStatement: {
          const guard = guardOf(node, true);
          if (!guard) break;
          push({
            kind: "skip",
            shape: "continue",
            node,
            predicate: guard.text,
            predicateNode: guard.expr,
            ...(guard.expr && emptinessOf(guard.expr, guard.negated)
              ? { emptiness: emptinessOf(guard.expr, guard.negated) as string }
              : {}),
          });
          break;
        }
        case SyntaxKind.BreakStatement: {
          if (!this.breaks || !this.breaksALoop(node)) break;
          const guard = guardOf(node, true);
          if (!guard) break;
          push({
            kind: "skip",
            shape: "break",
            node,
            predicate: guard.text,
            predicateNode: guard.expr,
          });
          break;
        }
        case SyntaxKind.ThrowStatement: {
          const guard = guardOf(node, false);
          const thrown = (
            node as import("ts-morph").ThrowStatement
          ).getExpression();
          push({
            kind: "abort",
            shape: "throw",
            node,
            predicate: guard
              ? guard.text
              : `throw ${clip(thrown.getText(), 80)}`,
            predicateNode: guard?.expr ?? thrown,
          });
          break;
        }
        case SyntaxKind.ConditionalExpression: {
          const cond = node as import("ts-morph").ConditionalExpression;
          if (isEmptyOrConstant(cond.getWhenTrue()))
            push({
              kind: "skip",
              shape: "ternary-constant",
              node: cond,
              predicate: negate(cond.getCondition(), false),
              predicateNode: cond.getCondition(),
            });
          else if (isEmptyOrConstant(cond.getWhenFalse()))
            push({
              kind: "skip",
              shape: "ternary-constant",
              node: cond,
              predicate: negate(cond.getCondition(), true),
              predicateNode: cond.getCondition(),
            });
          break;
        }
        case SyntaxKind.CallExpression: {
          const call = node as import("ts-morph").CallExpression;
          this.callExits(call, push);
          break;
        }
        case SyntaxKind.BinaryExpression: {
          const bin = node as import("ts-morph").BinaryExpression;
          if (
            bin.getOperatorToken().getKind() === SyntaxKind.InKeyword &&
            this.selectsPath(bin)
          )
            push({
              kind: "miss",
              shape: "in",
              node: bin,
              predicate: bin.getText(),
              predicateNode: bin,
            });
          break;
        }
        default:
          break;
      }
    });
    this.localCache.set(fn, out);
    return out;
  }

  private callExits(
    call: import("ts-morph").CallExpression,
    push: (local: Local) => void,
  ): void {
    const callee = unwrap(call.getExpression());
    const text = call.getExpression().getText();
    if (text === "process.exit" || text === "Deno.exit") {
      const guard = guardOf(call, false);
      push({
        kind: "abort",
        shape: "process-exit",
        node: call,
        predicate: guard ? guard.text : clip(call.getText(), 80),
        predicateNode: guard?.expr ?? call,
      });
      return;
    }
    if (!Node.isPropertyAccessExpression(callee)) return;
    const name = callee.getName();
    const receiver = callee.getExpression();
    if (name === "filter" && call.getArguments().length >= 1) {
      const cb = call.getArguments()[0] as Node;
      const body =
        Node.isArrowFunction(cb) || Node.isFunctionExpression(cb)
          ? cb.getBody()
          : cb;
      push({
        kind: "skip",
        shape: "filter",
        node: call,
        predicate: clip(body.getText()),
        predicateNode: body,
      });
      return;
    }
    const regexLike = (n: Node): boolean => this.isRegex(n);
    let lookup: string | undefined;
    if (["test", "exec"].includes(name) && regexLike(receiver))
      lookup = "regex";
    else if (
      ["match", "matchAll", "search"].includes(name) &&
      call.getArguments().some(regexLike)
    )
      lookup = "regex";
    else if (name === "has") lookup = "has";
    else if (
      name === "get" &&
      this.receiverIs(receiver, BUILTIN_RECEIVER_TYPES)
    )
      lookup = "get";
    else if (["hasOwn", "hasOwnProperty"].includes(name)) lookup = "has-own";
    else if (name === "includes" && call.getArguments().length === 1)
      lookup = "includes";
    // A regex application is a pattern a subject must fit wherever its result
    // goes (a branch, a spread of `matchAll`, a `.filter`); the other lookups
    // count only when their result selects the path.
    if (lookup && (lookup === "regex" || this.selectsPath(call)))
      push({
        kind: "miss",
        shape: lookup,
        node: call,
        predicate: call.getText(),
        predicateNode: call,
      });
  }

  private isRegex(node: Node): boolean {
    const expr = unwrap(node);
    if (Node.isRegularExpressionLiteral(expr)) return true;
    if (
      Node.isNewExpression(expr) &&
      expr.getExpression().getText() === "RegExp"
    )
      return true;
    try {
      return expr.getType().getSymbol()?.getName() === "RegExp";
    } catch {
      return false;
    }
  }

  private receiverIs(node: Node, names: ReadonlySet<string>): boolean {
    try {
      const type = node.getType();
      const name =
        type.getSymbol()?.getName() ?? type.getAliasSymbol()?.getName();
      return name !== undefined && names.has(name);
    } catch {
      return false;
    }
  }

  /** True when the expression's value decides which path runs. */
  private selectsPath(node: Node): boolean {
    let child: Node = node;
    let parent = node.getParent();
    while (parent) {
      if (Node.isIfStatement(parent) || Node.isWhileStatement(parent))
        return child === parent.getExpression();
      if (Node.isConditionalExpression(parent))
        return child === parent.getCondition();
      if (Node.isPrefixUnaryExpression(parent)) {
        // `!x` keeps climbing: the negation is part of the condition.
      } else if (Node.isBinaryExpression(parent)) {
        // && || ?? and comparisons keep climbing.
      } else if (
        Node.isParenthesizedExpression(parent) ||
        Node.isAsExpression(parent) ||
        Node.isNonNullExpression(parent)
      ) {
        // transparent
      } else if (Node.isReturnStatement(parent)) {
        const owner = parent.getFirstAncestor(isFnLike);
        const maybeCall = owner?.getParent();
        return (
          maybeCall !== undefined &&
          Node.isCallExpression(maybeCall) &&
          /\.(?:filter|some|every|find|findIndex)$/.test(
            maybeCall.getExpression().getText(),
          )
        );
      } else if (Node.isArrowFunction(parent)) {
        const maybeCall = parent.getParent();
        return (
          child === parent.getBody() &&
          maybeCall !== undefined &&
          Node.isCallExpression(maybeCall) &&
          /\.(?:filter|some|every|find|findIndex)$/.test(
            maybeCall.getExpression().getText(),
          )
        );
      } else if (Node.isVariableDeclaration(parent)) {
        return this.usedInCondition(parent);
      } else {
        return false;
      }
      child = parent;
      parent = parent.getParent();
    }
    return false;
  }

  /** `const hit = lookup(...)` whose name later decides an `if` or ternary. */
  private usedInCondition(
    decl: import("ts-morph").VariableDeclaration,
  ): boolean {
    const nameNode = decl.getNameNode();
    if (!Node.isIdentifier(nameNode)) return false;
    const name = nameNode.getText();
    const scope = decl.getFirstAncestor(isFnLike) ?? decl.getSourceFile();
    return scope.getDescendants().some((n) => {
      if (!Node.isIdentifier(n) || n.getText() !== name || n === nameNode)
        return false;
      let cursor: Node | undefined = n;
      while (cursor) {
        const up: Node | undefined = cursor.getParent();
        if (!up) return false;
        if (Node.isIfStatement(up)) return up.getExpression() === cursor;
        if (Node.isConditionalExpression(up))
          return up.getCondition() === cursor;
        if (
          Node.isPrefixUnaryExpression(up) ||
          Node.isBinaryExpression(up) ||
          Node.isParenthesizedExpression(up) ||
          Node.isPropertyAccessExpression(up) ||
          Node.isNonNullExpression(up)
        ) {
          cursor = up;
          continue;
        }
        return false;
      }
      return false;
    });
  }

  // ----------------------------------------------------------------- callees

  /** Workspace functions called from `fn`, in source order, once each. */
  callees(fn: Node): Node[] {
    const cached = this.calleeCache.get(fn);
    if (cached) return cached;
    const out = [...this.calleeSites(fn).keys()];
    this.calleeCache.set(fn, out);
    return out;
  }

  /** Each workspace callee of `fn` with the call expressions that reach it. */
  calleeSites(fn: Node): Map<Node, Node[]> {
    const cached = this.siteCache.get(fn);
    if (cached) return cached;
    const out = new Map<Node, Node[]>();
    fn.forEachDescendant((node) => {
      if (!Node.isCallExpression(node) && !Node.isNewExpression(node)) return;
      for (const target of this.resolveCallable(node.getExpression())) {
        if (target === fn) continue;
        const calls = out.get(target) ?? [];
        calls.push(node);
        out.set(target, calls);
      }
    });
    this.siteCache.set(fn, out);
    return out;
  }

  private resolveCallable(expr: Node): Node[] {
    let symbol: import("ts-morph").Symbol | undefined;
    try {
      symbol = expr.getSymbol();
      if (symbol?.isAlias()) symbol = symbol.getAliasedSymbol() ?? symbol;
    } catch {
      return [];
    }
    const result: Node[] = [];
    for (const decl of symbol?.getDeclarations() ?? []) {
      const mapped = this.toWorkspaceSource(decl);
      if (mapped) result.push(...mapped);
    }
    return result;
  }

  /** A declaration as a walkable body, mapping built `.d.ts` back to source. */
  private toWorkspaceSource(decl: Node): Node[] {
    const file = decl.getSourceFile().getFilePath();
    if (file.includes("/node_modules/") && !file.includes("/packages/"))
      return [];
    // A callee outside the audited workspace belongs to another checkout.
    if (!file.startsWith(`${this.root}${path.sep}`)) return [];
    if (file.endsWith(".d.ts")) {
      const match = /^(.*\/packages\/[^/]+)\/dist\/(.*)\.d\.ts$/.exec(file);
      if (!match) return [];
      const src = [".ts", ".tsx"]
        .map((ext) => `${match[1]}/src/${match[2]}${ext}`)
        .find((candidate) => fs.existsSync(candidate));
      if (!src) return [];
      const name = (
        decl as Node & { getName?: () => string | undefined }
      ).getName?.();
      const source = this.project.addSourceFileAtPathIfExists(src);
      if (!source || !name) return [];
      const found = source
        .getDescendants()
        .filter((n) => this.declaresCallable(n))
        .filter((n) => this.nameOfDecl(n) === name);
      return found
        .map((n) => this.callableBody(n))
        .filter((n) => this.hasBody(n));
    }
    if (!this.declaresCallable(decl)) return [];
    const body = this.callableBody(decl);
    return this.hasBody(body) ? [body] : [];
  }

  private nameOfDecl(node: Node): string | undefined {
    if (Node.isVariableDeclaration(node)) return node.getName();
    return (node as Node & { getName?: () => string | undefined }).getName?.();
  }

  private hasBody(node: Node): boolean {
    if (Node.isClassDeclaration(node)) return true;
    const body = (
      node as Node & { getBody?: () => Node | undefined }
    ).getBody?.();
    return body !== undefined;
  }

  // -------------------------------------------------------------- collections

  private breaksALoop(node: Node): boolean {
    const owner = node.getFirstAncestor(
      (a) =>
        Node.isSwitchStatement(a) ||
        Node.isForStatement(a) ||
        Node.isForOfStatement(a) ||
        Node.isForInStatement(a) ||
        Node.isWhileStatement(a) ||
        Node.isDoStatement(a) ||
        isFnLike(a),
    );
    return (
      owner !== undefined && !Node.isSwitchStatement(owner) && !isFnLike(owner)
    );
  }

  /** The loops, array-method calls and spreads of `fn` that walk a collection. */
  private iterationsOf(fn: Node): Iteration[] {
    const cached = this.iterationCache.get(fn);
    if (cached) return cached;
    const out: Iteration[] = [];
    const sized = (cond: Node | undefined): Node[] => {
      const subjects: Node[] = [];
      cond?.forEachDescendant((n) => {
        if (
          Node.isPropertyAccessExpression(n) &&
          /^(?:length|size)$/.test(n.getName())
        )
          subjects.push(n.getExpression());
        else if (
          Node.isCallExpression(n) &&
          Node.isPropertyAccessExpression(n.getExpression()) &&
          /^(?:pop|shift)$/.test(
            (
              n.getExpression() as import("ts-morph").PropertyAccessExpression
            ).getName(),
          )
        )
          subjects.push(
            (
              n.getExpression() as import("ts-morph").PropertyAccessExpression
            ).getExpression(),
          );
      });
      return subjects;
    };
    fn.forEachDescendant((node) => {
      if (Node.isForOfStatement(node) || Node.isForInStatement(node)) {
        out.push({
          node,
          subjects: [node.getExpression()],
          bodies: [node.getStatement()],
        });
      } else if (Node.isForStatement(node)) {
        out.push({
          node,
          subjects: sized(node.getCondition()),
          bodies: [node.getStatement()],
        });
      } else if (Node.isWhileStatement(node) || Node.isDoStatement(node)) {
        out.push({
          node,
          subjects: sized(node.getExpression()),
          bodies: [node.getStatement()],
        });
      } else if (Node.isCallExpression(node)) {
        const callee = unwrap(node.getExpression());
        if (!Node.isPropertyAccessExpression(callee)) return;
        const name = callee.getName();
        const text = callee.getExpression().getText();
        if (ITERATION_METHODS.has(name))
          out.push({
            node,
            subjects: [callee.getExpression()],
            bodies: node.getArguments().filter(isFnLike),
          });
        else if (
          (text === "Object" && ["keys", "values", "entries"].includes(name)) ||
          (text === "Array" && name === "from")
        ) {
          const first = node.getArguments()[0];
          if (first) out.push({ node, subjects: [first], bodies: [] });
        }
      } else if (Node.isSpreadElement(node)) {
        out.push({ node, subjects: [node.getExpression()], bodies: [] });
      }
    });
    this.iterationCache.set(fn, out);
    return out;
  }

  private inside(inner: Node, outer: Node): boolean {
    return inner.getPos() >= outer.getPos() && inner.getEnd() <= outer.getEnd();
  }

  /** Collections walked by the iterations whose body holds `node`. */
  private withinCarriers(fn: Node, node: Node, only?: Node): ExitCarrier[] {
    const out: ExitCarrier[] = [];
    for (const it of this.iterationsOf(fn)) {
      if (only !== undefined && it.node !== only) continue;
      if (!it.bodies.some((body) => this.inside(node, body))) continue;
      out.push(...this.carriersOfSubjects(it.subjects, "within", undefined));
    }
    return out;
  }

  private carriersOfSubjects(
    subjects: readonly Node[],
    relation: TieRelation,
    rootFn: Node | undefined,
  ): ExitCarrier[] {
    const out: ExitCarrier[] = [];
    for (const subject of subjects) {
      const elementTokens = this.elementTokens(subject);
      for (const key of this.collectionKeys(subject, 0)) {
        const head = /^[\w$]+/.exec(key)?.[0];
        const params =
          rootFn !== undefined && isFnLike(rootFn)
            ? ((
                rootFn as Node & {
                  getParameters?: () => Array<{ getName(): string }>;
                }
              )
                .getParameters?.()
                .map((p) => p.getName()) ?? [])
            : [];
        out.push({
          key,
          tokens: [...new Set([...signalTokens(key), ...elementTokens])],
          relation,
          rootParam: head !== undefined && params.includes(head),
        });
      }
    }
    return out;
  }

  /** Tokens of the element type of a collection-valued expression. */
  private elementTokens(node: Node): string[] {
    try {
      const type = node.getType().getNonNullableType();
      const element =
        type.getArrayElementType() ?? type.getTypeArguments()[0] ?? undefined;
      const name =
        element?.getSymbol()?.getName() ?? element?.getAliasSymbol()?.getName();
      return name && !name.startsWith("__") ? signalTokens(name) : [];
    } catch {
      return [];
    }
  }

  /**
   * The expressions a collection-valued expression is made from: itself,
   * what a local definition built it from, the receiver of a chain of array
   * methods, the argument of `Object.keys` or `Array.from`.
   */
  private collectionKeys(expr: Node, hops: number): string[] {
    const node = unwrap(expr);
    const out: string[] = [];
    if (Node.isIdentifier(node)) {
      out.push(node.getText());
      if (hops < 3)
        for (const decl of this.safeDeclarations(node)) {
          if (Node.isVariableDeclaration(decl)) {
            const init = decl.getInitializer();
            if (init && init !== node)
              out.push(...this.collectionKeys(init, hops + 1));
          }
        }
    } else if (
      Node.isPropertyAccessExpression(node) ||
      Node.isElementAccessExpression(node)
    ) {
      out.push(clip(node.getText(), 60));
    } else if (Node.isCallExpression(node)) {
      const callee = unwrap(node.getExpression());
      if (Node.isPropertyAccessExpression(callee)) {
        const name = callee.getName();
        const receiver = callee.getExpression().getText();
        if (
          (receiver === "Object" &&
            /^(?:keys|values|entries|fromEntries)$/.test(name)) ||
          (receiver === "Array" && name === "from")
        ) {
          const first = node.getArguments()[0];
          if (first) out.push(...this.collectionKeys(first, hops + 1));
        } else if (CHAIN_METHODS.has(name))
          out.push(...this.collectionKeys(callee.getExpression(), hops + 1));
        else out.push(clip(`${callee.getText()}()`, 60));
      } else out.push(clip(`${callee.getText()}()`, 60));
    } else if (Node.isArrayLiteralExpression(node)) {
      for (const element of node.getElements())
        if (Node.isSpreadElement(element))
          out.push(...this.collectionKeys(element.getExpression(), hops + 1));
    } else if (Node.isBinaryExpression(node)) {
      const op = node.getOperatorToken().getText();
      if (op === "??" || op === "||") {
        out.push(...this.collectionKeys(node.getLeft(), hops + 1));
        out.push(...this.collectionKeys(node.getRight(), hops + 1));
      }
    } else if (Node.isConditionalExpression(node)) {
      out.push(...this.collectionKeys(node.getWhenTrue(), hops + 1));
      out.push(...this.collectionKeys(node.getWhenFalse(), hops + 1));
    } else if (Node.isAwaitExpression(node)) {
      out.push(...this.collectionKeys(node.getExpression(), hops + 1));
    }
    return [...new Set(out)].slice(0, 6);
  }

  /**
   * The collections an exit can drop or bypass members of:
   *   within    the exit sits inside the iteration over it (`continue`,
   *             `break`, a guarded return or throw in the loop or callback)
   *   filter    the exit is a `.filter` over it
   *   before    a return of a constant or a throw comes before a later
   *             iteration over it
   *   mentions  a lookup miss whose expression names it
   * Callee exits inherit the collections of the loops that call them.
   */
  private carriersFor(
    fn: Node,
    local: Local,
    rootFn: Node | undefined,
  ): ExitCarrier[] {
    const found = new Map<string, ExitCarrier>();
    const take = (list: ExitCarrier[]): void => {
      for (const carrier of list)
        found.set(`${carrier.key}|${carrier.relation}`, carrier);
    };
    const node = local.node;
    const nearest =
      local.shape === "continue" || local.shape === "break"
        ? node.getFirstAncestor(
            (a) =>
              Node.isForStatement(a) ||
              Node.isForOfStatement(a) ||
              Node.isForInStatement(a) ||
              Node.isWhileStatement(a) ||
              Node.isDoStatement(a),
          )
        : undefined;
    const within = this.iterationsOf(fn)
      .filter(
        (it) =>
          (nearest === undefined || it.node === nearest) &&
          it.bodies.some((body) => this.inside(node, body)),
      )
      .flatMap((it) => this.carriersOfSubjects(it.subjects, "within", rootFn));
    take(within);
    if (local.shape === "filter" && Node.isCallExpression(node)) {
      const callee = unwrap(node.getExpression());
      if (Node.isPropertyAccessExpression(callee))
        take(
          this.carriersOfSubjects([callee.getExpression()], "filter", rootFn),
        );
    }
    if (
      within.length === 0 &&
      (local.shape === "return-constant" || local.kind === "abort")
    )
      for (const it of this.iterationsOf(fn))
        if (it.node.getStart() > node.getEnd())
          take(this.carriersOfSubjects(it.subjects, "before", rootFn));
    if (local.kind === "miss") {
      const text = node.getText();
      for (const it of this.iterationsOf(fn))
        for (const carrier of this.carriersOfSubjects(
          it.subjects,
          "mentions",
          rootFn,
        )) {
          const escaped = carrier.key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          if (new RegExp(`(?:^|[^\\w$.])${escaped}(?:$|[^\\w$])`).test(text))
            take([carrier]);
        }
    }
    return [...found.values()];
  }

  // ------------------------------------------------------------------- reads

  /**
   * Identifiers, property names, callee names and literals of a predicate,
   * then the same of each local definition and each workspace callee it
   * names, one step back.
   */
  readsOf(root: Node): { reads: ExitRead[]; calls: GuardCall[] } {
    const reads: ExitRead[] = [];
    const seen = new Set<string>();
    const calls: GuardCall[] = [];
    const add = (read: ExitRead): void => {
      const key = `${read.kind}:${read.text}:${read.via ?? ""}`;
      if (seen.has(key) || reads.length >= MAX_READS) return;
      seen.add(key);
      reads.push(read);
    };
    const followed = new Set<Node>();
    const follow: Array<{ node: Node; via: string }> = [];
    const followIdentifier = (ident: Node): void => {
      for (const decl of this.safeDeclarations(ident))
        if (
          Node.isVariableDeclaration(decl) &&
          decl.getInitializer() &&
          !followed.has(decl)
        ) {
          followed.add(decl);
          follow.push({
            node: decl.getInitializer() as Node,
            via: ident.getText(),
          });
        }
    };
    const visit = (
      node: Node,
      via: string | undefined,
      collect: boolean,
    ): void => {
      const tag = (kind: ExitReadKind, text: string): ExitRead => ({
        kind,
        text,
        ...(via ? { via } : {}),
      });
      const recurse = (child: Node): void => visit(child, via, collect);
      switch (node.getKind()) {
        case SyntaxKind.CallExpression:
        case SyntaxKind.NewExpression: {
          const call = node as import("ts-morph").CallExpression;
          const callee = call.getExpression();
          const simple = /^[\w$.?!]+(?:\.[\w$]+)*$/.test(callee.getText());
          add(
            tag(
              "callee",
              simple
                ? callee.getText()
                : (this.lastName(callee) ?? clip(callee.getText(), 40)),
            ),
          );
          if (!simple) recurse(callee);
          if (via === undefined && collect) {
            const root = this.chainRoot(callee);
            if (root && root !== callee) followIdentifier(root);
            const targets = this.resolveCallable(callee);
            const ids = targets.flatMap((t) => this.nodeSymbols.get(t) ?? []);
            calls.push({
              name: simple ? callee.getText() : (this.lastName(callee) ?? "?"),
              symbolIds: ids,
            });
            for (const target of targets)
              if (!followed.has(target)) {
                followed.add(target);
                follow.push({ node: target, via: this.containerName(target) });
              }
          }
          for (const arg of call.getArguments()) recurse(arg);
          return;
        }
        case SyntaxKind.PropertyAccessExpression: {
          const access = node as import("ts-morph").PropertyAccessExpression;
          add(tag("property", access.getName()));
          recurse(access.getExpression());
          return;
        }
        case SyntaxKind.Identifier: {
          const text = node.getText();
          if (text === "undefined") return;
          add(tag("identifier", text));
          if (via === undefined && collect) followIdentifier(node);
          return;
        }
        case SyntaxKind.StringLiteral:
        case SyntaxKind.NoSubstitutionTemplateLiteral:
          add(
            tag(
              "literal",
              (node as import("ts-morph").StringLiteral).getLiteralText(),
            ),
          );
          return;
        case SyntaxKind.NumericLiteral:
        case SyntaxKind.RegularExpressionLiteral:
          add(tag("literal", node.getText()));
          return;
        case SyntaxKind.TemplateExpression: {
          const tpl = node as import("ts-morph").TemplateExpression;
          add(tag("literal", tpl.getHead().getLiteralText()));
          for (const span of tpl.getTemplateSpans()) {
            recurse(span.getExpression());
            add(tag("literal", span.getLiteral().getLiteralText()));
          }
          return;
        }
        default:
          node.forEachChild(recurse);
      }
    };
    visit(root, undefined, true);
    for (const { node, via } of follow) {
      const target =
        Node.isFunctionDeclaration(node) ||
        Node.isMethodDeclaration(node) ||
        isFnLike(node)
          ? ((
              node as Node & { getBody?: () => Node | undefined }
            ).getBody?.() ?? node)
          : node;
      visit(target, via, false);
      // owned-elsewhere also considers calls one definition back
      if (!isFnLike(node))
        target.forEachDescendant((n) => {
          if (!Node.isCallExpression(n)) return;
          const ids = this.resolveCallable(n.getExpression()).flatMap(
            (t) => this.nodeSymbols.get(t) ?? [],
          );
          if (ids.length > 0)
            calls.push({
              name: clip(n.getExpression().getText(), 60),
              symbolIds: ids,
            });
        });
    }
    return { reads, calls };
  }

  /** The identifier a dotted callee starts from (`SHAPE` in `SHAPE.test`). */
  private chainRoot(node: Node): Node | undefined {
    let cursor = node;
    while (Node.isPropertyAccessExpression(cursor))
      cursor = cursor.getExpression();
    return Node.isIdentifier(cursor) ? cursor : undefined;
  }

  private lastName(node: Node): string | undefined {
    return Node.isPropertyAccessExpression(node)
      ? `.${node.getName()}`
      : undefined;
  }

  private safeDeclarations(node: Node): Node[] {
    try {
      return node.getSymbol()?.getDeclarations() ?? [];
    } catch {
      return [];
    }
  }
}

// ------------------------------------------------------------------ driver

/** Resolve every implementing symbol and collect its exits. */
export function collectSymbolExits(
  workspaceRoot: string,
  symbols: readonly ImplementingSymbol[],
  walk: readonly ImplementingSymbol[] = symbols,
  breaks = true,
): SymbolExits[] {
  const walker = new ExitWalker(workspaceRoot, { breaks });
  const resolved: Array<{
    symbol: ImplementingSymbol;
    node?: Node;
    failure?: string;
  }> = [];
  for (const symbol of symbols) {
    const result = walker.resolveSymbol(symbol);
    resolved.push({ symbol, ...result });
    if (result.node) walker.register(result.node, symbol.id);
  }
  const wanted = new Set(walk.map((s) => s.id));
  return resolved
    .filter(({ symbol }) => wanted.has(symbol.id))
    .map(({ symbol, node, failure }) => {
      if (!node)
        return {
          symbol,
          resolved: false,
          failure: failure ?? "unresolved",
          exits: [],
        };
      return { symbol, resolved: true, exits: walker.exitsFor(symbol, node) };
    });
}

// ------------------------------------------------------------------- audit

export interface AuditedExit extends ClaimExit {
  readonly requirement: string;
  readonly symbols: readonly string[];
  readonly discharge?: Discharge;
  readonly unmatchedReads: readonly string[];
  /** Round 1: the mixed score. Round 2: the unmatched share of the reads. */
  readonly score: number;
  readonly rank?: number;
  /** Set (round 2) when the exit drops or bypasses members of the claim's
   *  quantified collection. */
  readonly tie?: Tie;
}

export interface RequirementExitReport {
  readonly requirement: string;
  readonly status: string;
  readonly symbols: number;
  readonly unresolvedSymbols: number;
  readonly exits: number;
  readonly discharged: Record<DischargeRule, number>;
  /** Round 1: every undischarged exit. Round 2: the tied ones. */
  readonly unaccounted: number;
  /** Round 2: undischarged exits that touch no quantified collection,
   *  counted but not listed. */
  readonly untied: number;
  /** Round 2: the exit ids behind `untied`, for comparing audits. */
  readonly untiedIds: readonly string[];
  /** Round 2: how the requirement's collection was found. */
  readonly tieBasis: "named" | "fallback" | "none";
  readonly rows: readonly AuditedExit[];
  readonly cases: readonly (DraftCase & { exitId: string })[];
}

export interface ExitAudit {
  readonly requirements: readonly RequirementExitReport[];
  readonly symbols: {
    readonly implementing: number;
    readonly unresolved: number;
  };
  /** Symbols whose declaration could not be placed, with the reason. */
  readonly unresolved: ReadonlyArray<{
    readonly id: string;
    readonly title: string;
    readonly sourceFile: string;
    readonly failure: string;
  }>;
}

import {
  type Discharge,
  type DischargeRule,
  type DraftCase,
  type Tie,
  dischargeExit,
  draftCase,
  exitScore,
  hasNamedCarrier,
  loadRequirementClaims,
  summarizeReads,
  tieExit,
  tiedOrder,
  unmatchedShare,
} from "./claim-exit-discharge.js";

/**
 * Walk every implementing symbol, discharge what can be discharged
 * mechanically and rank the rest, per requirement. `only` restricts the
 * report to those requirement ids.
 */
export function auditClaimExits(
  workspaceRoot: string,
  options: { only?: readonly string[]; tie?: boolean } = {},
): ExitAudit {
  const tieMode = options.tie !== false;
  const only = options.only?.length ? new Set(options.only) : undefined;
  const allSymbols = loadImplementingSymbols(workspaceRoot);
  const symbols = only
    ? allSymbols.filter((s) => s.requirements.some((r) => only.has(r)))
    : allSymbols;
  // Every implementing symbol is a boundary, wanted or not.
  const walked = collectSymbolExits(
    workspaceRoot,
    allSymbols,
    symbols,
    tieMode,
  );
  const claims = loadRequirementClaims(workspaceRoot, only);
  const owner = new Map(allSymbols.map((s) => [s.id, s.requirements] as const));
  const titles = new Map(allSymbols.map((s) => [s.id, s.title] as const));
  const byReq = new Map<
    string,
    Map<string, { exit: ClaimExit; symbols: Set<string> }>
  >();
  const symbolCount = new Map<string, { total: number; unresolved: number }>();
  for (const entry of walked) {
    for (const req of entry.symbol.requirements) {
      if (only && !only.has(req)) continue;
      const count = symbolCount.get(req) ?? { total: 0, unresolved: 0 };
      count.total++;
      if (!entry.resolved) count.unresolved++;
      symbolCount.set(req, count);
      const rows = byReq.get(req) ?? new Map();
      for (const exit of entry.exits) {
        const known = rows.get(exit.exitId);
        if (known) {
          known.symbols.add(entry.symbol.id);
          const carriers = [...known.exit.carriers];
          for (const carrier of exit.carriers)
            if (
              !carriers.some(
                (c) => c.key === carrier.key && c.relation === carrier.relation,
              )
            )
              carriers.push(carrier);
          known.exit = {
            ...(exit.depth < known.exit.depth ? exit : known.exit),
            carriers,
          };
        } else
          rows.set(exit.exitId, { exit, symbols: new Set([entry.symbol.id]) });
      }
      byReq.set(req, rows);
    }
  }
  const requirements: RequirementExitReport[] = [];
  for (const [req, count] of [...symbolCount].sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    const claim = claims.get(req);
    const rows = byReq.get(req) ?? new Map();
    const discharged: Record<DischargeRule, number> = {
      vacuous: 0,
      owned_elsewhere: 0,
      claim_condition: 0,
    };
    const audited: AuditedExit[] = [];
    const allExits = [...rows.values()].map((row) => row.exit);
    const domain = claim?.domain ?? new Set<string>();
    const fallback = tieMode && !hasNamedCarrier(allExits, domain);
    for (const { exit, symbols: syms } of rows.values()) {
      const terms = claim?.terms ?? new Set<string>();
      const summary = summarizeReads(exit.reads, terms);
      const discharge = claim
        ? dischargeExit(exit, claim, (id) => owner.get(id) ?? [])
        : undefined;
      if (discharge) discharged[discharge.rule]++;
      const tie =
        tieMode && !discharge ? tieExit(exit, domain, fallback) : undefined;
      audited.push({
        ...exit,
        requirement: req,
        symbols: [...syms].sort(),
        ...(discharge ? { discharge } : {}),
        ...(tie ? { tie } : {}),
        unmatchedReads: summary.unmatchedReads,
        score: tieMode ? unmatchedShare(summary) : exitScore(exit, summary),
      });
    }
    const undischarged = audited.filter((row) => !row.discharge);
    const open = (
      tieMode ? undischarged.filter((row) => row.tie) : undischarged
    ).sort(
      (a, b) =>
        (tieMode
          ? tiedOrder(
              { share: a.score, kind: a.kind, depth: a.depth },
              { share: b.score, kind: b.kind, depth: b.depth },
            )
          : b.score - a.score) ||
        a.file.localeCompare(b.file) ||
        a.line - b.line ||
        a.exitId.localeCompare(b.exitId),
    );
    const ranked = new Map(
      open.map((row, index) => [row.exitId, index + 1] as const),
    );
    const done = audited
      .filter((row) => row.discharge)
      .sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
    const rowsOut = [
      ...open.map((row) => ({
        ...row,
        rank: ranked.get(row.exitId) as number,
      })),
      ...done,
    ];
    requirements.push({
      requirement: req,
      status: claim?.status ?? "unknown",
      symbols: count.total,
      unresolvedSymbols: count.unresolved,
      exits: audited.length,
      discharged,
      unaccounted: open.length,
      untied: tieMode ? undischarged.length - open.length : 0,
      untiedIds: tieMode
        ? undischarged.filter((row) => !row.tie).map((row) => row.exitId)
        : [],
      tieBasis: !tieMode
        ? "none"
        : open.some((row) => row.tie?.basis === "named")
          ? "named"
          : open.some((row) => row.tie?.basis === "fallback")
            ? "fallback"
            : "none",
      rows: rowsOut,
      cases: claim
        ? open.map((row) => ({
            exitId: row.exitId,
            ...draftCase(
              row,
              claim,
              titles.get(row.symbols[0] as string) ?? row.container,
            ),
          }))
        : [],
    });
  }
  const resolvedFailures = walked.filter((w) => !w.resolved).length;
  return {
    requirements,
    symbols: { implementing: walked.length, unresolved: resolvedFailures },
    unresolved: walked
      .filter((w) => !w.resolved)
      .map((w) => ({
        id: w.symbol.id,
        title: w.symbol.title,
        sourceFile: w.symbol.sourceFile,
        failure: w.failure ?? "unresolved",
      })),
  };
}
