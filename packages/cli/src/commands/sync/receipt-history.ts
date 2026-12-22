/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.
 */

import { execFileSync } from "node:child_process";
import { extractFromMarkdownString } from "../../extractors/markdown.js";
import { canonicalJson } from "../../public/proof-fingerprint.js";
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

/** The receipts `source` holds at `revision`; none when it has no such copy. */
function committedReceipts(
  workspaceRoot: string,
  source: string,
  revision: string,
): Receipt[] | undefined {
  try {
    const content = execFileSync(
      "git",
      // `./` makes the path relative to the workspace, which may be a member
      // folder of the repository.
      ["show", `${revision}:./${source}`],
      {
        cwd: workspaceRoot,
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
        stdio: ["ignore", "pipe", "ignore"],
      },
    );
    return receiptList(
      extractFromMarkdownString(content, source).entity.proof_receipts,
    );
  } catch {
    // Not a Git workspace, not committed there, or not readable as an entity:
    // there is no committed history to hold the file to.
    return undefined;
  }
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
  receipts: unknown,
  hash: string,
): SourceQuarantine | null {
  let violation: string | null = null;
  for (const revision of COMMITTED_REVISIONS) {
    const committed = committedReceipts(workspaceRoot, source, revision);
    if (committed === undefined) continue;
    const found = receiptHistoryViolation(committed, receiptList(receipts));
    // Matching either side of a merge is enough.
    if (found === null) return null;
    violation ??= found;
  }
  if (violation === null) return null;
  return {
    source,
    code: "PROOF_RECEIPT_HISTORY_REWRITTEN",
    message: `Proof receipt history of ${source} was rewritten: ${violation}.`,
    fix: `Restore the committed receipts (git checkout HEAD -- ${source}), then record new evidence with kibi prove and drop superseded receipts with kibi proof compact, not by hand. Then run kibi sync.`,
    hash,
    blockedRelationships: 0,
  };
}
