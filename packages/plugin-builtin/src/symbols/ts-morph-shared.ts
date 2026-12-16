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
  Node,
  Scope,
  ScriptKind,
  SyntaxKind,
  VariableDeclaration,
} from "ts-morph";
import { tsMorph } from "./ts-morph-runtime.js";

export const SUPPORTED_SOURCE_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mts",
  ".cts",
  ".mjs",
  ".cjs",
]);

export function chooseScriptKind(filePath: string): ScriptKind {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".tsx")) return tsMorph().ScriptKind.TSX;
  if (
    lower.endsWith(".ts") ||
    lower.endsWith(".mts") ||
    lower.endsWith(".cts")
  ) {
    return tsMorph().ScriptKind.TS;
  }
  if (lower.endsWith(".jsx")) return tsMorph().ScriptKind.JSX;
  return tsMorph().ScriptKind.JS;
}

export function formatMethodSymbolName(
  className: string | undefined,
  methodName: string,
): string {
  return className ? `${className}.${methodName}` : methodName;
}

/**
 * Duck-typed private-member check used by ts-morph AST walks and CLI tests.
 * Accepts either `hasModifier(PrivateKeyword)` or `getScope() === "Private"`.
 */
export function isPrivateClassMember(member: {
  getName?: () => string;
  hasModifier?(kind: SyntaxKind): boolean;
  getScope?: () => Scope | string | number;
}): boolean {
  if (member.getName?.().startsWith("#")) {
    return true;
  }
  if (typeof member.hasModifier === "function") {
    return member.hasModifier(tsMorph().SyntaxKind.PrivateKeyword);
  }
  if (typeof member.getScope === "function") {
    return member.getScope() === tsMorph().Scope.Private;
  }
  return false;
}

export function onlyCandidate<T>(candidates: readonly T[]): T | undefined {
  if (candidates.length !== 1) return undefined;
  return candidates[0];
}

/** A node that may carry decorators and an attached JSDoc comment. */
interface LeadingParts {
  getDecorators?: () => readonly Node[];
  getJsDocs?: () => readonly Node[];
}

/**
 * The offset where a declaration's span begins: the first of its leading
 * decorators or its attached JSDoc comment, so documentation and decorators
 * belong to the span; a declaration with neither starts at its name, as
 * before, so its coordinates do not move.
 */
export function declarationStart(node: Node, nameNode: Node): number {
  const parts = node as unknown as LeadingParts;
  const starts = [
    ...(parts.getDecorators?.() ?? []),
    ...(parts.getJsDocs?.() ?? []),
  ].map((part) => part.getStart());
  return starts.length > 0 ? Math.min(...starts) : nameNode.getStart();
}

/**
 * Where a variable declaration's span begins: the first declaration of a
 * statement takes the statement's JSDoc; later declarations of the same
 * statement, and declarations without JSDoc, start at their own name.
 */
export function variableDeclarationStart(
  declaration: VariableDeclaration,
): number {
  const statement = declaration.getVariableStatement?.();
  return statement?.getDeclarations().at(0) === declaration
    ? declarationStart(statement, declaration.getNameNode())
    : declaration.getNameNode().getStart();
}
