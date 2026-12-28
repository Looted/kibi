import { existsSync } from "node:fs";
import * as path from "node:path";
import { extractFromManifest } from "../../extractors/manifest.js";
import type { ExtractionResult } from "../../extractors/markdown.js";
import { convertRecordToRelationship } from "../../extractors/relationships.js";
import { readAllShards } from "../../relationships/shards.js";
import { createManifestLookupSentinelKey } from "../../traceability/symbol-extract.js";
import type { ManifestLookup } from "../../traceability/symbol-extract.js";
import { CANONICAL_ENTITY_PATHS } from "../../utils/kb-paths.js";
import { isTraceabilityRelationshipType } from "../symbol-granularity.js";
import { normalizeSourceFile } from "./source-changes.js";
import type { TraceabilityRelationship } from "./types.js";

function toTraceabilityRelationships(
  relationships: ExtractionResult["relationships"],
): TraceabilityRelationship[] {
  return relationships
    .filter((relationship) => isTraceabilityRelationshipType(relationship.type))
    .map((relationship) => ({ type: relationship.type, to: relationship.to }));
}

export function readImpactManifestResults(
  workspaceRoot: string,
): readonly ExtractionResult[] {
  const symbolsPath = CANONICAL_ENTITY_PATHS.symbols;

  // path.resolve keeps an absolute manifest path as it is.
  const absolutePath = path.resolve(workspaceRoot, symbolsPath);
  if (!existsSync(absolutePath)) return [];

  const results: ExtractionResult[] = extractFromManifest(absolutePath).map(
    (result) => ({
      entity: {
        ...result.entity,
        source: normalizeSourceFile(workspaceRoot, result.entity.source),
      },
      relationships: [...result.relationships],
      ...(result.sourceFile !== undefined
        ? { sourceFile: normalizeSourceFile(workspaceRoot, result.sourceFile) }
        : {}),
    }),
  );
  const byId = new Map(results.map((result) => [result.entity.id, result]));
  for (const record of readAllShards(path.join(workspaceRoot, ".kb"))) {
    const owner = byId.get(record.from);
    if (owner === undefined) continue;
    const relation = convertRecordToRelationship(record);
    if (
      !owner.relationships.some(
        (known) => known.type === relation.type && known.to === relation.to,
      )
    )
      owner.relationships.push(relation);
  }
  return results;
}

export function createImpactManifestLookup(
  manifestResults: readonly ExtractionResult[],
): ManifestLookup {
  const manifestLookup: ManifestLookup = new Map();
  manifestLookup.set(createManifestLookupSentinelKey(".kb/symbols.yaml"), {
    id: "__captured_manifest__",
    relationships: [],
  });
  const ambiguous = new Set<string>();

  for (const result of manifestResults) {
    const sourceFile = result.sourceFile ?? result.entity.source;
    const key = `${sourceFile}:${result.entity.title}`;
    if (ambiguous.has(key)) continue;
    if (manifestLookup.has(key)) {
      manifestLookup.delete(key);
      ambiguous.add(key);
      continue;
    }
    manifestLookup.set(key, {
      id: result.entity.id,
      relationships: toTraceabilityRelationships(result.relationships),
    });
  }

  return manifestLookup;
}
