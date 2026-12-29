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

import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import type { KibiLevel } from "@getkibi/agent-core/kibi-level";
import type { ExtractionResult } from "../extractors/markdown.js";
import type { PrologProcess } from "../prolog.js";
import { toPrologAtom } from "../prolog/codec.js";
import type { Violation } from "../public/check-types.js";
import {
  DOMAIN_COVERAGE_SCHEMA_VERSION,
  DOMAIN_MEMBER_UNCOVERED_RULE,
  collectDomainCoverageViolations,
} from "../public/operations/domain-coverage.js";
import {
  isCurrentAuthoredEntity,
  readAuthoredEntity,
} from "../public/operations/entity-context.js";
import {
  AGENT_REQUIREMENT_UNAPPROVED_IMPLEMENTED_RULE,
  EVIDENCE_FLOOR_RULE,
  EVIDENCE_FLOOR_SCHEMA_VERSION,
  REQUIREMENT_PROOF_RULES,
  collectEvidenceFloorViolations,
} from "../public/operations/evidence-floor.js";
import { nodeFilesystem, nodeGit } from "../public/operations/node-ports.js";
import { branchStorePath } from "../utils/branch-store-locator.js";
import { getRuleLayer, layerRunsAtLevel } from "../utils/rule-registry.js";
import { openStagedCodeTree } from "./staged-code-tree.js";
import {
  cleanupTempKb,
  createTempKb,
  projectStagedEntities,
} from "./temp-kb.js";

/**
 * The front matter that sets a requirement's evidence floor or decides
 * whether agent-requirement-unapproved-implemented applies to it.
 */
const FLOOR_FIELDS = [
  "status",
  "priority",
  "firmness",
  "required_evidence",
  "origin",
] as const;

/**
 * The current requirements the commit adds, or whose floor fields it
 * changes. Only these are judged at commit time: a requirement whose floor
 * did not move keeps whatever full `kibi check` says about it.
 */
export function floorChangedRequirementIds(
  stagedFiles: readonly Readonly<{ path: string; content?: string }>[],
  readBase: (path: string) => string | null,
): string[] {
  const ids: string[] = [];
  for (const file of stagedFiles) {
    if (file.content === undefined) continue;
    const staged = readAuthoredEntity(file.content, file.path);
    if (staged === null || staged.type !== "req") continue;
    if (!isCurrentAuthoredEntity(staged, new Set())) continue;
    const baseContent = readBase(file.path);
    const base =
      baseContent === null ? null : readAuthoredEntity(baseContent, file.path);
    if (
      base === null ||
      FLOOR_FIELDS.some(
        (field) =>
          JSON.stringify(staged.data[field]) !==
          JSON.stringify(base.data[field]),
      )
    )
      ids.push(staged.id);
  }
  return ids;
}

/** The current requirements whose documents the commit stages. */
export function stagedRequirementIds(
  stagedFiles: readonly Readonly<{ path: string; content?: string }>[],
): string[] {
  const ids: string[] = [];
  for (const file of stagedFiles) {
    if (file.content === undefined) continue;
    const staged = readAuthoredEntity(file.content, file.path);
    if (
      staged !== null &&
      staged.type === "req" &&
      isCurrentAuthoredEntity(staged, new Set())
    )
      ids.push(staged.id);
  }
  return ids;
}

/**
 * The current requirements the commit adds: staged documents with no
 * version in the base tree.
 */
export function addedRequirementIds(
  stagedFiles: readonly Readonly<{ path: string; content?: string }>[],
  readBase: (path: string) => string | null,
): Set<string> {
  const ids = new Set<string>();
  for (const file of stagedFiles) {
    if (file.content === undefined || readBase(file.path) !== null) continue;
    const staged = readAuthoredEntity(file.content, file.path);
    if (staged === null || staged.type !== "req") continue;
    if (isCurrentAuthoredEntity(staged, new Set())) ids.add(staged.id);
  }
  return ids;
}

/**
 * The staged floor findings split by what they stop. At level test a
 * requirement the commit adds may still be below its floor: the commit that
 * records it is reported, not refused, so the requirement can land before
 * the scenario and test that lift it. An unapproved implemented requirement
 * is reported too: the commit goes through, the view at signoff lists it and
 * full `kibi check` blocks until a person approves it. Every other finding
 * blocks.
 */
export function partitionStagedFloorFindings(
  findings: readonly Violation[],
  added: ReadonlySet<string>,
): { blocking: Violation[]; reported: Violation[] } {
  const blocking: Violation[] = [];
  const reported: Violation[] = [];
  for (const finding of findings)
    (finding.rule === AGENT_REQUIREMENT_UNAPPROVED_IMPLEMENTED_RULE ||
    (finding.rule === EVIDENCE_FLOOR_RULE && added.has(finding.entityId))
      ? reported
      : blocking
    ).push(finding);
  return { blocking, reported };
}

/**
 * The requirement-proof rules the staged gate runs at a Kibi level: the
 * unapproved-requirement rule belongs to the knowledge layer and runs at
 * every level, the evidence floor (verification) only at level test.
 */
export function stagedRequirementProofRules(level: KibiLevel): Set<string> {
  return new Set(
    REQUIREMENT_PROOF_RULES.filter((rule) =>
      layerRunsAtLevel(getRuleLayer(rule) ?? "verification", level),
    ),
  );
}

async function heldRequirementIds(
  prolog: PrologProcess,
  ids: readonly string[],
): Promise<Set<string>> {
  const held = new Set<string>();
  for (const id of ids) {
    const result = await prolog.query(`kb_entity(${toPrologAtom(id)}, req, _)`);
    if (result.success) held.add(id);
  }
  return held;
}

/**
 * False only when the synced store certainly holds none of `ids`, so the rules
 * have nothing to judge and the store need not be copied. A store holds a
 * requirement it synced from a document (the last sync recorded the document
 * in sync-cache.json) or one a write put there before that sync ran (it left
 * a pending source). Neither can be ruled out when the cache is missing or
 * unreadable, a pending source exists, a document the change deletes or
 * renames might have carried the id under another name, or a recorded
 * document or entity is named for the id.
 */
export function storeMayHoldRequirements(
  input: Readonly<{
    workspaceRoot: string;
    storePath: string;
    ids: readonly string[];
    documentsRemoved: boolean;
  }>,
): boolean {
  if (input.documentsRemoved) return true;
  try {
    const pending = path.join(
      input.workspaceRoot,
      ".kb",
      "recovery",
      "pending-sources",
    );
    if (existsSync(pending) && readdirSync(pending).length > 0) return true;
    const cache = JSON.parse(
      readFileSync(path.join(input.storePath, "sync-cache.json"), "utf8"),
    ) as { hashes?: unknown; entityHashes?: unknown };
    const isRecord = (value: unknown): value is Record<string, unknown> =>
      typeof value === "object" && value !== null && !Array.isArray(value);
    // A document's file name need not be its id, so the ids the last sync
    // stored are the authority; a cache without them cannot rule anything out.
    if (!isRecord(cache.hashes) || !isRecord(cache.entityHashes)) return true;
    const names = new Set([
      ...Object.keys(cache.entityHashes),
      ...Object.keys(cache.hashes).map((file) =>
        path.posix.basename(file).replace(/\.md$/, ""),
      ),
    ]);
    return input.ids.some((id) => names.has(id));
  } catch {
    return true;
  }
}

/**
 * evidence-floor and agent-requirement-unapproved-implemented for the given
 * requirements, judged on the staged bytes of their documents. Their
 * evidence (tests, symbols and proof receipts) lives in the synced branch
 * store, so the rules read a private copy of it with each staged
 * requirement's front matter and links projected over the synced ones: an
 * edit not synced yet is judged as it will be committed, in both
 * directions. A requirement the store does not hold yet is not judged.
 */
export async function collectStagedEvidenceFloorViolations(
  input: Readonly<{
    workspaceRoot: string;
    branch: string;
    requirementIds: readonly string[];
    schemaVersion: number | undefined;
    /** The staged documents; those of `requirementIds` are projected. */
    stagedEntities: readonly ExtractionResult[];
    /** The requirement-proof rules the project's Kibi level runs. */
    rules: ReadonlySet<string>;
    /** True when the change deletes or renames an entity document. */
    documentsRemoved?: boolean;
  }>,
): Promise<Violation[]> {
  if (
    input.requirementIds.length === 0 ||
    input.rules.size === 0 ||
    input.schemaVersion === undefined ||
    input.schemaVersion < EVIDENCE_FLOOR_SCHEMA_VERSION
  )
    return [];
  const storePath = branchStorePath(input.workspaceRoot, input.branch);
  if (!existsSync(storePath)) return [];
  if (
    !storeMayHoldRequirements({
      workspaceRoot: input.workspaceRoot,
      storePath,
      ids: input.requirementIds,
      documentsRemoved: input.documentsRemoved ?? true,
    })
  )
    return [];
  const ctx = await createTempKb(storePath);
  try {
    const held = await heldRequirementIds(ctx.prolog, input.requirementIds);
    await projectStagedEntities(
      ctx.prolog,
      input.stagedEntities.filter(
        (result) => result.entity.type === "req" && held.has(result.entity.id),
      ),
    );
    const findings = await collectEvidenceFloorViolations(
      {
        workspaceRoot: input.workspaceRoot,
        signal: new AbortController().signal,
        clock: () => new Date(),
        git: nodeGit,
        fs: nodeFilesystem,
        prolog: {
          // A started process: a module load and its goal share a session.
          oneShotMode: false,
          query: (goal) => ctx.prolog.query(goal),
          nextSolution: async () => null,
          invalidateCache: () => ctx.prolog.invalidateCache(),
          save: () => ctx.prolog.query("kb_save"),
        },
      },
      input.rules,
      // Only the staged requirements are judged, so only their proofs are
      // evaluated: every requirement's took minutes on a large store.
      { requirementIds: [...held] },
    );
    return findings.filter((finding) => held.has(finding.entityId));
  } finally {
    await cleanupTempKb(ctx.tempDir);
  }
}

/**
 * Whether the staged knowledge holds a set fact that names a code-read
 * domain: without one, no commit can change what a requirement covers, so
 * the store need not be opened.
 */
function namesCodeDomain(entities: readonly ExtractionResult[]): boolean {
  return entities.some(
    (result) =>
      result.entity.type === "fact" &&
      result.entity.domain_source !== undefined,
  );
}

/**
 * domain-member-uncovered for what a commit touches: the requirements it
 * stages, and every requirement whose domain lives in a staged file, since
 * a member added to the code changes what such a requirement must cover
 * without changing the requirement. Judged on the synced store with the
 * staged requirements and domain facts projected over it, like the floor.
 */
export async function collectStagedDomainCoverageViolations(
  input: Readonly<{
    workspaceRoot: string;
    branch: string;
    /** The requirements whose documents the commit stages. */
    requirementIds: readonly string[];
    /** Every path the commit changes, relative to the workspace. */
    stagedPaths: readonly string[];
    schemaVersion: number | undefined;
    stagedEntities: readonly ExtractionResult[];
    level: KibiLevel;
    /** The staged tree the domains are read from, never the working tree. */
    codeTree: Readonly<{
      tree: string;
      readGit(args: readonly string[]): Buffer;
    }>;
  }>,
): Promise<Violation[]> {
  if (
    input.schemaVersion === undefined ||
    input.schemaVersion < DOMAIN_COVERAGE_SCHEMA_VERSION ||
    !layerRunsAtLevel(
      getRuleLayer(DOMAIN_MEMBER_UNCOVERED_RULE) ?? "verification",
      input.level,
    ) ||
    !namesCodeDomain(input.stagedEntities)
  )
    return [];
  const storePath = branchStorePath(input.workspaceRoot, input.branch);
  if (!existsSync(storePath)) return [];
  const ctx = await createTempKb(storePath);
  const code = openStagedCodeTree(
    input.workspaceRoot,
    input.codeTree.tree,
    input.codeTree.readGit,
  );
  try {
    const held = await heldRequirementIds(ctx.prolog, input.requirementIds);
    const stagedPaths = new Set(input.stagedPaths);
    // A staged domain-bound fact brings its requirements into scope: a
    // member dropped from it is judged against the code.
    const factIds = new Set(
      input.stagedEntities
        .filter(
          (result) =>
            result.entity.type === "fact" &&
            result.entity.domain_source !== undefined &&
            stagedPaths.has(result.entity.source),
        )
        .map((result) => result.entity.id),
    );
    await projectStagedEntities(
      ctx.prolog,
      input.stagedEntities.filter(
        (result) =>
          (result.entity.type === "req" && held.has(result.entity.id)) ||
          (result.entity.type === "fact" &&
            result.entity.domain_source !== undefined),
      ),
    );
    return await collectDomainCoverageViolations(
      {
        workspaceRoot: input.workspaceRoot,
        signal: new AbortController().signal,
        clock: () => new Date(),
        git: nodeGit,
        fs: nodeFilesystem,
        prolog: {
          oneShotMode: false,
          query: (goal) => ctx.prolog.query(goal),
          nextSolution: async () => null,
          invalidateCache: () => ctx.prolog.invalidateCache(),
          save: () => ctx.prolog.query("kb_save"),
        },
      },
      new Set([DOMAIN_MEMBER_UNCOVERED_RULE]),
      {
        scope: {
          requirementIds: new Set(input.requirementIds),
          files: stagedPaths,
          factIds,
        },
        codeRoot: (sourceFile) => code.materialize(sourceFile),
        completeRoot: (sourceFile) => code.widen(sourceFile),
        differs: (trace, root) => code.differs(trace, root),
        // A load that resolves to no tracked file may be any staged file.
        dependencies: (sourceFile) =>
          code.unbounded(sourceFile)
            ? [...stagedPaths]
            : code.closure(sourceFile),
        // The staged manifest, not the store, says where an export lives.
        symbols: new Map(
          input.stagedEntities.flatMap((result) =>
            result.entity.type === "symbol" && result.sourceFile !== undefined
              ? [
                  [
                    result.entity.id,
                    {
                      title: result.entity.title,
                      sourceFile: result.sourceFile,
                    },
                  ] as const,
                ]
              : [],
          ),
        ),
      },
    );
  } finally {
    code.dispose();
    await cleanupTempKb(ctx.tempDir);
  }
}
