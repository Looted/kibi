import type { GitChangeSnapshot } from "../../traceability/git-change-snapshot.js";
import { readSnapshotKnowledge } from "../../traceability/snapshot-knowledge.js";
import type { KibiImpactDiagnostic } from "../../traceability/staged-diagnostics.js";
import {
  SIBLING_REVIEWS_DIR,
  createSiblingRuleDiagnostics,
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
    readRequirementText: (requirement) => showHead(requirement.source),
    readReview: showHead,
    ...siblingReviewListing(snapshot),
  });
}

/** The gate option that lists the verdict files of a snapshot's head tree. */
export function siblingReviewListing(
  snapshot: Pick<GitChangeSnapshot, "readGit" | "headTree">,
): { listReviews: () => string[] } {
  return { listReviews: () => listSnapshotReviews(snapshot) };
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
