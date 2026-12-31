import {
  ALLOWED_GRANULARITY_REASONS,
  ALLOWED_GRANULARITY_REASONS_PROSE,
  COARSE_GRANULARITY_REASONS,
  COARSE_GRANULARITY_REASONS_PARENTHESIZED,
  COARSE_GRANULARITY_REASONS_PROSE,
  type CoarseGranularityReason,
  type GranularityReason,
  ROLE_INFERENCE,
  SYMBOL_ROLES,
  type SymbolRole,
  TRACEABILITY_RELATIONSHIP_TYPES,
  type TraceabilityRelationshipType,
} from "./symbol-granularity.generated.js";

// The vocabulary is GENERATED from packages/core/schema/symbol-classification.json
// (scripts/generate-symbol-classification.mjs) so the TS constants, the manifest
// gate copy, the sync failure suggestions, and the Prolog facts share one source.
export {
  ALLOWED_GRANULARITY_REASONS,
  ALLOWED_GRANULARITY_REASONS_PROSE,
  COARSE_GRANULARITY_REASONS,
  COARSE_GRANULARITY_REASONS_PARENTHESIZED,
  COARSE_GRANULARITY_REASONS_PROSE,
  ROLE_INFERENCE,
  SYMBOL_ROLES,
  TRACEABILITY_RELATIONSHIP_TYPES,
};
export type {
  CoarseGranularityReason,
  GranularityReason,
  SymbolRole,
  TraceabilityRelationshipType,
} from "./symbol-granularity.generated.js";

export type SymbolKind =
  | "function"
  | "class"
  | "method"
  | "property"
  | "accessor"
  | "interface"
  | "type"
  | "variable"
  | "enum"
  | "unknown";

export type SourceSymbolKind = SymbolKind;

export interface GranularSymbolCandidate {
  name: string;
  kind?: SymbolKind;
  role?: SymbolRole;
}

const traceabilityRelationshipTypeSet: ReadonlySet<string> = new Set(
  TRACEABILITY_RELATIONSHIP_TYPES,
);
const allowedGranularityReasonSet: ReadonlySet<string> = new Set(
  ALLOWED_GRANULARITY_REASONS,
);
const coarseGranularityReasonSet: ReadonlySet<string> = new Set(
  COARSE_GRANULARITY_REASONS,
);

export function inferSymbolRole(kind: SymbolKind | undefined): SymbolRole {
  // A missing kind looks up "undefined", which has no entry either.
  return ROLE_INFERENCE[String(kind)] ?? "unknown";
}

export const inferSymbolRoleFromKind = inferSymbolRole;

// Membership tests reject non-strings on their own: no vocabulary entry is
// anything but a string.
export function isSymbolRole(value: unknown): value is SymbolRole {
  return (SYMBOL_ROLES as readonly unknown[]).includes(value);
}

export function isTraceabilityRelationshipType(
  value: unknown,
): value is TraceabilityRelationshipType {
  return traceabilityRelationshipTypeSet.has(value as string);
}

export function isAllowedGranularityReason(
  value: unknown,
): value is GranularityReason {
  return allowedGranularityReasonSet.has(value as string);
}

export function isCoarseGranularityReason(
  value: unknown,
): value is CoarseGranularityReason {
  return coarseGranularityReasonSet.has(value as string);
}

export function getSymbolRole(candidate: GranularSymbolCandidate): SymbolRole {
  if (candidate.role) return candidate.role;
  return inferSymbolRole(candidate.kind);
}

export function isBehavioralSymbol(
  candidate: GranularSymbolCandidate,
): boolean {
  return getSymbolRole(candidate) === "behavioral";
}

/**
 * The behavioral candidates' names, the place a coarse link should move to:
 * functions, methods and accessors first, then properties (behavioral in the
 * schema, but usually plain fields), each group sorted by name.
 */
export function getBehavioralSymbolNames(
  candidates: GranularSymbolCandidate[],
): string[] {
  const behavioral = candidates.filter(isBehavioralSymbol);
  const names = (properties: boolean) =>
    behavioral
      .filter((candidate) => (candidate.kind === "property") === properties)
      .map((candidate) => candidate.name)
      .sort();
  return [...new Set([...names(false), ...names(true)])];
}

/**
 * The candidates that are narrower than a manifest symbol: members of it
 * (`Title.member`), or, when the source declares no symbol named like it,
 * every other declaration in the file.
 */
export function narrowerSymbols<T extends { name: string }>(
  manifestSymbolName: string,
  candidates: readonly T[],
  sourceSymbols: readonly { name: string }[],
): T[] {
  const declared = sourceSymbols.some(
    (symbol) => symbol.name === manifestSymbolName,
  );
  return candidates.filter((candidate) => {
    if (candidate.name === manifestSymbolName) return false;
    if (!declared) return true;
    if (!candidate.name.startsWith(`${manifestSymbolName}.`)) return false;
    // Nested functions and callable variables (`outer.inner`) are extra
    // addressable targets inside an enclosing function, never class members
    // that make the enclosing function a coarse link.
    const kind = (candidate as { kind?: string }).kind;
    return kind !== "function" && kind !== "variable";
  });
}

/**
 * The behavioral symbols that make a traceability link on
 * `manifestSymbolName` coarse: the staged granularity gate blocks such a
 * link unless it carries a granularity_reason, and `kibi migrate` marks
 * exactly these links legacy-link. Empty when the link is narrow enough.
 */
export function coarseLinkBehavioralNames(
  manifestSymbolName: string,
  sourceSymbols: readonly GranularSymbolCandidate[],
): string[] {
  return getBehavioralSymbolNames(
    narrowerSymbols(manifestSymbolName, sourceSymbols, sourceSymbols),
  );
}

export function getNonBehavioralSymbolNames(
  candidates: GranularSymbolCandidate[],
): string[] {
  return [
    ...new Set(
      candidates
        .filter((candidate) => !isBehavioralSymbol(candidate))
        .map((candidate) => candidate.name),
    ),
  ].sort();
}
