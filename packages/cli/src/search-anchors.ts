/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

import { loadDecisionCorpus } from "./decision-corpus.js";
import { type SourceLocation, questionPaths } from "./intent-search.js";

/**
 * Source anchors a question names. A question that names code the knowledge
 * base records (a symbol such as `fixtureFamily()` or a file such as
 * `src/fixture.ts`) is searched as if the caller had passed that file as
 * `sourceLocations`. Only exact names match: a symbol title, or a file some
 * symbol lives in. No fuzzy guessing.
 */

/** Anchors one search uses, at most. */
const MAX_ANCHORS = 8;

/** One anchor a search inferred from the question. */
export type InferredSourceLocation = Readonly<{
  path: string;
  /** What in the question named it: a file path or a symbol. */
  via: "path" | "symbol";
  /** The symbol the question named, when `via` is "symbol". */
  symbol?: string;
}>;

/** A symbol name the question uses that lives in several files. */
export type AmbiguousSymbol = Readonly<{
  name: string;
  paths: readonly string[];
}>;

export type SourceAnchors = Readonly<{
  inferred: readonly InferredSourceLocation[];
  ambiguous: readonly AmbiguousSymbol[];
}>;

const NO_ANCHORS: SourceAnchors = { inferred: [], ambiguous: [] };

const IDENTIFIER = /[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*/g;

/**
 * Whether a word of the question is written like code: a call (`name(`), a
 * backticked span, or an identifier with a camelCase hump, underscore, `$` or
 * dot. A plain word ("search") is prose even when a symbol has that title.
 */
function codeShaped(
  name: string,
  before: string | undefined,
  after: string | undefined,
): boolean {
  return (
    after === "(" ||
    (before === "`" && after === "`") ||
    /[a-z0-9][A-Z]|[_$.]/.test(name)
  );
}

function normalizePath(file: string): string {
  return file.replace(/^\.\//, "");
}

function withoutPaths(query: string, paths: readonly string[]): string {
  let rest = query;
  for (const named of paths) rest = rest.split(named).join(" ");
  return rest;
}

/**
 * The anchors a question names, resolved against the symbols of the
 * workspace's knowledge base. Ambiguous symbol names (several files) are
 * ignored unless the question also names one of their files.
 */
export function inferSourceAnchors(
  workspaceRoot: string,
  query: string,
): SourceAnchors {
  const named = questionPaths(query);
  const rest = withoutPaths(query, named);
  const candidates = [...rest.matchAll(IDENTIFIER)].filter((match) =>
    codeShaped(
      match[0],
      rest[(match.index ?? 0) - 1],
      rest[(match.index ?? 0) + match[0].length],
    ),
  );
  if (named.length === 0 && candidates.length === 0) return NO_ANCHORS;

  const filesByName = new Map<string, Set<string>>();
  const knownFiles = new Set<string>();
  for (const entity of loadDecisionCorpus(workspaceRoot).entities) {
    if (entity.type !== "symbol") continue;
    const file = entity.sourceFile;
    if (typeof file !== "string" || file === "") continue;
    const normalized = normalizePath(file);
    knownFiles.add(normalized);
    const files = filesByName.get(entity.title) ?? new Set<string>();
    files.add(normalized);
    filesByName.set(entity.title, files);
  }

  const inferred = new Map<string, InferredSourceLocation>();
  for (const file of named)
    if (knownFiles.has(file)) inferred.set(file, { path: file, via: "path" });
  const ambiguous: AmbiguousSymbol[] = [];
  for (const [name] of new Map(candidates.map((match) => [match[0], 0]))) {
    const files = filesByName.get(name);
    if (files === undefined) continue;
    if (files.size === 1) {
      const [file] = [...files] as [string];
      if (!inferred.has(file))
        inferred.set(file, { path: file, via: "symbol", symbol: name });
    } else if (![...files].some((file) => inferred.has(file)))
      ambiguous.push({ name, paths: [...files].sort() });
  }
  return {
    inferred: [...inferred.values()].slice(0, MAX_ANCHORS),
    ambiguous,
  };
}

/** The anchors as the `sourceLocations` a caller would have passed. */
export function anchorLocations(
  anchors: SourceAnchors,
): readonly SourceLocation[] {
  return anchors.inferred.map((anchor) => ({ path: anchor.path }));
}

function anchorName(anchor: InferredSourceLocation): string {
  return anchor.via === "symbol"
    ? `${anchor.symbol} (${anchor.path})`
    : anchor.path;
}

/** The anchors as queryAnalysis reports them, so an inferred one is visible. */
export function anchorAnalysis(anchors: SourceAnchors): {
  inferredSourceLocations?: readonly InferredSourceLocation[];
  ambiguousSymbols?: readonly AmbiguousSymbol[];
} {
  return {
    ...(anchors.inferred.length > 0
      ? { inferredSourceLocations: anchors.inferred }
      : {}),
    ...(anchors.ambiguous.length > 0
      ? { ambiguousSymbols: anchors.ambiguous }
      : {}),
  };
}

/** `analysis` with the anchors added; the same object when there are none. */
export function withAnchorAnalysis<T extends object>(
  analysis: T,
  anchors: SourceAnchors,
): T {
  const reported = anchorAnalysis(anchors);
  return Object.keys(reported).length === 0
    ? analysis
    : { ...analysis, ...reported };
}

/** The digest sentence for anchors the search took from the question. */
export function inferredAnchorHint(anchors: SourceAnchors | undefined): string {
  const named = anchors?.inferred ?? [];
  if (named.length === 0) return "";
  return ` The question names ${named.map(anchorName).join(", ")}; searched as if sourceLocations had been passed for ${named.length === 1 ? "it" : "them"} (queryAnalysis.inferredSourceLocations).`;
}

/** Files a weak search names to read, at most. */
const WEAK_ANCHOR_ACTIONS = 2;

export type AnchorNextAction = Readonly<{
  operation: "kb_query" | "kb_search";
  input: Record<string, unknown>;
  reason: string;
  required: false;
}>;

/**
 * What a weak or abstained search does next when its question names code the
 * knowledge base records: read the code's file, or, for a symbol that lives in
 * several files, search again with those files as sourceLocations.
 */
export function weakAnchorActions(options: {
  readonly anchors: SourceAnchors | undefined;
  readonly query: string;
  readonly abstained: boolean;
}): AnchorNextAction[] {
  const named = options.anchors?.inferred ?? [];
  const ambiguous = options.anchors?.ambiguous ?? [];
  const outcome = options.abstained ? "abstained" : "matched weakly";
  if (named.length > 0)
    return named.slice(0, WEAK_ANCHOR_ACTIONS).map((anchor) => ({
      operation: "kb_query",
      input: { sourceFile: anchor.path },
      reason: `The search ${outcome} although the question names ${anchorName(anchor)}. Read what the knowledge base links to that file.`,
      required: false,
    }));
  if (ambiguous.length > 0)
    return [
      {
        operation: "kb_search",
        input: {
          query: options.query,
          sourceLocations: [
            ...new Set(ambiguous.flatMap((symbol) => symbol.paths)),
          ].map((path) => ({ path })),
        },
        reason: `The search ${outcome} and the question names ${ambiguous.map((symbol) => `${symbol.name} (in ${symbol.paths.join(", ")})`).join(", ")}, which lives in several files. Search again with sourceLocations for the file you will change.`,
        required: false,
      },
    ];
  return [];
}
