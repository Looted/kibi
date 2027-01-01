/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.
 */

import { spawnSync } from "node:child_process";
import {
  type ExtractionResult,
  extractFromMarkdownString,
} from "../../extractors/markdown.js";
import { canonicalJson } from "../../public/proof-fingerprint.js";
import { committedBlobs } from "../../utils/pending-source-branch.js";
import { toCacheKey } from "./cache.js";
import type { SourceQuarantine } from "./quarantine.js";

type Receipt = Readonly<Record<string, unknown>>;

/**
 * The commits whose copy of a file counts as committed: HEAD, and during a
 * merge the branch being merged, whose side of a conflict may be taken.
 */
const COMMITTED_REVISIONS = ["HEAD", "MERGE_HEAD"] as const;

function receiptList(value: unknown): Receipt[] {
  return Array.isArray(value) ? (value as Receipt[]) : [];
}

function git(workspaceRoot: string, args: readonly string[]): string {
  // A command that fails prints no match. One that cannot start has no output
  // at all, which reads as the text "null": no match either.
  return String(
    spawnSync("git", [...args], {
      cwd: workspaceRoot,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    }).stdout,
  );
}

/** What a sync has already read of the committed revisions. */
type CommittedIndex = {
  /** The bytes of each `<revision>:./<path>` read; undefined for no file. */
  readonly blobs: Map<string, Buffer | undefined>;
  /** The files that name each id, per revision. */
  readonly files: Map<string, ReturnType<typeof filesById>>;
};

/** `./` makes a path relative to the workspace, which may be a member folder. */
const blobName = (revision: string, source: string) =>
  `${revision}:./${source}`;

/** The entity `source` holds at `revision`, when it reads as one. */
function committedEntity(
  workspaceRoot: string,
  source: string,
  revision: string,
  index: CommittedIndex,
): ExtractionResult["entity"] | undefined {
  const name = blobName(revision, source);
  const blob = index.blobs.has(name)
    ? index.blobs.get(name)
    : committedBlobs(workspaceRoot, [name])[0];
  let entity: ExtractionResult["entity"] | undefined;
  try {
    entity = extractFromMarkdownString(String(blob), source).entity;
  } catch {}
  return entity;
}

/**
 * The files of `revision` that name each id in their front matter, read with
 * one search of the whole tree.
 */
function filesById(
  workspaceRoot: string,
  revision: string,
): ReadonlyMap<string, readonly string[]> {
  const found = git(workspaceRoot, [
    "grep",
    // A person's Git configuration may add columns or colour to a match, or
    // name files from the repository's root instead of the workspace.
    "--no-line-number",
    "--no-column",
    "--color=never",
    "--no-full-name",
    // A document an attribute calls binary would show no matching line.
    "-a",
    "-z",
    "-E",
    "^id:[[:space:]]",
    revision,
    "--",
    "*.md",
    "*.mdx",
  ]);
  const files = new Map<string, string[]>();
  for (const match of found.split("\n")) {
    const [named, line] = match.split("\0");
    if (line === undefined) continue;
    // An id holds no quote, so any around it are YAML's.
    const id = line.slice(3).replace(/["']/g, "").trim();
    const file = (named as string).slice(revision.length + 1);
    const list = files.get(id);
    if (list === undefined) files.set(id, [file]);
    else list.push(file);
  }
  return files;
}

/** A test's receipts in a commit, and the file that held them there. */
type Committed = {
  readonly source: string;
  readonly receipts: Receipt[];
};

/**
 * The receipts the test `testId` of `source` had at `revision`; none when the
 * commit holds no such test: not a Git workspace, not committed there, or not
 * readable as an entity. A test whose document moved, also onto the path of
 * another, is found by its id. A document whose id the commit does not hold
 * answers for what the commit holds at its path.
 */
function committedReceipts(
  workspaceRoot: string,
  source: string,
  testId: string,
  revision: string,
  index: CommittedIndex,
): Committed | undefined {
  const at = (file: string) =>
    committedEntity(workspaceRoot, file, revision, index);
  const here = at(source);
  if (here?.id !== testId) {
    let files = index.files.get(revision);
    if (files === undefined) {
      files = filesById(workspaceRoot, revision);
      index.files.set(revision, files);
    }
    for (const moved of files.get(testId) ?? []) {
      const entity = at(moved);
      if (entity?.type === "test" && entity.id === testId) {
        return { source: moved, receipts: receiptList(entity.proof_receipts) };
      }
    }
  }
  return here && { source, receipts: receiptList(here.proof_receipts) };
}

/**
 * Why `next` is not a later state of the `committed` receipt history, or null.
 * Kibi itself drops receipts (proof ingest, compaction, pruning, the history
 * cap), always keeping one that finished no earlier. So a receipt may go only
 * when `next` holds one at least as new, and a kept receipt never changes or
 * moves.
 */
export function receiptHistoryViolation(
  committed: readonly Receipt[],
  next: readonly Receipt[],
): string | null {
  const kept = next.map((receipt) => canonicalJson(receipt));
  const ids = new Set(next.map((receipt) => receipt.receipt_id));
  const newest = Math.max(
    ...next.map((receipt) => Date.parse(String(receipt.finished_at)) || 0),
  );
  let last = -1;
  for (const receipt of committed) {
    const id = String(receipt.receipt_id);
    const position = kept.indexOf(canonicalJson(receipt));
    if (position >= 0) {
      if (position < last) return `committed receipt ${id} was reordered`;
      last = position;
      continue;
    }
    if (ids.has(receipt.receipt_id)) {
      return `committed receipt ${id} was changed`;
    }
    if (!(newest >= Date.parse(String(receipt.finished_at)))) {
      return `committed receipt ${id} was removed and no receipt as new replaces it`;
    }
  }
  return null;
}

/** The quarantine for a test whose committed receipt history was rewritten. */
export function receiptHistoryQuarantine(
  workspaceRoot: string,
  source: string,
  testId: string,
  receipts: unknown,
  hash: string,
  index: CommittedIndex = { blobs: new Map(), files: new Map() },
): SourceQuarantine | null {
  let violation: { found: string; in: string } | null = null;
  for (const revision of COMMITTED_REVISIONS) {
    const committed = committedReceipts(
      workspaceRoot,
      source,
      testId,
      revision,
      index,
    );
    if (committed === undefined) continue;
    const found = receiptHistoryViolation(
      committed.receipts,
      receiptList(receipts),
    );
    // Matching either side of a merge is enough.
    if (found === null) return null;
    violation ??= { found, in: committed.source };
  }
  if (violation === null) return null;
  const restore =
    violation.in === source
      ? `git checkout HEAD -- ${source}`
      : `they are in ${violation.in}: git show HEAD:./${violation.in}`;
  return {
    source,
    code: "PROOF_RECEIPT_HISTORY_REWRITTEN",
    message: `Proof receipt history of ${source} was rewritten: ${violation.found}.`,
    fix: `Restore the committed receipts (${restore}), then record new evidence with kibi prove and drop superseded receipts with kibi proof compact, not by hand. Then run kibi sync.`,
    hash,
    blockedRelationships: 0,
  };
}

/**
 * The extracted entities a sync may compile: those of no source that failed
 * ingestion, and of no test whose committed receipt history was rewritten. Such
 * a test is quarantined here, into `failedCacheKeys` and `quarantined`. The
 * baseline is Git, not the compiled store, which may hold receipts that were
 * never committed and have since been discarded. Only a test carries receipts,
 * so no other source is looked up in Git.
 */
export function admitExtractedSources(options: {
  readonly workspaceRoot: string;
  readonly validateOnly: boolean;
  readonly results: readonly ExtractionResult[];
  readonly inventoryFailures: ReadonlyMap<string, unknown>;
  readonly hashes: Readonly<Record<string, string | undefined>>;
  readonly failedCacheKeys: Set<string>;
  readonly quarantined: SourceQuarantine[];
}): ExtractionResult[] {
  const rewritten = new Set<string>();
  const tests = (options.validateOnly ? [] : options.results)
    .filter(({ entity }) => entity.type === "test")
    .map(({ entity }) => ({
      entity,
      key: toCacheKey(options.workspaceRoot, entity.source),
    }));
  // One Git process reads every committed copy.
  const names = COMMITTED_REVISIONS.flatMap((revision) =>
    tests.map(({ key }) => blobName(revision, key)),
  );
  const blobs = committedBlobs(options.workspaceRoot, names);
  const index: CommittedIndex = {
    blobs: new Map(names.map((name, position) => [name, blobs[position]])),
    files: new Map(),
  };
  for (const { entity, key } of tests) {
    const quarantine = receiptHistoryQuarantine(
      options.workspaceRoot,
      key,
      entity.id,
      entity.proof_receipts,
      options.hashes[key] as string,
      index,
    );
    if (quarantine === null) continue;
    rewritten.add(key);
    options.failedCacheKeys.add(key);
    options.quarantined.push(quarantine);
  }
  return options.results.filter(({ entity }) => {
    const key = toCacheKey(options.workspaceRoot, entity.source);
    return !options.inventoryFailures.has(key) && !rewritten.has(key);
  });
}
