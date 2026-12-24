/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { posix } from "node:path";

/**
 * Import targets forbidden in `@getkibi/runtime` source modules, so CLI
 * command code never leaks into the shared runtime. A target is a package
 * specifier or a repository-relative directory that relative imports resolve
 * into (ADR-runtime-layered-ownership).
 */
export const FORBIDDEN_RUNTIME_IMPORT_PREFIXES = [
  "@getkibi/cli/commands",
  "packages/cli/src/commands",
  "packages/cli/dist/commands",
] as const;

/** Packages that `@getkibi/mcp` must not declare as dependencies. */
export const FORBIDDEN_MCP_DEPENDENCIES = [
  "@getkibi/cli",
  "js-yaml",
  "gray-matter",
  "cli-table3",
  "commander",
] as const;

export interface LayerBoundaryViolation {
  readonly file: string;
  readonly specifier: string;
  readonly reason: string;
}

// Alternatives are tried in order at each position, so comments and string
// contents are consumed whole and never read as code. A number is read digit
// by digit: all that matters is that it ends a value.
const TOKEN_RE =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|"((?:\\.|[^"\\\n])*)"|'((?:\\.|[^'\\\n])*)'|`((?:\\[\s\S]|[^`\\])*)`|(\/(?![/*])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+\/[a-z]*)|([A-Za-z_$][\w$]*|\d)|(\S)/y;

interface Token {
  readonly kind: "string" | "word" | "punctuation";
  readonly text: string;
}

const KEYWORDS_BEFORE_REGEX: ReadonlySet<string> = new Set([
  "case",
  "return",
  "typeof",
  "yield",
]);

/** Whether a `/` after `previous` divides rather than opens a regex. */
function endsValue(previous: Token | undefined): boolean {
  if (previous === undefined) return false;
  if (previous.kind === "word")
    return !KEYWORDS_BEFORE_REGEX.has(previous.text);
  // rationale: the text before a `/` is one character or the word "regex",
  // which neither anchor lets through.
  // Stryker disable next-line Regex: /[)\]}<]$/ and /^[)\]}<]/ accept the same texts here
  return previous.kind === "string" || /^[)\]}<]$/.test(previous.text);
}

function tokenize(source: string): readonly Token[] {
  // rationale: a leading non-token has no kind or text, so nothing reads it
  // Stryker disable next-line ArrayDeclaration
  const tokens: Token[] = [];
  const pattern = new RegExp(TOKEN_RE);
  const space = /\s*/y;
  let index = 0;
  // rationale: at the end nothing matches and the loop breaks
  // Stryker disable next-line EqualityOperator
  while (index < source.length) {
    space.lastIndex = index;
    space.exec(source);
    index = space.lastIndex;
    pattern.lastIndex = index;
    const match = pattern.exec(source);
    if (match === null) break;
    index = pattern.lastIndex;
    const [, comment, double, single, template, regex, word, other] = match;
    if (comment !== undefined) continue;
    const quoted = double ?? single;
    if (quoted !== undefined) {
      tokens.push({ kind: "string", text: quoted });
    } else if (template !== undefined) {
      // The static head is what a module specifier is known to start with.
      // rationale: split always returns a first element
      // Stryker disable next-line StringLiteral
      tokens.push({ kind: "string", text: template.split("${")[0] ?? "" });
    } else if (regex !== undefined && endsValue(tokens.at(-1))) {
      // rationale: any token that does not end a value lets the next "/" open a regex
      // Stryker disable next-line ObjectLiteral,StringLiteral
      tokens.push({ kind: "punctuation", text: "/" });
      index = match.index + 1;
    } else if (word !== undefined) {
      tokens.push({ kind: "word", text: word });
    } else {
      // rationale: the kind and the stand-in text are only compared as "not a value"
      // Stryker disable next-line StringLiteral
      tokens.push({ kind: "punctuation", text: other ?? "regex" });
    }
  }
  return tokens;
}

/**
 * The module specifiers of `source`: static imports and re-exports,
 * side-effect imports, `import()` and `require()`.
 */
function moduleSpecifiers(source: string): readonly string[] {
  const tokens = tokenize(source);
  return tokens
    .filter((token, at) => {
      const before = tokens[at - 1]?.text;
      if (token.kind !== "string") return false;
      if (before === "from" || before === "import") return true;
      const callee = tokens[at - 2]?.text;
      return before === "(" && (callee === "import" || callee === "require");
    })
    .map((token) => token.text);
}

/**
 * Inspect TypeScript source text for forbidden cross-layer import specifiers.
 * `file` is the repository-relative path of the source, which relative
 * specifiers are resolved against.
 */
export function findForbiddenLayerImports(
  file: string,
  source: string,
  forbiddenPrefixes: readonly string[],
): readonly LayerBoundaryViolation[] {
  const directory = posix.dirname(file.replaceAll("\\", "/"));
  return moduleSpecifiers(source).flatMap((specifier) => {
    const target = specifier.startsWith(".")
      ? posix.join(directory, specifier)
      : specifier;
    return forbiddenPrefixes
      .filter((prefix) => target === prefix || target.startsWith(`${prefix}/`))
      .map((prefix) => ({
        file,
        specifier,
        reason: `Forbidden import '${specifier}' violates layer boundary prefix '${prefix}'`,
      }));
  });
}
