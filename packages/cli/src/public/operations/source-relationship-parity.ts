import { execFileSync } from "node:child_process";
import path from "node:path";
import { toCacheKey } from "../../commands/sync/cache.js";
import { discoverSourceFiles } from "../../commands/sync/discovery.js";
import { processExtractions } from "../../commands/sync/extraction.js";
import type { SourceQuarantine } from "../../commands/sync/quarantine.js";
import { extractionQuarantine } from "../../commands/sync/quarantine.js";
import { findUntrackedDocumentMatches } from "../../commands/sync/untracked-targets.js";
import type {
  ExtractedRelationship,
  ExtractionResult,
} from "../../extractors/markdown.js";
import { RELATIONSHIP_TYPES } from "../../operations/mutation/relationships.js";
import { parseListOfLists, parsePrologValue } from "../../prolog/codec.js";
import { readAllShards } from "../../relationships/shards.js";
import type { Violation } from "../check-types.js";
import type { PrologPort } from "./runtime-types.js";
import {
  isGitWorkspace,
  quarantinedEntityIds,
  recordedQuarantine,
} from "./source-quarantine.js";

export type RelationshipParityRecord = Readonly<{
  type: string;
  from: string;
  to: string;
  source?: string;
  ownership?: "authored" | "runtime";
}>;

function relationshipKey(
  relationship: Pick<RelationshipParityRecord, "type" | "from" | "to">,
): string {
  return `${relationship.type}\u0000${relationship.from}\u0000${relationship.to}`;
}

function relationshipLabel(relationship: RelationshipParityRecord): string {
  return `${relationship.type} ${relationship.from}->${relationship.to}`;
}

export function compareRelationshipParity(
  authored: readonly RelationshipParityRecord[],
  compiled: readonly RelationshipParityRecord[],
): Violation[] {
  const authoredByKey = new Map<string, RelationshipParityRecord>();
  const compiledByKey = new Map<string, RelationshipParityRecord>();
  for (const relationship of authored) {
    authoredByKey.set(relationshipKey(relationship), relationship);
  }
  for (const relationship of compiled) {
    compiledByKey.set(relationshipKey(relationship), relationship);
  }

  const violations: Violation[] = [];
  for (const [key, relationship] of authoredByKey) {
    if (compiledByKey.has(key)) continue;
    violations.push({
      rule: "source-relationship-parity",
      entityId: relationship.from,
      description: `Authored relationship is missing from the compiled KB: ${relationshipLabel(relationship)}`,
      suggestion:
        "Run kibi sync after resolving semantic/source errors; do not delete authored links merely to make the compiled snapshot pass.",
      ...(relationship.source !== undefined
        ? { source: relationship.source }
        : {}),
      evidence: {
        direction: "authored_to_compiled",
        relationship: {
          type: relationship.type,
          from: relationship.from,
          to: relationship.to,
        },
      },
    });
  }
  for (const [key, relationship] of compiledByKey) {
    if (authoredByKey.has(key)) continue;
    if (relationship.ownership === "runtime") continue;
    violations.push({
      rule: "source-relationship-parity",
      entityId: relationship.from,
      description: `Compiled relationship has no authored Markdown or relationship-shard source: ${relationshipLabel(relationship)}`,
      suggestion:
        "Restore the canonical authored relationship through kb_upsert, or remove the stale compiled edge through kb_delete after dependency review.",
      evidence: {
        direction: "compiled_to_authored",
        relationship: {
          type: relationship.type,
          from: relationship.from,
          to: relationship.to,
        },
      },
    });
  }
  return violations.sort((left, right) =>
    `${left.entityId}\u0000${left.description}`.localeCompare(
      `${right.entityId}\u0000${right.description}`,
    ),
  );
}

async function compiledRelationships(
  prolog: PrologPort,
): Promise<RelationshipParityRecord[]> {
  const relationships: RelationshipParityRecord[] = [];
  for (const type of RELATIONSHIP_TYPES) {
    const result = await prolog.query(
      `findall([From,To,Source], (kb_relationship(${type}, From, To), (kb_entity(From, _, Props), memberchk(source=RawSource, Props) -> normalize_term_atom(RawSource, Source) ; Source='')), Rows)`,
    );
    if (!result.success) {
      throw new Error(
        `Unable to inspect compiled ${type} relationships: ${result.error ?? "query failed"}`,
      );
    }
    relationships.push(
      // A missing binding reads as no rows.
      ...parseCompiledRelationshipRows(type, String(result.bindings.Rows)),
    );
  }
  return relationships;
}

export function parseCompiledRelationshipRows(
  type: string,
  rows: string,
): RelationshipParityRecord[] {
  return parseListOfLists(rows).flatMap(([rawFrom, rawTo, rawSource]) => {
    // A parsed row always has a first column.
    const from = String(parsePrologValue(rawFrom as string));
    const to = String(parsePrologValue(rawTo ?? ""));
    const source = String(parsePrologValue(rawSource ?? ""));
    if (!from || !to) return [];
    return [
      {
        type,
        from,
        to,
        ...(source ? { source } : {}),
        ownership:
          source && /^[a-z][a-z0-9+.-]*:\/\//i.test(source)
            ? "runtime"
            : "authored",
      },
    ];
  });
}

function authoredRelationship(
  relationship: ExtractedRelationship,
  source: string,
): RelationshipParityRecord {
  return {
    ...relationship,
    source: source.replaceAll("\\", "/"),
  };
}

/**
 * The repair that works for a source-discovery failure: a receipt path that
 * escapes the workspace, the one discovery refusal that quarantines nothing.
 */
function sourceDiscoverySuggestion(): string {
  return "Repair the authored sources named in the message (restore or rewrite the entity with kb_upsert, or run 'kibi branch recover --apply' for sources removed on purpose), then rerun kb_check; do not ignore missing authored inputs.";
}

export async function collectSourceRelationshipParityViolations(
  workspaceRoot: string,
  prolog: PrologPort,
): Promise<Violation[]> {
  if (!isGitWorkspace(workspaceRoot)) return [];
  // Sources sync quarantines (a pending file that drifted or is gone, a file
  // that fails extraction, a requirement whose inventory fails) are reported
  // by source-quarantined; parity judges the sources that compile.
  const quarantined: SourceQuarantine[] = [];
  let discovery: Awaited<ReturnType<typeof discoverSourceFiles>>;
  try {
    discovery = await discoverSourceFiles(workspaceRoot, {
      trackedOnly: true,
      consumeTrackedPendingReceipts: false,
      quarantined,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return [
      {
        rule: "source-relationship-parity",
        entityId: "source-discovery",
        description: `Authored relationship parity could not establish a complete source view: ${message}`,
        suggestion: sourceDiscoverySuggestion(),
        evidence: {
          direction: "source_discovery",
          message,
        },
      },
    ];
  }
  const extraction = await processExtractions(
    discovery.markdownFiles,
    discovery.manifestFiles,
    true,
    workspaceRoot,
  );
  for (const { file, message } of extraction.errors) {
    quarantined.push(
      extractionQuarantine(toCacheKey(workspaceRoot, file), message, undefined),
    );
  }
  // A relationship with an endpoint in a quarantined source is blocked by
  // that quarantine, not a parity gap of its own.
  const quarantinedIds = quarantinedEntityIds(
    workspaceRoot,
    quarantined.concat(recordedQuarantine(workspaceRoot)),
  );
  const outsideQuarantine = (relationship: RelationshipParityRecord): boolean =>
    !quarantinedIds.has(relationship.from) &&
    !quarantinedIds.has(relationship.to);

  const duplicates = duplicateEntityViolations(
    workspaceRoot,
    extraction.results,
  );
  if (duplicates.length > 0) return duplicates;

  const authored: RelationshipParityRecord[] = extraction.results.flatMap(
    ({ entity, relationships }) =>
      relationships.map((relationship) =>
        authoredRelationship(relationship, entity.source),
      ),
  );
  for (const relationship of readAllShards(path.join(workspaceRoot, ".kb"))) {
    authored.push({
      type: relationship.type,
      from: relationship.from,
      to: relationship.to,
      source: ".kb/relationships",
    });
  }

  return explainUntrackedEndpoints(
    workspaceRoot,
    compareRelationshipParity(
      authored.filter(outsideQuarantine),
      (await compiledRelationships(prolog)).filter(outsideQuarantine),
    ),
  );
}

/**
 * Two authored declarations of one entity id compile into one store entity,
 * so the store-backed rules cannot see the second copy, while the staged gate
 * refuses every commit over it. One blocking finding per id names each
 * declaration and the fix.
 */
export function duplicateEntityViolations(
  workspaceRoot: string,
  results: readonly ExtractionResult[],
): Violation[] {
  const byId = new Map<string, ExtractionResult[]>();
  for (const result of results) {
    const declarations = byId.get(result.entity.id);
    if (declarations) declarations.push(result);
    else byId.set(result.entity.id, [result]);
  }
  return [...byId].flatMap(([id, declarations]) => {
    if (declarations.length < 2) return [];
    // Ordered by file, and within a file as written, whatever order
    // discovery listed the files in.
    const listed = declarations.map(({ entity, sourceFile }) => ({
      source: path
        .relative(workspaceRoot, path.resolve(workspaceRoot, entity.source))
        .replaceAll(path.sep, "/"),
      title: entity.title,
      status: entity.status,
      ...(sourceFile !== undefined ? { sourceFile } : {}),
    }));
    const sources = [...new Set(listed.map(({ source }) => source))].sort();
    const shown = sources.flatMap((source) =>
      listed.filter((declaration) => declaration.source === source),
    );
    return [
      {
        rule: "source-relationship-parity",
        entityId: id,
        source: sources.join(", "),
        description: `${id} is declared ${declarations.length} times (${shown.map(({ source, title }) => `'${title}' in ${source}`).join("; ")}), so the KB keeps only one of the declarations and the staged gate refuses every commit until one remains`,
        suggestion: `Keep one declaration of ${id} that carries the fields and links of every copy. When the copies differ only in their links, a kb_upsert of ${id} with its title and status merges them into one record. Otherwise edit ${sources.join(" and ")} by hand, then run kibi sync and rerun kb_check. Copies like these usually come from a merge without the Kibi merge driver; kibi doctor reports how to set it up.`,
        evidence: {
          direction: "duplicate_entity",
          declarations: shown,
        },
      },
    ];
  });
}

/**
 * An authored relationship is missing from the compiled KB most often
 * because an endpoint is declared in a file sync cannot see: one Git does not
 * track and no pending-source receipt covers (for example a `.kb/symbols.yaml`
 * that `kibi init` created and kb_upsert appended to before receipts covered
 * existing untracked files). Name that file and the fix.
 */
function explainUntrackedEndpoints(
  workspaceRoot: string,
  violations: Violation[],
): Violation[] {
  const endpoints = new Set<string>();
  for (const violation of violations) {
    const relationship = authoredToCompiledRelationship(violation);
    if (relationship === null) continue;
    endpoints.add(relationship.from);
    endpoints.add(relationship.to);
  }
  // No endpoint, or no untracked file, leaves every violation as it is.
  const untracked = findUntrackedDocumentMatches(workspaceRoot, [...endpoints]);
  return violations.map((violation) => {
    const relationship = authoredToCompiledRelationship(violation);
    if (relationship === null) return violation;
    const sources = [relationship.from, relationship.to].flatMap((id) => {
      const file = untracked.get(id);
      return file === undefined ? [] : [{ entityId: id, file }];
    });
    if (sources.length === 0) return violation;
    const files = [...new Set(sources.map((source) => source.file))];
    return {
      ...violation,
      suggestion: `${sources.map((source) => source.entityId).join(" and ")} ${sources.length === 1 ? "is" : "are"} declared in ${files.join(", ")}, which Git does not track and no pending-source receipt covers, so sync never compiles it. Run 'git add ${files.join(" ")}' (staging is enough) or rewrite the entity with kb_upsert, then run kibi sync and rerun kb_check.`,
      evidence: {
        ...(violation.evidence ?? {}),
        untrackedSources: sources,
      },
    };
  });
}

function authoredToCompiledRelationship(
  violation: Violation,
): { from: string; to: string } | null {
  // Every parity violation carries its direction and, between entities, the
  // relationship.
  const evidence = violation.evidence as {
    direction: unknown;
    relationship: { from: string; to: string };
  };
  return evidence.direction === "authored_to_compiled"
    ? evidence.relationship
    : null;
}
