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

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { carriesFirmness } from "../../decision-firmness.js";
import { CONTEXT_REQUIRED_TYPES } from "../../entity-body-context.js";
import { extractFromManifest } from "../../extractors/manifest.js";
import type { ExtractionResult } from "../../extractors/markdown.js";
import {
  listLaneMarkdownFiles,
  readText,
} from "../../operations/migration/kb-sources.js";
import { readAllShards } from "../../relationships/shards.js";
import { type KbManifest, readKbManifest } from "../../utils/kb-manifest.js";
import { type AuthoredEntity, readAuthoredEntity } from "./entity-context.js";

export type ShardRelationshipEntry = ReturnType<typeof readAllShards>[number];

export type AuthoredKbLane =
  | "requirements"
  | "scenarios"
  | "tests"
  | "adr"
  | "facts";

const CONTEXT_LANES: readonly AuthoredKbLane[] = [
  "requirements",
  "scenarios",
  "tests",
  "adr",
  "facts",
];
const DECISION_LANES: readonly AuthoredKbLane[] = ["requirements", "adr"];
const QUANTITY_LANES: readonly AuthoredKbLane[] = [
  "facts",
  "requirements",
  "tests",
];

/**
 * Call-scoped, read-once view over authored `.kb/` Markdown lanes, relationship
 * shards, `.kb/manifest.json`, and `.kb/symbols.yaml` so concurrent `kb_check`
 * rules do not re-walk and re-parse the same files multiple times.
 */
export interface AuthoredKbSnapshot {
  readonly workspaceRoot: string;
  manifest(): KbManifest | null;
  laneEntities(lanes: readonly AuthoredKbLane[]): AuthoredEntity[];
  contextEntities(): readonly AuthoredEntity[];
  contextSupersededIds(): ReadonlySet<string>;
  decisionEntities(): readonly AuthoredEntity[];
  requirementEntities(): readonly AuthoredEntity[];
  quantityLaneEntities(): readonly AuthoredEntity[];
  shardRelationships(): readonly ShardRelationshipEntry[];
  supersededIdsFor(entities: readonly AuthoredEntity[]): Set<string>;
  manifestSymbolExtractions(): readonly ExtractionResult[];
  readMarkdownText(sourcePath: string): string | null;
}

export function createAuthoredKbSnapshot(
  workspaceRoot: string,
): AuthoredKbSnapshot {
  const root = path.resolve(workspaceRoot);
  let manifestLoaded = false;
  let cachedManifest: KbManifest | null = null;
  const entitiesByLane = new Map<AuthoredKbLane, readonly AuthoredEntity[]>();
  const rawTextByAbsolutePath = new Map<string, string | null>();
  let shardsLoaded = false;
  let cachedShards: readonly ShardRelationshipEntry[] = [];
  let symbolsLoaded = false;
  let cachedSymbols: readonly ExtractionResult[] = [];
  let cachedContextEntities: readonly AuthoredEntity[] | undefined;
  let cachedContextSuperseded: ReadonlySet<string> | undefined;
  let cachedDecisionEntities: readonly AuthoredEntity[] | undefined;
  let cachedRequirementEntities: readonly AuthoredEntity[] | undefined;
  let cachedQuantityEntities: readonly AuthoredEntity[] | undefined;

  const readLaneOnce = (lane: AuthoredKbLane): readonly AuthoredEntity[] => {
    const existing = entitiesByLane.get(lane);
    if (existing !== undefined) return existing;
    const parsed: AuthoredEntity[] = [];
    for (const file of listLaneMarkdownFiles(root, [lane])) {
      const resolved = path.resolve(file.absolutePath);
      let content = rawTextByAbsolutePath.get(resolved);
      if (content === undefined) {
        content = readText(resolved);
        rawTextByAbsolutePath.set(resolved, content);
      }
      if (content === null) continue;
      const entity = readAuthoredEntity(content, file.relativePath);
      if (entity !== null) parsed.push(entity);
    }
    entitiesByLane.set(lane, parsed);
    return parsed;
  };

  const laneEntities = (lanes: readonly AuthoredKbLane[]): AuthoredEntity[] => {
    const merged: AuthoredEntity[] = [];
    for (const lane of lanes) {
      merged.push(...readLaneOnce(lane));
    }
    return merged;
  };

  const shardRelationships = (): readonly ShardRelationshipEntry[] => {
    if (shardsLoaded) return cachedShards;
    shardsLoaded = true;
    try {
      cachedShards = readAllShards(path.join(root, ".kb"));
    } catch {
      cachedShards = [];
    }
    return cachedShards;
  };

  const supersededIdsFor = (
    entities: readonly AuthoredEntity[],
  ): Set<string> => {
    const superseded = new Set<string>();
    for (const entity of entities) {
      const links = entity.data.links;
      if (!Array.isArray(links)) continue;
      for (const link of links) {
        const edge = link as { type?: unknown; target?: unknown } | null;
        if (edge?.type === "supersedes" && typeof edge.target === "string") {
          superseded.add(edge.target);
        }
      }
    }
    for (const relationship of shardRelationships()) {
      if (relationship.type === "supersedes") superseded.add(relationship.to);
    }
    return superseded;
  };

  return {
    workspaceRoot: root,
    manifest() {
      if (!manifestLoaded) {
        manifestLoaded = true;
        cachedManifest = readKbManifest(root);
      }
      return cachedManifest;
    },
    laneEntities,
    contextEntities() {
      cachedContextEntities ??= laneEntities(CONTEXT_LANES).filter((entity) =>
        (CONTEXT_REQUIRED_TYPES as readonly string[]).includes(entity.type),
      );
      return cachedContextEntities;
    },
    contextSupersededIds() {
      cachedContextSuperseded ??= supersededIdsFor(this.contextEntities());
      return cachedContextSuperseded;
    },
    decisionEntities() {
      cachedDecisionEntities ??= laneEntities(DECISION_LANES).filter((entity) =>
        carriesFirmness(entity.type),
      );
      return cachedDecisionEntities;
    },
    requirementEntities() {
      cachedRequirementEntities ??= readLaneOnce("requirements").filter(
        (entity) => entity.type === "req",
      );
      return cachedRequirementEntities;
    },
    quantityLaneEntities() {
      cachedQuantityEntities ??= laneEntities(QUANTITY_LANES);
      return cachedQuantityEntities;
    },
    shardRelationships,
    supersededIdsFor,
    manifestSymbolExtractions() {
      if (symbolsLoaded) return cachedSymbols;
      symbolsLoaded = true;
      const manifestPath = path.join(root, ".kb", "symbols.yaml");
      if (existsSync(manifestPath)) {
        try {
          cachedSymbols = extractFromManifest(manifestPath);
        } catch {
          cachedSymbols = [];
        }
      }
      return cachedSymbols;
    },
    readMarkdownText(sourcePath: string) {
      const resolved = path.resolve(root, sourcePath);
      const cached = rawTextByAbsolutePath.get(resolved);
      if (cached !== undefined) return cached;
      let text: string | null = null;
      try {
        text = readFileSync(resolved, "utf8");
      } catch {
        text = null;
      }
      rawTextByAbsolutePath.set(resolved, text);
      return text;
    },
  };
}
