/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import path from "node:path";
import {
  FIRM_EDIT_REMOVED_CODE_HASH,
  FIRM_EDIT_REVIEWS_DIR,
  firmEditLegacyReceiptPath,
  firmEditReceiptPath,
  parseFirmEditReceipt,
} from "@getkibi/agent-core/firm-edit-review";
import type { ExtractionResult } from "../../extractors/markdown.js";
import type { GitChangeSnapshot } from "../../traceability/git-change-snapshot.js";
import type { KibiImpactDiagnostic } from "../../traceability/staged-diagnostics.js";
import { isCurrentFirmRequirement } from "./firm-edit-gate.js";
import { currentSuccessor } from "./firm-edit-staged.js";
import { siblingReviewListing } from "./sibling-rules-range.js";
import { SIBLING_REVIEWS_DIR } from "./sibling-rules.js";

const shellWord = (text: string): string =>
  `'${text.replaceAll("'", "'\\''")}'`;

/** The receipt and verdict files of the change's tree. */
function receiptFiles(
  snapshot: Pick<GitChangeSnapshot, "readGit" | "headTree">,
): string[] {
  try {
    return snapshot
      .readGit([
        "ls-tree",
        "-r",
        "-z",
        "--name-only",
        snapshot.headTree,
        "--",
        FIRM_EDIT_REVIEWS_DIR,
        SIBLING_REVIEWS_DIR,
      ])
      .toString("utf8")
      .split("\0")
      .filter((file) => file.endsWith(".json"));
  } catch {
    // A tree without the directories has no receipts.
  }
  return [];
}

/**
 * Advice for the review receipts and verdicts left behind by a symbol this
 * change removes: the file is bound to a declaration that no longer exists, so
 * nothing reads it again. The finding gives the command that removes it.
 *
 * Two receipts are not dead: one recorded for the removal itself, and one the
 * commit gate is about to ask for at the same path, because a firm requirement
 * the removed code implemented needs a receipt saying the removal keeps it.
 */
export async function createDeadReceiptDiagnostics(
  snapshot: Pick<
    GitChangeSnapshot,
    "readGit" | "headTree" | "baseTree" | "inventory"
  >,
  knowledge: readonly ExtractionResult[],
  readBaseKnowledge: () => readonly ExtractionResult[],
): Promise<KibiImpactDiagnostic[]> {
  const receipts = receiptFiles(snapshot);
  if (receipts.length === 0) return [];
  const { readBaseFile, readHeadFile, declarationsOf } =
    siblingReviewListing(snapshot);
  const names = async (file: string, content: string | undefined) =>
    content === undefined
      ? []
      : (await declarationsOf(file, content)).map((symbol) => symbol.name);
  const changed = new Set(
    snapshot.inventory.flatMap((file) =>
      file.oldPath === undefined ? [file.path] : [file.path, file.oldPath],
    ),
  );
  let base: readonly ExtractionResult[] | undefined;
  const firmAndImplemented = (
    requirementId: string,
    sourceFile: string,
    symbol: string,
  ): boolean => {
    const requirement = knowledge.find(
      (result) => result.entity.id === requirementId,
    );
    base ??= readBaseKnowledge();
    return (
      requirement !== undefined &&
      isCurrentFirmRequirement(requirement.entity, (id) =>
        currentSuccessor(knowledge, id),
      ) &&
      base.some(
        (result) =>
          result.entity.title === symbol &&
          (result.sourceFile ?? result.entity.source) === sourceFile &&
          result.relationships.some(
            (link) => link.type === "implements" && link.to === requirementId,
          ),
      )
    );
  };
  const diagnostics: KibiImpactDiagnostic[] = [];
  for (const sourceFile of [...changed].sort()) {
    if (sourceFile.startsWith(".kb/")) continue;
    const before = await names(sourceFile, readBaseFile(sourceFile));
    if (before.length === 0) continue;
    const after = new Set(await names(sourceFile, readHeadFile(sourceFile)));
    for (const symbol of new Set(before)) {
      if (after.has(symbol)) continue;
      const dead = receipts.filter((file) => {
        // A receipt the change writes is the one it was asked for.
        if (changed.has(file)) return false;
        const requirementId = file.split("/")[2] as string;
        const own = [
          firmEditReceiptPath(requirementId, sourceFile, symbol),
          firmEditLegacyReceiptPath(requirementId, sourceFile, symbol),
        ];
        // A verdict has its receipt's file name under its own directory.
        if (file.startsWith(`${SIBLING_REVIEWS_DIR}/`)) {
          return own.some(
            (receipt) =>
              receipt !== undefined &&
              path.posix.basename(receipt) === path.posix.basename(file),
          );
        }
        if (!own.includes(file)) return false;
        return (
          parseFirmEditReceipt(readHeadFile(file))?.codeHash !==
            FIRM_EDIT_REMOVED_CODE_HASH &&
          !firmAndImplemented(requirementId, sourceFile, symbol)
        );
      });
      if (dead.length === 0) continue;
      const command = `git rm -- ${dead.map(shellWord).join(" ")}`;
      diagnostics.push({
        id: "review_receipt_dead",
        severity: "warning",
        blocking: false,
        category: "requirement",
        files: [sourceFile, ...dead],
        docs: ["docs/entity-schema.md"],
        message: `The change removes ${symbol} from ${sourceFile}, and ${dead.length === 1 ? "a review receipt is" : `${dead.length} review receipts are`} still recorded for it.`,
        suggestion: `Nothing reads a receipt of removed code again. Remove it with the change: ${command}`,
      });
    }
  }
  return diagnostics;
}
