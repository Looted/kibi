import { isRetiredStatus } from "@getkibi/agent-core/snippets";
import type { ExtractionResult } from "../../extractors/markdown.js";
import type { GitChangeSnapshot } from "../../traceability/git-change-snapshot.js";
import {
  readBaseSnapshotKnowledge,
  readSnapshotKnowledge,
} from "../../traceability/snapshot-knowledge.js";
import type { KibiImpactDiagnostic } from "../../traceability/staged-diagnostics.js";
import {
  type ExtractedSymbol,
  extractSymbolsFromStagedFileAsync,
} from "../../traceability/symbol-extract.js";
import {
  SIBLING_REVIEWS_DIR,
  createSiblingRuleDiagnostics,
  renamedFilesOf,
} from "./sibling-rules.js";

/** The verdict files a tree holds, as workspace-relative paths. */
export function listSnapshotReviews(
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
        SIBLING_REVIEWS_DIR,
      ])
      .toString("utf8")
      .split("\0")
      .filter((file) => file.endsWith(".json"));
  } catch {
    // A tree without the directory has no verdicts.
  }
  return [];
}

/**
 * The sibling-rule findings of a range of commits (a pull request): the
 * links the range adds, judged against the requirements and verdict files of
 * its head tree. A verdict is held to its requirement and its test, not to
 * the code it was recorded for: a later commit of the range may edit that
 * code, and the commit gate judged each commit as it was made.
 */
export function rangeSiblingRuleDiagnostics(
  snapshot: GitChangeSnapshot,
): Promise<KibiImpactDiagnostic[]> {
  const showHead = (file: string): string | undefined => {
    try {
      return snapshot
        .readGit(["show", `${snapshot.headTree}:${file}`])
        .toString("utf8");
    } catch {
      // A file the tree does not hold has no text.
    }
    return undefined;
  };
  return createSiblingRuleDiagnostics({
    knowledge: readSnapshotKnowledge(
      snapshot.readGit,
      snapshot.headTree,
      snapshot.readBlobs,
    ),
    readBaseKnowledge: () =>
      readBaseSnapshotKnowledge(
        snapshot.readGit,
        snapshot.baseTree,
        snapshot.readBlobs,
      ),
    changedPaths: new Set(
      snapshot.inventory.flatMap((file) =>
        file.oldPath === undefined ? [file.path] : [file.path, file.oldPath],
      ),
    ),
    renames: renamedFilesOf(snapshot.inventory),
    readRequirementText: (requirement) => showHead(requirement.source),
    readReview: showHead,
    ...siblingReviewListing(snapshot),
  });
}

/**
 * The gate options that read verdict files from a snapshot: the head tree's
 * listing, the base tree's files (a moved symbol's old verdicts are asked
 * about even when the change deletes them) and, for a staged merge commit,
 * the paths taken unchanged from a merged parent (the merged tree's verdicts
 * are judged against the merged statements).
 */
export function siblingReviewListing(
  snapshot: Pick<GitChangeSnapshot, "readGit" | "headTree" | "baseTree"> &
    Pick<Partial<GitChangeSnapshot>, "mergeInherited">,
): {
  listReviews: () => string[];
  readBaseReview: (file: string) => string | undefined;
  readBaseFile: (file: string) => string | undefined;
  readHeadFile: (file: string) => string | undefined;
  declarationsOf: (
    file: string,
    content: string,
  ) => Promise<readonly ExtractedSymbol[]>;
  mergeInherited?: readonly string[];
} {
  const show =
    (tree: string) =>
    (file: string): string | undefined => {
      try {
        return snapshot.readGit(["show", `${tree}:${file}`]).toString("utf8");
      } catch {
        // A file the tree does not hold has no text.
      }
      return undefined;
    };
  const readBase = show(snapshot.baseTree);
  return {
    listReviews: () => listSnapshotReviews(snapshot),
    readBaseReview: readBase,
    // The files' text, to tell a rename from new code that replaces a symbol.
    readBaseFile: readBase,
    readHeadFile: show(snapshot.headTree),
    // The declarations the built-in analysis reads: a rename is judged on its
    // own declaration, and a language it does not read on the whole file.
    declarationsOf: (file, content) =>
      extractSymbolsFromStagedFileAsync(
        { path: file, status: "A", content, hunkRanges: [] },
        undefined,
        { includeInternal: true },
      ),
    ...(snapshot.mergeInherited === undefined
      ? {}
      : { mergeInherited: snapshot.mergeInherited }),
  };
}

/**
 * Reads base knowledge for sibling-rule comparison. For a staged merge commit,
 * reads each real parent tree (`mergeParentTrees`) and unions their entities
 * and relationships so a synthetic `mergeResolutionBase` tree (whose merged
 * `.kb/symbols.yaml` and inherited relationship shards can disagree) never
 * fails compilation and falsely marks every symbol in the repo as newly linked.
 */
export function readBaseKnowledgeForSnapshot(
  snapshot: Pick<GitChangeSnapshot, "readGit" | "baseTree" | "readBlobs"> &
    Pick<Partial<GitChangeSnapshot>, "mergeParentTrees">,
): ExtractionResult[] {
  const readTree = (tree: string): ExtractionResult[] => {
    try {
      return readBaseSnapshotKnowledge(
        snapshot.readGit,
        tree,
        snapshot.readBlobs,
      );
    } catch {
      return [];
    }
  };
  const parentTrees = snapshot.mergeParentTrees;
  if (parentTrees === undefined || parentTrees.length === 0) {
    return readTree(snapshot.baseTree);
  }
  const merged = new Map<string, ExtractionResult>();
  for (const tree of parentTrees) {
    for (const item of readTree(tree)) {
      const existing = merged.get(item.entity.id);
      if (existing === undefined) {
        merged.set(item.entity.id, item);
        continue;
      }
      const seen = new Set(
        existing.relationships.map((rel) => `${rel.type}\0${rel.to}`),
      );
      const combined = [...existing.relationships];
      for (const rel of item.relationships) {
        const key = `${rel.type}\0${rel.to}`;
        if (!seen.has(key)) {
          seen.add(key);
          combined.push(rel);
        }
      }
      const keepIncomingEntity =
        isRetiredStatus(existing.entity.status as string | undefined) &&
        !isRetiredStatus(item.entity.status as string | undefined);
      merged.set(item.entity.id, {
        entity: keepIncomingEntity ? item.entity : existing.entity,
        relationships: combined,
      });
    }
  }
  return [...merged.values()];
}

/** Whether a merge takes knowledge files from its parents, which can stale a verdict only together. */
export function mergeInheritsKnowledge(
  inherited: readonly string[] | undefined,
): boolean {
  return (inherited ?? []).some((file) => file.startsWith(".kb/"));
}

/** Throws one error naming every sibling-rule finding of the range; returns when it has none. */
export async function assertRangeSiblingRules(
  snapshot: GitChangeSnapshot,
): Promise<void> {
  const findings = await rangeSiblingRuleDiagnostics(snapshot);
  if (findings.length > 0)
    throw new Error(
      findings.map((item) => `${item.id}: ${item.message}`).join("\n"),
    );
}
