import type { ProjectKibiConfig } from "@getkibi/plugin-sdk";
import type { ExtractionResult } from "../../extractors/markdown.js";
import {
  createMaintenanceSourceAnalysisService,
  readSnapshotSourceConfig,
} from "../../plugins/maintenance-source-analysis.js";
import type { SourceAnalysisService } from "../../plugins/source-analysis-service.js";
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
    Pick<
      Partial<GitChangeSnapshot>,
      "mergeInherited" | "mergeParentTrees" | "readBlobs"
    >,
  workspaceRoot: string = process.cwd(),
): {
  listReviews: () => string[];
  readBaseReview: (file: string) => string | undefined;
  readBaseFile: (file: string) => string | undefined;
  readHeadFile: (file: string) => string | undefined;
  readMergedKnowledge: () => ExtractionResult[][];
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
  let service: SourceAnalysisService | undefined;
  const analysis = (): SourceAnalysisService => {
    service ??= createMaintenanceSourceAnalysisService(
      workspaceRoot,
      sourceConfig(snapshot),
    );
    return service;
  };
  return {
    listReviews: () => listSnapshotReviews(snapshot),
    readBaseReview: readBase,
    // The files' text, to tell a rename from new code that replaces a symbol.
    readBaseFile: readBase,
    readHeadFile: show(snapshot.headTree),
    // What each merged side holds is not new in the merge; a side whose
    // knowledge cannot be read adds nothing, so its links stay judged.
    readMergedKnowledge: () =>
      (snapshot.mergeParentTrees ?? []).flatMap((tree) => {
        try {
          return [
            readSnapshotKnowledge(
              snapshot.readGit,
              tree,
              snapshot.readBlobs as GitChangeSnapshot["readBlobs"],
            ),
          ];
        } catch {
          return [];
        }
      }),
    // The declarations the project's source analysis reads (its plugins, from
    // the base tree's configuration), else the built-in analysis: a rename is
    // judged on its own declaration, and a language neither reads on the file.
    declarationsOf: (file, content) =>
      extractSymbolsFromStagedFileAsync(
        { path: file, status: "A", content, hunkRanges: [] },
        undefined,
        { analyzeText: (name, text) => analysis().analyzeTextV2(name, text) },
      ),
    ...(snapshot.mergeInherited === undefined
      ? {}
      : { mergeInherited: snapshot.mergeInherited }),
  };
}

/** The project's source-analysis configuration, from the base tree; none when it cannot be read. */
function sourceConfig(
  snapshot: Pick<GitChangeSnapshot, "readGit" | "headTree" | "baseTree">,
): ProjectKibiConfig {
  try {
    return readSnapshotSourceConfig(
      snapshot as GitChangeSnapshot,
      snapshot.baseTree,
    );
  } catch {
    // An unreadable configuration activates no plugin: the built-in analysis.
    return {};
  }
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
