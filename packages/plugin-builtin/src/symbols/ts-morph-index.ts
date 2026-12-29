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

import type {
  SourceAnalysisRangeV2,
  SourceSymbolAnalysis,
  SourceSymbolAnalysisV2,
  SourceSymbolKind,
} from "@getkibi/plugin-sdk";
import type {
  Block,
  CallExpression,
  ClassDeclaration,
  ClassExpression,
  FunctionDeclaration,
  Node,
  ParenthesizedExpression,
  SourceFile,
  VariableDeclaration,
} from "ts-morph";
import { tsMorph } from "./ts-morph-runtime.js";
import {
  declarationStart,
  formatMethodSymbolName,
  isPrivateClassMember,
  onlyCandidate,
  variableDeclarationStart,
} from "./ts-morph-shared.js";

/**
 * Single two-view TypeScript/JavaScript declaration index built from a
 * syntax-only `ts-morph` `SourceFile`:
 * - **Discoverable** (`exported: true`): exported declarations and their
 *   non-private class members. Used by v1 extraction and unlinked coverage.
 * - **Addressable** (`exported: true | false`): all Discoverable declarations
 *   plus unexported named top-level declarations, non-private members of
 *   unexported classes, and unique nested named functions/callable variables
 *   (`<Outer>.<inner>`). Private class members (`private` / `#name`) are never
 *   emitted in either view.
 */
interface IndexedTsDeclaration {
  readonly name: string;
  readonly kind: SourceSymbolKind;
  readonly exported: boolean;
  readonly containerName?: string;
  readonly callable?: boolean;
  readonly node: Node;
  readonly nameNode: Node;
  readonly nativeKind?: string;
  readonly startOffset: () => number;
  readonly symbol: SourceSymbolAnalysisV2;
}

interface CollectTsIndexOptions {
  /** Emit only Discoverable (exported) declarations. Default: `false`. */
  readonly exportedOnly?: boolean;
  /** Include v2 fields (`qualifiedName`, `nameRange`, `callable`, `exported: false`, paired accessors). */
  readonly includeV2Fields?: boolean;
  /** Strict error propagation (v2 fails on AST errors; v1 recovers). */
  readonly strict?: boolean;
}

// ts-morph columns are 1-based; Kibi ranges use 0-based columns.
export function sourceRangeAtOffsets(
  sourceFile: SourceFile,
  startOffset: number,
  endOffset: number,
): SourceAnalysisRangeV2 {
  const start = sourceFile.getLineAndColumnAtPos(startOffset);
  const end = sourceFile.getLineAndColumnAtPos(endOffset);
  return {
    startLine: start.line,
    startColumn: start.column - 1,
    endLine: end.line,
    endColumn: end.column - 1,
  };
}

/** Collect declarations from a parsed `SourceFile` using the two-view index. */
export function collectTsMorphIndex(
  sourceFile: SourceFile,
  options: CollectTsIndexOptions = {},
): IndexedTsDeclaration[] {
  const exportedOnly = options.exportedOnly === true;
  const includeV2Fields = options.includeV2Fields === true;
  const strict = options.strict === true;
  const entries: IndexedTsDeclaration[] = [];

  for (const decl of sourceFile.getFunctions()) {
    attempt(strict, () => {
      const exported = decl.isExported();
      if (exportedOnly && !exported) return;
      const rawName = decl.getName();
      if (!exported && !rawName) return;
      const name = rawName ?? "<anonymous>";
      entries.push(
        buildIndexedEntry(
          sourceFile,
          name,
          "function",
          decl.getNameNode() ?? decl,
          decl,
          exported,
          includeV2Fields,
        ),
      );
      if (!exportedOnly && rawName) {
        appendNestedDeclarations(
          sourceFile,
          rawName,
          decl.getBody?.(),
          entries,
          includeV2Fields,
          strict,
        );
      }
    });
  }

  for (const decl of sourceFile.getClasses()) {
    let exported = false;
    let rawName: string | undefined;
    let shouldInspectMembers = false;
    attempt(strict, () => {
      exported = decl.isExported();
      if (exportedOnly && !exported) return;
      rawName = decl.getName();
      if (!exported && !rawName) return;
      shouldInspectMembers = true;
      const name = rawName ?? "<anonymous>";
      entries.push(
        buildIndexedEntry(
          sourceFile,
          name,
          "class",
          decl.getNameNode() ?? decl,
          decl,
          exported,
          includeV2Fields,
        ),
      );
    });
    if (!shouldInspectMembers) continue;
    // v1 skips malformed class member walks and keeps the class symbol;
    // v2 must expose the failure.
    attempt(strict, () =>
      appendClassMembers(
        sourceFile,
        decl,
        rawName,
        exported,
        entries,
        includeV2Fields,
        strict,
      ),
    );
  }

  for (const decl of sourceFile.getInterfaces()) {
    const exported = decl.isExported();
    if (exportedOnly && !exported) continue;
    pushEntry(entries, strict, () =>
      buildIndexedEntry(
        sourceFile,
        decl.getName(),
        "interface",
        decl.getNameNode(),
        decl,
        exported,
        includeV2Fields,
      ),
    );
  }

  for (const decl of sourceFile.getTypeAliases()) {
    const exported = decl.isExported();
    if (exportedOnly && !exported) continue;
    pushEntry(entries, strict, () =>
      buildIndexedEntry(
        sourceFile,
        decl.getName(),
        "type",
        decl.getNameNode(),
        decl,
        exported,
        includeV2Fields,
      ),
    );
  }

  for (const decl of sourceFile.getEnums()) {
    const exported = decl.isExported();
    if (exportedOnly && !exported) continue;
    pushEntry(entries, strict, () =>
      buildIndexedEntry(
        sourceFile,
        decl.getName(),
        "enum",
        decl.getNameNode(),
        decl,
        exported,
        includeV2Fields,
      ),
    );
  }

  for (const statement of sourceFile.getVariableStatements()) {
    const exported = statement.isExported();
    if (exportedOnly && !exported) continue;

    for (const declaration of statement.getDeclarations()) {
      let varName = "";
      attempt(strict, () => {
        varName = declaration.getName();
        if (!exported && !varName) return;
        const callable = hasCallableInitializer(declaration);
        entries.push(
          buildIndexedEntry(
            sourceFile,
            varName,
            "variable",
            declaration.getNameNode(),
            declaration,
            exported,
            includeV2Fields,
            undefined,
            () => variableDeclarationStart(declaration),
            callable,
          ),
        );
      });
      attempt(strict, () => {
        // Characterization doubles may omit AST accessors; treat a missing
        // one as "nothing there".
        const classExpression = declaration.getInitializerIfKind?.(
          tsMorph().SyntaxKind.ClassExpression,
        );
        if (classExpression) {
          appendClassMembers(
            sourceFile,
            classExpression,
            varName,
            exported,
            entries,
            includeV2Fields,
            strict,
          );
        }
      });
      if (!exportedOnly && varName) {
        attempt(strict, () => {
          const init = declaration.getInitializer?.();
          if (!init) return;
          const unwrapped = unwrapExpression(init);
          if (!isInlineFunction(unwrapped)) return;
          const body = (
            unwrapped as { getBody?: () => Node | undefined }
          ).getBody?.();
          appendNestedDeclarations(
            sourceFile,
            varName,
            body,
            entries,
            includeV2Fields,
            strict,
          );
        });
      }
    }
  }

  return entries;
}

/**
 * Find the single best matching declaration in `sourceFile` for `title`.
 * Matches qualified names (`Class.member`, `Outer.inner`), top-level names
 * (exported first, then unexported), and unique bare public class members.
 * Never returns private class members.
 */
export function findIndexedDeclaration(
  sourceFile: SourceFile,
  title: string,
):
  | {
      readonly node: Node;
      readonly nameNode: Node;
      readonly startOffset: () => number;
    }
  | undefined {
  const entries = collectTsMorphIndex(sourceFile, {
    exportedOnly: false,
    includeV2Fields: false,
    strict: true,
  });

  // 1. Exact name match (handles top-level names AND qualified `Class.member` / `Outer.inner`).
  // Exported declarations take precedence over unexported ones; earliest wins on ties.
  const exactExported = entries.filter(
    (entry) => entry.exported && entry.name === title,
  );
  if (exactExported.length > 0) {
    return earliestEntry(exactExported);
  }
  const exactInternal = entries.filter(
    (entry) => !entry.exported && entry.name === title,
  );
  if (exactInternal.length === 1) {
    return exactInternal[0];
  }

  // 2. Unique bare public class member name (methods first, then properties/accessors).
  if (!title.includes(".")) {
    const memberBareName = (
      entry: IndexedTsDeclaration,
    ): string | undefined => {
      if (!entry.containerName) return undefined;
      const prefix = `${entry.containerName}.`;
      return entry.name.startsWith(prefix)
        ? entry.name.slice(prefix.length)
        : undefined;
    };
    const methodMatch = onlyCandidate(
      entries.filter(
        (entry) => entry.kind === "method" && memberBareName(entry) === title,
      ),
    );
    if (methodMatch) return methodMatch;
    const propMatch = onlyCandidate(
      entries.filter(
        (entry) =>
          (entry.kind === "property" || entry.kind === "accessor") &&
          memberBareName(entry) === title,
      ),
    );
    if (propMatch) return propMatch;
  }

  return undefined;
}

function earliestEntry(
  candidates: readonly IndexedTsDeclaration[],
): IndexedTsDeclaration | undefined {
  let best: IndexedTsDeclaration | undefined;
  let bestPos = Number.POSITIVE_INFINITY;
  for (const candidate of candidates) {
    const pos = candidate.nameNode.getStart();
    if (pos < bestPos) {
      bestPos = pos;
      best = candidate;
    }
  }
  return best;
}

/**
 * Collect unique direct child named functions and callable variable
 * declarations inside a function body as `<outerName>.<innerName>`.
 */
function appendNestedDeclarations(
  sourceFile: SourceFile,
  outerName: string,
  body: Node | undefined,
  entries: IndexedTsDeclaration[],
  includeV2Fields: boolean,
  strict: boolean,
): void {
  if (!body) return;
  const block = body as unknown as Partial<Block>;
  const nestedFunctions = (block.getFunctions?.() ?? []).filter(
    (fn): fn is FunctionDeclaration => Boolean(fn.getName()),
  );
  const nestedCallableVars: VariableDeclaration[] = [];
  for (const statement of block.getVariableStatements?.() ?? []) {
    for (const declaration of statement.getDeclarations()) {
      if (declaration.getName() && hasCallableInitializer(declaration)) {
        nestedCallableVars.push(declaration);
      }
    }
  }
  const counts = new Map<string, number>();
  for (const fn of nestedFunctions) {
    const name = fn.getName();
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  for (const decl of nestedCallableVars) {
    const name = decl.getName();
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  for (const fn of nestedFunctions) {
    const inner = fn.getName();
    if (!inner || counts.get(inner) !== 1) continue;
    pushEntry(entries, strict, () =>
      buildIndexedEntry(
        sourceFile,
        `${outerName}.${inner}`,
        "function",
        fn.getNameNode() ?? fn,
        fn,
        false,
        includeV2Fields,
        outerName,
      ),
    );
  }
  for (const decl of nestedCallableVars) {
    const inner = decl.getName();
    if (!inner || counts.get(inner) !== 1) continue;
    pushEntry(entries, strict, () =>
      buildIndexedEntry(
        sourceFile,
        `${outerName}.${inner}`,
        "variable",
        decl.getNameNode(),
        decl,
        false,
        includeV2Fields,
        outerName,
        () => variableDeclarationStart(decl),
        true,
      ),
    );
  }
}

/**
 * Whether a variable declaration holds behavior: `const f = () => {}`,
 * `const f = function () {}` (also through parentheses, `as`, `satisfies`
 * or `!`), or a call to a plain function name with an inline function
 * argument, such as `defineHandler(async (c) => {})`. Method chains such as
 * `z.string().refine((v) => v)` stay data.
 */
function hasCallableInitializer(
  declaration: VariableDeclaration,
): boolean {
  const initializer = declaration.getInitializer?.();
  if (!initializer) return false;
  const value = unwrapExpression(initializer);
  if (isInlineFunction(value)) return true;
  const { SyntaxKind } = tsMorph();
  if (value.getKind() !== SyntaxKind.CallExpression) return false;
  const call = value as CallExpression;
  return (
    call.getExpression().getKind() === SyntaxKind.Identifier &&
    call
      .getArguments()
      .some((argument) => isInlineFunction(unwrapExpression(argument)))
  );
}

function isInlineFunction(node: Node): boolean {
  const { SyntaxKind } = tsMorph();
  const kind = node.getKind();
  return (
    kind === SyntaxKind.ArrowFunction || kind === SyntaxKind.FunctionExpression
  );
}

function unwrapExpression(node: Node): Node {
  const { SyntaxKind } = tsMorph();
  const wrappers = new Set([
    SyntaxKind.ParenthesizedExpression,
    SyntaxKind.AsExpression,
    SyntaxKind.SatisfiesExpression,
    SyntaxKind.TypeAssertionExpression,
    SyntaxKind.NonNullExpression,
  ]);
  let current = node;
  while (wrappers.has(current.getKind())) {
    current = (current as ParenthesizedExpression).getExpression();
  }
  return current;
}

function appendClassMembers(
  sourceFile: SourceFile,
  declaration: ClassDeclaration | ClassExpression,
  className: string | undefined,
  exported: boolean,
  entries: IndexedTsDeclaration[],
  includeV2Fields: boolean,
  strict: boolean,
): void {
  for (const method of declaration.getMethods?.() ?? []) {
    if (isPrivateClassMember(method)) continue;
    pushEntry(entries, strict, () =>
      buildIndexedEntry(
        sourceFile,
        formatMethodSymbolName(className, method.getName()),
        "method",
        method.getNameNode(),
        method,
        exported,
        includeV2Fields,
        className,
      ),
    );
  }

  for (const property of declaration.getProperties?.() ?? []) {
    if (isPrivateClassMember(property)) continue;
    pushEntry(entries, strict, () =>
      buildIndexedEntry(
        sourceFile,
        formatMethodSymbolName(className, property.getName()),
        "property",
        property.getNameNode(),
        property,
        exported,
        includeV2Fields,
        className,
      ),
    );
  }

  const accessors = [
    ...(declaration.getGetAccessors?.() ?? []),
    ...(declaration.getSetAccessors?.() ?? []),
  ];
  const pairedAccessors = new Set<Node>();
  for (const accessor of accessors) {
    if (isPrivateClassMember(accessor)) continue;
    if (pairedAccessors.has(accessor)) continue;
    if (includeV2Fields) {
      const candidates = accessors.filter(
        (candidate) =>
          candidate.getName() === accessor.getName() &&
          candidate.isStatic() === accessor.isStatic(),
      );
      const [one, two] = candidates as [typeof accessor, typeof accessor];
      if (candidates.length === 2 && one.getKind() !== two.getKind()) {
        // Class members in source order put the earlier accessor first.
        const [first, last] = declaration
          .getMembers()
          .filter((member) => member === one || member === two) as [
          typeof one,
          typeof two,
        ];
        // A complementary getter/setter pair is one authored property. Keep
        // both bodies in its span without assigning the same ID twice.
        const startOffset = () => declarationStart(first, first.getNameNode());
        const entry = buildIndexedEntry(
          sourceFile,
          formatMethodSymbolName(className, accessor.getName()),
          "accessor",
          first.getNameNode(),
          last,
          exported,
          true,
          className,
          startOffset,
          false,
          "AccessorPair",
        );
        entries.push(entry);
        // Only the later partner can still come up in this loop: `one` is
        // either the current accessor or one already visited.
        pairedAccessors.add(two);
        continue;
      }
    }
    pushEntry(entries, strict, () =>
      buildIndexedEntry(
        sourceFile,
        formatMethodSymbolName(className, accessor.getName()),
        "accessor",
        accessor.getNameNode(),
        accessor,
        exported,
        includeV2Fields,
        className,
      ),
    );
  }
}

function pushEntry(
  entries: IndexedTsDeclaration[],
  strict: boolean,
  build: () => IndexedTsDeclaration,
): void {
  attempt(strict, () => {
    entries.push(build());
  });
}

/** Legacy v1 recovers from a failing step; v2 must expose the failure. */
function attempt(strict: boolean, run: () => void): void {
  try {
    run();
  } catch (error) {
    if (strict) throw error;
  }
}

function buildIndexedEntry(
  sourceFile: SourceFile,
  name: string,
  kind: SourceSymbolKind,
  startNode: Node,
  endNode: Node,
  exported: boolean,
  includeV2Fields: boolean,
  containerName?: string,
  startOffset: () => number = () => declarationStart(endNode, startNode),
  callable = false,
  nativeKindOverride?: string,
): IndexedTsDeclaration {
  // `startNode` is the name; the span itself begins with the declaration's
  // decorators and JSDoc, not at its name.
  const span = sourceRangeAtOffsets(
    sourceFile,
    startOffset(),
    endNode.getEnd(),
  );

  const base: SourceSymbolAnalysis = {
    name,
    kind,
    ...span,
  };

  let symbol: SourceSymbolAnalysisV2 = base;
  if (includeV2Fields) {
    const hasNameNode = [
      "Identifier",
      "StringLiteral",
      "NumericLiteral",
      "ComputedPropertyName",
    ].includes(startNode.getKindName());
    symbol = {
      ...base,
      qualifiedName: name,
      ...(containerName ? { containerName } : {}),
      nativeKind: nativeKindOverride ?? endNode.getKindName(),
      ...(hasNameNode
        ? {
            nameRange: sourceRangeAtOffsets(
              sourceFile,
              startNode.getStart(),
              startNode.getEnd(),
            ),
          }
        : {}),
      ...(callable ? { callable: true } : {}),
      ...(exported ? {} : { exported: false }),
    };
  }

  return {
    name,
    kind,
    exported,
    ...(containerName ? { containerName } : {}),
    ...(callable ? { callable: true } : {}),
    node: endNode,
    nameNode: startNode,
    ...(nativeKindOverride ? { nativeKind: nativeKindOverride } : {}),
    startOffset,
    symbol,
  };
}
