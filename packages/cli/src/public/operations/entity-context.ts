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

import path from "node:path";
import { parseYaml as loadYaml } from "../../utils/yaml-frontmatter.js";
import {
  CONTEXT_MISSING_TAG,
  CONTEXT_REQUIRED_TYPES,
  RESERVED_TAG_HINT,
  assessContext,
  contextFinding,
  isContextAcknowledged,
} from "../../entity-body-context.js";
import {
  inferTypeFromPath,
  legacyRequirementSemanticText,
} from "../../extractors/markdown.js";
import { requirementSemanticText } from "../../extractors/markdown.js";
import {
  listLaneMarkdownFiles,
  readText,
  sliceFrontmatter,
} from "../../operations/migration/kb-sources.js";
import { readAllShards } from "../../relationships/shards.js";
import { readKbManifest } from "../../utils/kb-manifest.js";
import type { Violation } from "../../utils/rule-registry.js";
import type { AuthoredKbSnapshot } from "./authored-kb-snapshot.js";

/** A current entity must carry body context (blocking). */
export const ENTITY_CONTEXT_MISSING_RULE = "entity-context-missing";
/** How many legacy entities carry the review:context-missing tag (advisory). */
export const ENTITY_CONTEXT_ACKNOWLEDGED_RULE = "entity-context-acknowledged";

export const ENTITY_CONTEXT_RULES = [
  ENTITY_CONTEXT_MISSING_RULE,
  ENTITY_CONTEXT_ACKNOWLEDGED_RULE,
] as const;

/** Statuses of entities that are no longer current. */
const RETIRED_STATUSES = new Set([
  "deprecated",
  "superseded",
  "archived",
  "removed",
  "retired",
]);

/** One authored entity document, front matter and body kept apart. */
export type AuthoredEntity = Readonly<{
  id: string;
  type: string;
  path: string;
  data: Readonly<Record<string, unknown>>;
  body: string;
}>;

/**
 * Split an authored Markdown document into its front matter record and its
 * body. Returns null when the front matter is absent or does not parse.
 */
export function readAuthoredEntity(
  content: string,
  relativePath: string,
): AuthoredEntity | null {
  const slice = sliceFrontmatter(content);
  if (slice === null) return null;
  const { text, suffix } = slice;
  let data: unknown;
  try {
    data = loadYaml(text);
  } catch {
    // Front matter that does not parse is no record, as below.
  }
  if (data === null || typeof data !== "object" || Array.isArray(data)) {
    return null;
  }
  const record = data as Record<string, unknown>;
  const type =
    typeof record.type === "string"
      ? record.type
      : (inferTypeFromPath(relativePath) ?? "");
  const id =
    typeof record.id === "string" && record.id.trim() !== ""
      ? record.id.trim()
      : path.basename(relativePath, ".md");
  return {
    id,
    type,
    path: relativePath,
    data: record,
    // Everything after the closing `---` line.
    body: suffix.split("\n").slice(1).join("\n"),
  };
}

/**
 * The checked meaning a requirement's context is compared against. A
 * `semantic_text` that schema 8 pinned from the old derivation (statement plus
 * context sections) is the body's derivation, not a statement of its own, so
 * it is replaced by the statement-only derivation; an authored value stands.
 */
export function contextStatementOf(entity: AuthoredEntity): string | undefined {
  if (entity.type !== "req") return undefined;
  const pinned = entity.data.semantic_text;
  if (
    typeof pinned === "string" &&
    pinned.trim() !== "" &&
    pinned.trim() !== legacyRequirementSemanticText(entity.body)
  ) {
    return pinned;
  }
  return requirementSemanticText(entity.body);
}

/** The entity fields the context rules read, with the derived meaning. */
export function contextEntityOf(entity: AuthoredEntity): {
  title: unknown;
  semantic_text: unknown;
  fact_kind: unknown;
  tags: unknown;
} {
  return {
    title: entity.data.title,
    semantic_text: contextStatementOf(entity),
    fact_kind: entity.data.fact_kind,
    tags: entity.data.tags,
  };
}

/** Whether an authored status marks an entity as no longer current. */
export function isRetiredAuthoredStatus(status: unknown): boolean {
  // A status that is not text is never a retired one.
  return RETIRED_STATUSES.has(status as string);
}

/** Whether an authored entity is current: not retired, not superseded. */
export function isCurrentAuthoredEntity(
  entity: AuthoredEntity,
  superseded: ReadonlySet<string>,
): boolean {
  const status = entity.data.status;
  return !isRetiredAuthoredStatus(status) && !superseded.has(entity.id);
}

const CONTEXT_LANES = [
  "requirements",
  "scenarios",
  "tests",
  "adr",
  "facts",
] as const;

/** Every authored entity of a type the context rules apply to. */
export function listContextAuthoredEntities(
  workspaceRoot: string,
): AuthoredEntity[] {
  const entities: AuthoredEntity[] = [];
  for (const file of listLaneMarkdownFiles(workspaceRoot, CONTEXT_LANES)) {
    const content = readText(file.absolutePath);
    if (content === null) continue;
    const entity = readAuthoredEntity(content, file.relativePath);
    if (
      entity !== null &&
      (CONTEXT_REQUIRED_TYPES as readonly string[]).includes(entity.type)
    ) {
      entities.push(entity);
    }
  }
  return entities;
}

/**
 * Ids some other entity supersedes, read from authored `links` and the
 * relationship shards so the check and the migration agree before a sync.
 */
export function authoredSupersededIds(
  workspaceRoot: string,
  entities: readonly AuthoredEntity[],
): Set<string> {
  const superseded = new Set<string>();
  for (const entity of entities) {
    const links = entity.data.links;
    if (!Array.isArray(links)) continue;
    for (const link of links) {
      // A link that is not an object has no type.
      const edge = link as { type?: unknown; target?: unknown } | null;
      if (edge?.type === "supersedes" && typeof edge.target === "string") {
        superseded.add(edge.target);
      }
    }
  }
  try {
    for (const relationship of readAllShards(path.join(workspaceRoot, ".kb"))) {
      if (relationship.type === "supersedes") superseded.add(relationship.to);
    }
  } catch {
    // Malformed shards fail sync with their own diagnostic.
  }
  return superseded;
}

/**
 * Evaluate the context rules over authored entities. Entities tagged
 * review:context-missing are acknowledged legacy: they never violate, and one
 * advisory finding counts them.
 */
export function evaluateEntityContext(
  entities: readonly AuthoredEntity[],
  superseded: ReadonlySet<string>,
  rules: ReadonlySet<string> = new Set(ENTITY_CONTEXT_RULES),
  acknowledgedIds: ReadonlySet<string> = new Set(),
): Violation[] {
  const findings: Violation[] = [];
  const acknowledged: { id: string; type: string }[] = [];
  const current = entities
    .filter((entity) => isCurrentAuthoredEntity(entity, superseded))
    .sort((left, right) => left.id.localeCompare(right.id));
  for (const entity of current) {
    const view = contextEntityOf(entity);
    const assessment = assessContext(entity.type, entity.body, view);
    if (assessment.ok) continue;
    if (acknowledgedIds.has(entity.id)) {
      acknowledged.push({ id: entity.id, type: entity.type });
      continue;
    }
    if (!rules.has(ENTITY_CONTEXT_MISSING_RULE)) continue;
    // The assessment just failed, so there is always a finding.
    const finding = contextFinding(
      entity.type,
      entity.id,
      entity.body,
      view,
    ) as NonNullable<ReturnType<typeof contextFinding>>;
    const selfTagged = isContextAcknowledged(view.tags);
    findings.push({
      rule: ENTITY_CONTEXT_MISSING_RULE,
      entityId: entity.id,
      description: selfTagged
        ? `${finding.description}; ${CONTEXT_MISSING_TAG} is not honored here because the schema 8 migration did not acknowledge this entity`
        : finding.description,
      suggestion: selfTagged ? RESERVED_TAG_HINT : finding.suggestion,
      source: entity.path,
      evidence: {
        type: entity.type,
        reason: finding.reason,
        contextWords: finding.words,
      },
    });
  }
  if (rules.has(ENTITY_CONTEXT_ACKNOWLEDGED_RULE) && acknowledged.length > 0) {
    const byType: Record<string, number> = {};
    for (const row of acknowledged) {
      byType[row.type] = (byType[row.type] ?? 0) + 1;
    }
    findings.push({
      rule: ENTITY_CONTEXT_ACKNOWLEDGED_RULE,
      entityId: "workspace",
      description: `${acknowledged.length} current entit${acknowledged.length === 1 ? "y is" : "ies are"} tagged review:context-missing and still lack body context (${Object.entries(
        byType,
      )
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([type, count]) => `${count} ${type}`)
        .join(", ")})`,
      suggestion:
        "Ask the person who knows why each entity exists and record the answer in its body; never invent a reason",
      evidence: { total: acknowledged.length, byType },
    });
  }
  return findings;
}

/** Read the authored entities once and evaluate the selected rules. */
export function collectEntityContextViolations(
  rules: ReadonlySet<string>,
  workspaceRoot: string,
  snapshot?: AuthoredKbSnapshot,
): Violation[] {
  if (!ENTITY_CONTEXT_RULES.some((rule) => rules.has(rule))) return [];
  const entities = snapshot
    ? snapshot.contextEntities()
    : listContextAuthoredEntities(workspaceRoot);
  const superseded = snapshot
    ? snapshot.contextSupersededIds()
    : authoredSupersededIds(workspaceRoot, entities);
  const manifest = snapshot
    ? snapshot.manifest()
    : readKbManifest(workspaceRoot);
  return evaluateEntityContext(
    entities,
    superseded,
    rules,
    new Set(manifest?.contextAcknowledged),
  );
}
