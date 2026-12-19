import type { GitChangeSnapshot } from "../../traceability/git-change-snapshot.js";
import { readSnapshotKnowledge } from "../../traceability/snapshot-knowledge.js";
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
      readSnapshotKnowledge(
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
        {},
      ),
    ...(snapshot.mergeInherited === undefined
      ? {}
      : { mergeInherited: snapshot.mergeInherited }),
  };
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
