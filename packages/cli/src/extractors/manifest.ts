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

import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import * as path from "node:path";
import {
  type EntityOrigin,
  normalizeEntityOrigin,
} from "../public/entity-origin.js";
import { DEFAULT_COORDINATES_PATH } from "../utils/manifest-paths.js";
import {
  normalizeRepoRelativePath,
  resolveWorkspaceSourceAbsolute,
} from "../utils/repo-relative-path.js";
import { loadYamlMemo as parseYAML } from "../utils/yaml-memo.js";
import {
  type ParsedCoordinateArtifact,
  mergeCoordinatesWithManifest,
  parseCoordinateArtifact,
} from "./symbol-coordinates.js";

export interface ExtractedEntity {
  id: string;
  type: string;
  title: string;
  status: string;
  created_at: string;
  updated_at: string;
  source: string;
  tags?: string[];
  owner?: string;
  priority?: string;
  severity?: string;
  text_ref?: string;
  granularity_reason?: string;
  origin?: EntityOrigin;
}

export interface ExtractedRelationship {
  type: string;
  from: string;
  to: string;
}

export interface ExtractionResult {
  entity: ExtractedEntity;
  relationships: ExtractedRelationship[];
  sourceFile?: string;
}

type RelationshipType =
  | "depends_on"
  | "executable_for"
  | "specified_by"
  | "verified_by"
  | "validates"
  | "implements"
  | "covered_by"
  | "constrained_by"
  | "constrains"
  | "requires_property"
  | "requires_predicate"
  | "guards"
  | "publishes"
  | "consumes"
  | "supersedes"
  | "restates"
  | "assumes"
  | "exempts"
  | "relates_to";

const VALID_RELATIONSHIP_TYPES = new Set<RelationshipType>([
  "depends_on",
  "executable_for",
  "specified_by",
  "verified_by",
  "validates",
  "implements",
  "covered_by",
  "constrained_by",
  "constrains",
  "requires_property",
  "requires_predicate",
  "guards",
  "publishes",
  "consumes",
  "supersedes",
  "restates",
  "assumes",
  "exempts",
  "relates_to",
]);

/**
 * The entity types each relationship type runs between, as
 * `valid_relationship/3` in schema/relationships.pl states them (`relates_to`
 * runs between any two and has no row).
 */
export const VALID_RELATIONSHIP_DIRECTIONS: ReadonlyArray<{
  type: RelationshipType | "requires_rule";
  from:
    | "req"
    | "scenario"
    | "test"
    | "adr"
    | "flag"
    | "event"
    | "symbol"
    | "fact";
  to:
    | "req"
    | "scenario"
    | "test"
    | "adr"
    | "flag"
    | "event"
    | "symbol"
    | "fact";
}> = [
  { type: "depends_on", from: "req", to: "req" },
  { type: "executable_for", from: "symbol", to: "test" },
  { type: "specified_by", from: "req", to: "scenario" },
  { type: "verified_by", from: "req", to: "test" },
  { type: "verified_by", from: "scenario", to: "test" },
  { type: "validates", from: "test", to: "req" },
  { type: "validates", from: "test", to: "scenario" },
  { type: "implements", from: "symbol", to: "req" },
  { type: "covered_by", from: "symbol", to: "test" },
  { type: "constrained_by", from: "symbol", to: "adr" },
  { type: "constrains", from: "req", to: "fact" },
  { type: "requires_property", from: "req", to: "fact" },
  { type: "requires_predicate", from: "req", to: "fact" },
  { type: "requires_rule", from: "req", to: "fact" },
  { type: "guards", from: "flag", to: "symbol" },
  { type: "guards", from: "flag", to: "event" },
  { type: "guards", from: "flag", to: "req" },
  { type: "publishes", from: "symbol", to: "event" },
  { type: "consumes", from: "symbol", to: "event" },
  { type: "supersedes", from: "adr", to: "adr" },
  { type: "supersedes", from: "req", to: "req" },
  { type: "restates", from: "req", to: "req" },
  { type: "assumes", from: "scenario", to: "fact" },
  { type: "exempts", from: "req", to: "req" },
];

const RELATIONSHIP_TYPE_DISPLAY_LIST = Array.from(VALID_RELATIONSHIP_TYPES)
  .sort()
  .join(", ");

function inferEntityTypeFromId(
  id: string,
):
  | "req"
  | "scenario"
  | "test"
  | "adr"
  | "flag"
  | "event"
  | "symbol"
  | "fact"
  | null {
  const upper = id.toUpperCase();
  if (upper.startsWith("REQ-")) return "req";
  if (upper.startsWith("SCEN-")) return "scenario";
  if (upper.startsWith("TEST-")) return "test";
  if (upper.startsWith("ADR-")) return "adr";
  if (upper.startsWith("FLAG-")) return "flag";
  if (upper.startsWith("EVENT-")) return "event";
  if (upper.startsWith("SYM-")) return "symbol";
  if (upper.startsWith("FACT-")) return "fact";
  return null;
}

function validateRelationshipType(
  type: string,
  filePath: string,
): asserts type is RelationshipType {
  if (!VALID_RELATIONSHIP_TYPES.has(type as RelationshipType)) {
    throw new ManifestError(
      `Invalid relationship type \"${type}\". Allowed types: ${RELATIONSHIP_TYPE_DISPLAY_LIST}`,
      filePath,
    );
  }
}

function validateRelationshipDirection(
  type: RelationshipType,
  from: string,
  to: string,
  filePath: string,
): void {
  if (type === "relates_to") {
    return;
  }

  const fromType = inferEntityTypeFromId(from);
  const toType = inferEntityTypeFromId(to);

  // If we cannot infer one side from ID prefix, defer to downstream existence/type checks.
  if (!fromType || !toType) {
    return;
  }

  const valid = VALID_RELATIONSHIP_DIRECTIONS.some(
    (rule) =>
      rule.type === type && rule.from === fromType && rule.to === toType,
  );
  if (!valid) {
    const allowed = VALID_RELATIONSHIP_DIRECTIONS.filter(
      (rule) => rule.type === type,
    )
      .map((rule) => `${rule.from} -> ${rule.to}`)
      .join(", ");
    throw new ManifestError(
      `Invalid relationship direction for \"${type}\": ${fromType} -> ${toType}. Allowed: ${allowed}`,
      filePath,
    );
  }
}

export class ManifestError extends Error {
  constructor(
    message: string,
    public filePath: string,
    public readonly classification?: "coordinate-artifact",
  ) {
    super(message);
    this.name = "ManifestError";
  }
}

export interface ManifestSymbolRecord {
  id?: string;
  title?: string;
  source?: string;
  sourceFile?: string;
  status?: string;
  tags?: string[];
  owner?: string;
  priority?: string;
  severity?: string;
  text_ref?: string;
  granularity_reason?: string;
  created_at?: string;
  updated_at?: string;
  links?: Array<string | { type: string; target: string }>;
  relationships?: Array<{ type: string; target: string }>;
  sourceLine?: number;
  sourceColumn?: number;
  sourceEndLine?: number;
  sourceEndColumn?: number;
  coordinatesGeneratedAt?: string;
  [key: string]: unknown;
}

interface ManifestFile {
  symbols?: ManifestSymbolRecord[];
}

function getManifestSymbols(
  manifest: ManifestFile | null | undefined,
  filePath: string,
): ManifestSymbolRecord[] {
  // An empty document parses to undefined and a `~` document to null.
  if (!Array.isArray(manifest?.symbols)) {
    throw new ManifestError("No symbols array found in manifest", filePath);
  }

  return manifest.symbols;
}

function extractRelationships(
  id: string,
  symbol: ManifestSymbolRecord,
  filePath: string,
): ExtractedRelationship[] {
  const relationships: ExtractedRelationship[] = [];

  if (Array.isArray(symbol.links)) {
    for (const link of symbol.links) {
      if (typeof link === "string") {
        relationships.push({
          type: "implements",
          from: id,
          to: link,
        });
      } else if (link) {
        // Any other truthy value is read as a typed link; a primitive has no
        // string type or target and is skipped below.
        const typedLink = link as { type?: unknown; target?: unknown };
        if (
          typeof typedLink.type === "string" &&
          typeof typedLink.target === "string"
        ) {
          validateRelationshipType(typedLink.type, filePath);
          validateRelationshipDirection(
            typedLink.type,
            id,
            typedLink.target,
            filePath,
          );
          relationships.push({
            type: typedLink.type,
            from: id,
            to: typedLink.target,
          });
        }
      }
    }
  }

  if (Array.isArray(symbol.relationships)) {
    for (const rel of symbol.relationships) {
      if (
        rel &&
        typeof rel.type === "string" &&
        typeof rel.target === "string"
      ) {
        validateRelationshipType(rel.type, filePath);
        validateRelationshipDirection(rel.type, id, rel.target, filePath);
        relationships.push({
          type: rel.type,
          from: id,
          to: rel.target,
        });
      }
    }
  }

  return relationships;
}

function extractFromParsedManifest(
  manifest: ManifestFile | null | undefined,
  filePath: string,
): ExtractionResult[] {
  return extractManifestSymbolRecords(
    getManifestSymbols(manifest, filePath),
    filePath,
  );
}

/**
 * Convert overlay-merged manifest symbol records into extraction results.
 * Exported so mutation flows can re-extract one canonical entity from the
 * authored manifest plus generated coordinate artifact before committing.
 */
export function extractManifestSymbolRecords(
  manifestSymbols: ManifestSymbolRecord[],
  filePath: string,
): ExtractionResult[] {
  return manifestSymbols.map((symbol) => {
    if (!symbol.title) {
      throw new ManifestError("Missing required field: title", filePath);
    }

    const id = symbol.id || generateId(filePath, symbol.title);
    let origin: EntityOrigin | undefined;
    if (symbol.origin !== undefined) {
      const normalized = normalizeEntityOrigin(symbol.origin);
      if ("error" in normalized) {
        throw new ManifestError(
          `Invalid origin for symbol ${id}: ${normalized.error}`,
          filePath,
        );
      }
      origin = normalized.origin;
    }
    const entity: ExtractedEntity = {
      id,
      type: "symbol",
      title: symbol.title,
      status: symbol.status || "active",
      created_at: symbol.created_at || new Date().toISOString(),
      updated_at: symbol.updated_at || new Date().toISOString(),
      source: filePath,
      ...(symbol.tags !== undefined ? { tags: symbol.tags } : {}),
      ...(symbol.owner !== undefined ? { owner: symbol.owner } : {}),
      ...(symbol.priority !== undefined ? { priority: symbol.priority } : {}),
      ...(symbol.severity !== undefined ? { severity: symbol.severity } : {}),
      ...(symbol.text_ref !== undefined ? { text_ref: symbol.text_ref } : {}),
      ...(symbol.granularity_reason !== undefined
        ? { granularity_reason: symbol.granularity_reason }
        : {}),
      ...(origin !== undefined ? { origin } : {}),
      ...(typeof symbol.symbol_kind === "string"
        ? { symbol_kind: symbol.symbol_kind }
        : {}),
      ...(typeof symbol.symbol_role === "string"
        ? { symbol_role: symbol.symbol_role }
        : {}),
      ...(typeof symbol.sourceLine === "number"
        ? { sourceLine: symbol.sourceLine }
        : {}),
      ...(typeof symbol.sourceColumn === "number"
        ? { sourceColumn: symbol.sourceColumn }
        : {}),
      ...(typeof symbol.sourceEndLine === "number"
        ? { sourceEndLine: symbol.sourceEndLine }
        : {}),
      ...(typeof symbol.sourceEndColumn === "number"
        ? { sourceEndColumn: symbol.sourceEndColumn }
        : {}),
    };
    const sourceFile = symbol.sourceFile ?? symbol.source;

    return {
      entity,
      relationships: extractRelationships(id, symbol, filePath),
      ...(sourceFile !== undefined ? { sourceFile } : {}),
    };
  });
}

function cloneManifestSymbols(
  manifest: ManifestFile | null | undefined,
  filePath: string,
): ManifestSymbolRecord[] {
  return getManifestSymbols(manifest, filePath).map((symbol) => ({
    ...symbol,
  }));
}

/**
 * Parse a manifest document and run `extract` on it. Every failure surfaces
 * as a ManifestError; the YAML parser and the extractors only throw Error instances.
 */
function withParsedManifest<T>(
  content: string,
  filePath: string,
  extract: (manifest: ManifestFile | null | undefined) => T,
): T {
  try {
    return extract(parseYAML(content) as ManifestFile | null | undefined);
  } catch (error) {
    if (error instanceof ManifestError) {
      throw error;
    }
    throw new ManifestError(
      `Failed to parse manifest: ${(error as Error).message}`,
      filePath,
    );
  }
}

export function extractFromManifestString(
  content: string,
  filePath: string,
): ExtractionResult[] {
  return withParsedManifest(content, filePath, (manifest) =>
    extractFromParsedManifest(manifest, filePath),
  );
}

export function extractManifestSymbolRecordsString(
  content: string,
  filePath: string,
): ManifestSymbolRecord[] {
  return withParsedManifest(content, filePath, (manifest) =>
    cloneManifestSymbols(manifest, filePath),
  );
}

export function extractFromManifest(filePath: string): ExtractionResult[] {
  return extractManifestSymbolRecords(
    readManifestWithCoordinateOverlay(filePath),
    filePath,
  );
}

function resolveCoordinatesPath(
  manifestPath: string,
  coordinatesPath?: string,
): string {
  if (coordinatesPath) {
    return coordinatesPath;
  }

  return path.join(
    path.dirname(manifestPath),
    path.basename(DEFAULT_COORDINATES_PATH),
  );
}

function readCoordinateArtifactFromFile(
  coordinatesPath: string,
): ParsedCoordinateArtifact | null {
  if (!existsSync(coordinatesPath)) {
    return null;
  }

  let content: string;
  try {
    content = readFileSync(coordinatesPath).toString();
  } catch (error) {
    // readFileSync only throws Error instances (a directory, a permission).
    throw new ManifestError(
      `Failed to parse coordinate artifact: ${(error as Error).message}`,
      coordinatesPath,
      "coordinate-artifact",
    );
  }
  // parseCoordinateArtifact reports every failure as an invalid result.
  const parsed = parseCoordinateArtifact(content);
  if (parsed.status === "invalid") {
    throw new ManifestError(
      parsed.reason,
      coordinatesPath,
      "coordinate-artifact",
    );
  }
  return parsed;
}

/** Resolve workspace-relative source files used to validate bound coordinates. */
function sourceTextResolver(
  manifestPath: string,
): (sourceFile: string) => string | null {
  const bases = [
    process.cwd(),
    path.resolve(path.dirname(path.dirname(manifestPath))),
  ];
  return (sourceFile: string) => {
    for (const base of bases) {
      // A path outside the base resolves to null, which readFileSync rejects
      // like a missing file: either way the next base is tried.
      const absolute = resolveWorkspaceSourceAbsolute(base, sourceFile);
      try {
        return readFileSync(absolute as string, "utf8");
      } catch {
        // Try the next resolution base.
      }
    }
    return null;
  };
}

export function readManifestWithCoordinateOverlay(
  manifestPath: string,
  coordinatesPath?: string,
): ManifestSymbolRecord[] {
  const manifestContent = readFileSync(manifestPath).toString();
  const manifestRecords = extractManifestSymbolRecordsString(
    manifestContent,
    manifestPath,
  );
  const coordinateArtifact = readCoordinateArtifactFromFile(
    resolveCoordinatesPath(manifestPath, coordinatesPath),
  );

  return mergeCoordinatesWithManifest(manifestRecords, coordinateArtifact, {
    resolveSourceText: sourceTextResolver(manifestPath),
  });
}

export interface ReceiptCodeScopeEntry {
  readonly symbolId: string;
  readonly sourceHash: string;
}

/**
 * Resolve the code scope of a receipt binding: for each scoped symbol, the
 * content hash of its current source file. A receipt's binding covers these,
 * so editing code a test depends on stales only that test's receipts
 * (per-contract binding mode). Hashes come from the live file, not the
 * coordinate artifact: an edit must stale the receipt whether or not
 * coordinates were refreshed. A scoped symbol whose file is gone hashes as
 * "missing", so deleting it stales the receipt too; symbols without a
 * source file cannot be hashed and are left out.
 */
// Scope reads run once per proof-bearing test and a campaign touches
// dozens-to-hundreds of tests, so the manifest's symbol -> source mapping is
// memoized per manifest state and file hashes per file state (mtime + size).
const scopeSourceFileCache = new Map<
  string,
  { stamp: string; sourceFiles: ReadonlyMap<unknown, string> }
>();
const scopeFileHashCache = new Map<string, { stamp: string; hash: string }>();

function fileStamp(filePath: string): string | null {
  try {
    const stats = statSync(filePath);
    return `${stats.mtimeMs}:${stats.size}`;
  } catch {
    return null;
  }
}

/**
 * Each record id's source file. Records are keyed by their raw id: a
 * non-string id can never equal a requested symbol id.
 */
function scopeSourceFiles(manifestPath: string): ReadonlyMap<unknown, string> {
  const stamp = fileStamp(manifestPath) ?? "missing";
  const hit = scopeSourceFileCache.get(manifestPath);
  if (hit && hit.stamp === stamp) return hit.sourceFiles;
  const sourceFiles = new Map<unknown, string>();
  if (stamp !== "missing") {
    const records = extractManifestSymbolRecordsString(
      readFileSync(manifestPath).toString(),
      manifestPath,
    );
    for (const record of records) {
      const sourceFile =
        typeof record.sourceFile === "string" && record.sourceFile !== ""
          ? record.sourceFile
          : typeof record.source === "string" && record.source !== ""
            ? record.source
            : undefined;
      if (sourceFile !== undefined) sourceFiles.set(record.id, sourceFile);
    }
  }
  scopeSourceFileCache.set(manifestPath, { stamp, sourceFiles });
  return sourceFiles;
}

function scopeFileHash(absolutePath: string): string {
  const stamp = fileStamp(absolutePath);
  if (stamp === null) return "missing";
  const hit = scopeFileHashCache.get(absolutePath);
  if (hit && hit.stamp === stamp) return hit.hash;
  const hash = createHash("sha256")
    .update(readFileSync(absolutePath))
    .digest("hex");
  scopeFileHashCache.set(absolutePath, { stamp, hash });
  return hash;
}

/**
 * Scope hash of a symbol whose recorded source file lies outside the
 * repository. Only repository content can be compared between a CI checkout
 * and a developer machine, so such a file is never read.
 */
export const OUTSIDE_WORKSPACE_SCOPE_HASH = "outside-workspace";

export function resolveBoundSymbolScope(
  manifestPath: string,
  symbolIds: readonly string[],
): ReceiptCodeScopeEntry[] {
  const wanted = [...new Set(symbolIds)];
  const sourceFiles = scopeSourceFiles(manifestPath);
  // The manifest lives at <workspace>/.kb/symbols.yaml; source files are
  // workspace-relative. Every recorded path is normalized to its
  // repo-relative form first, so `./a.ts`, `a\b.ts` and an absolute path
  // inside this checkout hash the same file wherever the checkout lives.
  const workspaceRoot = path.dirname(path.dirname(path.resolve(manifestPath)));
  const scope: ReceiptCodeScopeEntry[] = [];
  for (const symbolId of wanted) {
    const sourceFile = sourceFiles.get(symbolId);
    if (sourceFile === undefined) continue;
    const relative = normalizeRepoRelativePath(workspaceRoot, sourceFile);
    scope.push({
      symbolId,
      sourceHash:
        relative === null
          ? OUTSIDE_WORKSPACE_SCOPE_HASH
          : scopeFileHash(path.join(workspaceRoot, relative)),
    });
  }
  scope.sort((left, right) => left.symbolId.localeCompare(right.symbolId));
  return scope;
}

function generateId(filePath: string, title: string): string {
  const hash = createHash("sha256");
  hash.update(`${filePath}:${title}`);
  return hash.digest("hex").substring(0, 16);
}
