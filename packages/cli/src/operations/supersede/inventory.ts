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

/**
 * Every place a requirement id is referenced, read from the files alone: the
 * relationship shards, the symbol manifest, the other authored documents and
 * the tracked source. Nothing is written and no store is read, so the same
 * function inventories a workspace checked out from any commit.
 */

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { parseYaml as parseYAML } from "../../utils/yaml-frontmatter.js";
import { isMap, isSeq, parseDocument } from "yaml";
import { parseShardText } from "../../relationships/shards.js";
import { isDerivedKbPath } from "../../utils/kb-paths.js";

/** A place in a file, with the 1-based line when the reader knows it. */
export type InventoryLocation = Readonly<{ path: string; line?: number }>;

/** One typed edge that names the requirement, with where it is declared. */
export type InventoryEdge = Readonly<{
  type: string;
  from: string;
  to: string;
  /** in: another entity points at the requirement; out: it points away. */
  direction: "in" | "out";
  declaredIn: readonly InventoryLocation[];
}>;

/** An authored document, other than the requirement's own, that names it. */
export type InventoryMention = Readonly<{
  path: string;
  entityId: string;
  entityType: string;
  lines: readonly number[];
}>;

/** A test that proves or records evidence for the requirement. */
export type InventoryTest = Readonly<{
  testId: string;
  path: string;
  /** proof_contract.proves keys that belong to the requirement. */
  claimBindings: readonly string[];
  /** Proof symbols (required_proofs, bindings) whose id contains the requirement's id. */
  proofSymbolsNamedAfter: readonly string[];
  /** proof_receipts the test holds; receipts are history and never change. */
  receipts: number;
}>;

/** A line of tracked source that names the requirement. */
export type InventorySourceLine = Readonly<{
  path: string;
  line: number;
  text: string;
}>;

export type ReferenceInventory = Readonly<{
  requirementId: string;
  /** The requirement's own document, when one declares it. */
  entityFile: string | null;
  /** The requirement's claim keys (semantic_inventory), in order. */
  claimKeys: readonly string[];
  edges: readonly InventoryEdge[];
  documentMentions: readonly InventoryMention[];
  tests: readonly InventoryTest[];
  sourceTags: readonly InventorySourceLine[];
}>;

const KB_DIRECTORY = ".kb";
const MAX_SOURCE_BYTES = 2 * 1024 * 1024;
const SKIPPED_DIRECTORIES = new Set([".git", "node_modules", "dist", ".kibi"]);

const TYPE_BY_PREFIX: Readonly<Record<string, string>> = {
  REQ: "req",
  SCEN: "scenario",
  TEST: "test",
  ADR: "adr",
  FLAG: "flag",
  EVENT: "event",
  SYM: "symbol",
  FACT: "fact",
};

/** The entity type an id's prefix names; symbols and unknown ids read as symbol. */
export function entityTypeOfId(id: string): string {
  const prefix = id.split("-")[0] ?? "";
  return TYPE_BY_PREFIX[prefix] ?? "symbol";
}

/** A pattern that matches the id as a whole token, never as part of a longer id. */
function tokenPattern(id: string): RegExp {
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![A-Za-z0-9_-])${escaped}(?![A-Za-z0-9_-])`);
}

function readText(absolute: string): string | undefined {
  try {
    return readFileSync(absolute).toString();
  } catch {
    return undefined;
  }
}

function linesMatching(text: string, pattern: RegExp): number[] {
  const lines: number[] = [];
  const rows = text.split(/\r?\n/);
  for (const [index, row] of rows.entries()) {
    if (pattern.test(row)) lines.push(index + 1);
  }
  return lines;
}

/** Every file under `directory`, relative to `root`, in path order. */
function walk(root: string, directory: string, skip: Set<string>): string[] {
  const found: string[] = [];
  let names: string[];
  try {
    names = readdirSync(path.join(root, directory)).sort();
  } catch {
    return found;
  }
  for (const name of names) {
    const relative = directory === "" ? name : `${directory}/${name}`;
    const absolute = path.join(root, relative);
    let stat: ReturnType<typeof statSync>;
    try {
      stat = statSync(absolute);
    } catch {
      continue;
    }
    if (stat.isDirectory()) {
      if (skip.has(name)) continue;
      found.push(...walk(root, relative, skip));
    } else if (stat.isFile()) {
      found.push(relative);
    }
  }
  return found;
}

/** Tracked and unignored workspace files; a directory walk outside Git. */
function workspaceFiles(root: string): string[] {
  const listed = spawnSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 },
  );
  if (listed.status === 0 && typeof listed.stdout === "string") {
    return listed.stdout
      .split("\0")
      .filter((file) => file !== "" && existsSync(path.join(root, file)))
      .sort();
  }
  return walk(root, "", SKIPPED_DIRECTORIES).filter(
    (file) => !isDerivedKbPath(file),
  );
}

function frontmatterOf(text: string): Record<string, unknown> | undefined {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  if (match === null) return undefined;
  try {
    const parsed = parseYAML(match[1] as string);
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.filter(
        (item): item is Record<string, unknown> =>
          typeof item === "object" && item !== null && !Array.isArray(item),
      )
    : [];
}

type EdgeAccumulator = Map<
  string,
  { edge: Omit<InventoryEdge, "declaredIn">; at: InventoryLocation[] }
>;

function addEdge(
  edges: EdgeAccumulator,
  requirementId: string,
  edge: { type: string; from: string; to: string },
  at: InventoryLocation,
): void {
  const key = `${edge.type}\0${edge.from}\0${edge.to}`;
  const direction = edge.to === requirementId ? "in" : "out";
  const held = edges.get(key) ?? {
    edge: { ...edge, direction } as Omit<InventoryEdge, "declaredIn">,
    at: [],
  };
  held.at.push(at);
  edges.set(key, held);
}

function readShardEdges(
  root: string,
  files: readonly string[],
  requirementId: string,
  pattern: RegExp,
  edges: EdgeAccumulator,
): void {
  for (const file of files) {
    if (!/^\.kb\/relationships\/[^/]+\.ya?ml$/.test(file)) continue;
    const text = readText(path.join(root, file));
    if (text === undefined || !pattern.test(text)) continue;
    const rows = text.split(/\r?\n/);
    for (const record of parseShardText(text, file)) {
      if (record.from !== requirementId && record.to !== requirementId)
        continue;
      // The record's `id:` line anchors it; its endpoints sit a few lines below.
      const anchor = rows.findIndex((row) =>
        new RegExp(`^\\s*-?\\s*id:\\s*${record.id}\\s*$`).test(row),
      );
      addEdge(
        edges,
        requirementId,
        { type: record.type, from: record.from, to: record.to },
        anchor === -1 ? { path: file } : { path: file, line: anchor + 1 },
      );
    }
  }
}

function readManifestEdges(
  root: string,
  files: readonly string[],
  requirementId: string,
  pattern: RegExp,
  edges: EdgeAccumulator,
): void {
  for (const file of files) {
    if (!/^\.kb\/symbols\.ya?ml$/.test(file)) continue;
    const text = readText(path.join(root, file));
    if (text === undefined || !pattern.test(text)) continue;
    const document = parseDocument(text, { keepSourceTokens: true });
    const symbols = document.get("symbols");
    if (!isSeq(symbols)) continue;
    for (const item of symbols.items) {
      if (!isMap(item)) continue;
      const from = String(item.get("id") ?? "");
      const listed = item.get("relationships");
      if (isSeq(listed)) {
        for (const relationship of listed.items) {
          if (!isMap(relationship)) continue;
          const target = String(
            relationship.get("target") ?? relationship.get("to") ?? "",
          );
          if (target !== requirementId) continue;
          const offset = (relationship.range?.[0] ?? 0) as number;
          addEdge(
            edges,
            requirementId,
            { type: String(relationship.get("type")), from, to: target },
            { path: file, line: text.slice(0, offset).split("\n").length },
          );
        }
      }
      const links = item.get("links");
      if (isSeq(links)) {
        for (const link of links.items) {
          const value = (link as { value?: unknown }).value;
          if (value !== requirementId) continue;
          const offset = ((link as { range?: number[] }).range?.[0] ??
            0) as number;
          addEdge(
            edges,
            requirementId,
            { type: "implements", from, to: requirementId },
            { path: file, line: text.slice(0, offset).split("\n").length },
          );
        }
      }
    }
  }
}

function testEvidence(
  file: string,
  testId: string,
  frontmatter: Record<string, unknown>,
  pattern: RegExp,
  claimKeys: readonly string[],
): InventoryTest {
  const contract = frontmatter.proof_contract as
    | Record<string, unknown>
    | undefined;
  const symbolIds = [
    ...records(contract?.required_proofs).map((row) =>
      String(row.symbol_id ?? ""),
    ),
    ...records(frontmatter.proof_bindings).map((row) =>
      String(row.symbol_id ?? ""),
    ),
  ];
  return {
    testId,
    path: file,
    claimBindings: stringList(contract?.proves).filter((key) =>
      claimKeys.includes(key),
    ),
    proofSymbolsNamedAfter: [
      ...new Set(symbolIds.filter((id) => pattern.test(id))),
    ].sort(),
    receipts: records(frontmatter.proof_receipts).length,
  };
}

function readDocuments(
  root: string,
  files: readonly string[],
  requirementId: string,
  pattern: RegExp,
  claimKeys: readonly string[],
): {
  mentions: InventoryMention[];
  tests: InventoryTest[];
  edges: Array<{
    edge: { type: string; from: string; to: string };
    at: InventoryLocation;
  }>;
} {
  const mentions: InventoryMention[] = [];
  const tests: InventoryTest[] = [];
  const edges: Array<{
    edge: { type: string; from: string; to: string };
    at: InventoryLocation;
  }> = [];
  for (const file of files) {
    if (!file.startsWith(`${KB_DIRECTORY}/`)) continue;
    if (/^\.kb\/(relationships\/|symbols\.ya?ml$)/.test(file)) continue;
    if (!/\.(md|ya?ml)$/.test(file)) continue;
    const text = readText(path.join(root, file));
    if (text === undefined) continue;
    const frontmatter = /\.md$/.test(file) ? frontmatterOf(text) : undefined;
    const entityId =
      typeof frontmatter?.id === "string"
        ? frontmatter.id
        : path.basename(file).replace(/\.[^.]+$/, "");
    const entityType =
      typeof frontmatter?.type === "string"
        ? frontmatter.type
        : entityTypeOfId(entityId);
    const lines = pattern.test(text) ? linesMatching(text, pattern) : [];
    if (entityType === "test" && frontmatter !== undefined) {
      const evidence = testEvidence(
        file,
        entityId,
        frontmatter,
        pattern,
        claimKeys,
      );
      if (
        lines.length > 0 ||
        evidence.claimBindings.length > 0 ||
        evidence.proofSymbolsNamedAfter.length > 0
      )
        tests.push(evidence);
    }
    // A document may declare its own edges in front matter (`links` or
    // `relationships`); the requirement's own document declares its outgoing
    // ones, every other document the edges that point at the requirement.
    for (const row of [
      ...records(frontmatter?.links),
      ...records(frontmatter?.relationships),
    ]) {
      const target = String(row.target ?? row.to ?? "");
      if (typeof row.type !== "string" || target === "") continue;
      const outgoing = entityId === requirementId;
      if (!outgoing && target !== requirementId) continue;
      edges.push({
        edge: { type: row.type, from: entityId, to: target },
        at: { path: file, line: lines[0] ?? 1 },
      });
    }
    for (const link of stringList(frontmatter?.links)) {
      if (entityId !== requirementId && link === requirementId)
        edges.push({
          edge: { type: "relates_to", from: entityId, to: link },
          at: { path: file, line: lines[0] ?? 1 },
        });
    }
    if (entityId === requirementId || lines.length === 0) continue;
    mentions.push({ path: file, entityId, entityType, lines });
  }
  return { mentions, tests, edges };
}

function claimKeysOf(
  root: string,
  files: readonly string[],
  requirementId: string,
): { entityFile: string | null; claimKeys: string[] } {
  for (const file of files) {
    if (!file.startsWith(`${KB_DIRECTORY}/`) || !file.endsWith(".md")) continue;
    if (path.basename(file) !== `${requirementId}.md`) continue;
    const text = readText(path.join(root, file));
    if (text === undefined) continue;
    const frontmatter = frontmatterOf(text);
    const keys = records(frontmatter?.semantic_inventory)
      .map((row) => String(row.claim_key ?? ""))
      .filter((key) => key !== "");
    return { entityFile: file, claimKeys: keys };
  }
  return { entityFile: null, claimKeys: [] };
}

function readSourceTags(
  root: string,
  files: readonly string[],
  pattern: RegExp,
): InventorySourceLine[] {
  const found: InventorySourceLine[] = [];
  for (const file of files) {
    if (file.startsWith(`${KB_DIRECTORY}/`)) continue;
    const absolute = path.join(root, file);
    let size: number;
    try {
      size = statSync(absolute).size;
    } catch {
      continue;
    }
    if (size > MAX_SOURCE_BYTES) continue;
    const text = readText(absolute);
    if (text === undefined || text.includes("\0") || !pattern.test(text))
      continue;
    for (const [index, row] of text.split(/\r?\n/).entries()) {
      if (pattern.test(row))
        found.push({ path: file, line: index + 1, text: row.trim() });
    }
  }
  return found;
}

/**
 * Every reference to `requirementId` in the workspace at `root`. The result
 * is sorted so two calls on the same files return the same inventory.
 */
export function inventoryRequirementReferences(
  root: string,
  requirementId: string,
): ReferenceInventory {
  const pattern = tokenPattern(requirementId);
  const files = workspaceFiles(root);
  const { entityFile, claimKeys } = claimKeysOf(root, files, requirementId);
  const accumulated: EdgeAccumulator = new Map();
  readShardEdges(root, files, requirementId, pattern, accumulated);
  readManifestEdges(root, files, requirementId, pattern, accumulated);
  const documents = readDocuments(
    root,
    files,
    requirementId,
    pattern,
    claimKeys,
  );
  for (const row of documents.edges)
    addEdge(accumulated, requirementId, row.edge, row.at);
  const edges = [...accumulated.values()]
    .map(
      (held): InventoryEdge => ({
        ...held.edge,
        declaredIn: [...held.at].sort(
          (a, b) =>
            a.path.localeCompare(b.path) || (a.line ?? 0) - (b.line ?? 0),
        ),
      }),
    )
    .sort(
      (a, b) =>
        a.type.localeCompare(b.type) ||
        a.from.localeCompare(b.from) ||
        a.to.localeCompare(b.to),
    );
  // A test linked by an edge alone (the requirement's verified_by) has no
  // mention in its own document, but its proof fields still matter.
  const tests = new Map(documents.tests.map((row) => [row.testId, row]));
  for (const edge of edges) {
    for (const id of [edge.from, edge.to]) {
      if (
        id === requirementId ||
        tests.has(id) ||
        entityTypeOfId(id) !== "test"
      )
        continue;
      const file = files.find(
        (candidate) =>
          candidate.startsWith(`${KB_DIRECTORY}/`) &&
          path.basename(candidate) === `${id}.md`,
      );
      const text =
        file === undefined ? undefined : readText(path.join(root, file));
      const frontmatter = text === undefined ? undefined : frontmatterOf(text);
      if (file !== undefined && frontmatter !== undefined)
        tests.set(id, testEvidence(file, id, frontmatter, pattern, claimKeys));
    }
  }
  return {
    requirementId,
    entityFile,
    claimKeys,
    edges,
    documentMentions: documents.mentions.sort((a, b) =>
      a.path.localeCompare(b.path),
    ),
    tests: [...tests.values()].sort((a, b) => a.testId.localeCompare(b.testId)),
    sourceTags: readSourceTags(root, files, pattern),
  };
}
