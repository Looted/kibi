import type { HostSourceAnalysisResultV2 } from "../plugins/source-analysis-service.js";
import type { SourceChangeAnalysis } from "../plugins/source-change-analysis.js";
import {
  type DeletionHunk,
  type StagedPath,
  parseDeletions,
} from "./git-staged.js";
import { IMPACT_POLICY_PATH } from "./impact-review.js";

/** What an analyzer says where a macro keeps it from reading. */
const MACRO_UNREAD = "TREESITTER_MACRO_UNREAD";

type Place = Readonly<{
  startLine: number;
  endLine: number;
  message: string;
  /** The lines of the place as written. */
  text: string;
}>;

/** A place a commit changes, and the analysis that reported it. */
export type ChangedMacroPlace = Place &
  Readonly<{ path: string; analysis: HostSourceAnalysisResultV2 }>;

function placesOf(
  analysis: HostSourceAnalysisResultV2 | null | undefined,
  content: string | undefined,
): Place[] {
  if (!analysis || content === undefined) return [];
  const lines = content.split("\n");
  return analysis.diagnostics.flatMap(({ code, range, message }) => {
    if (code !== MACRO_UNREAD || range === undefined) return [];
    const { startLine } = range;
    // A range that ends before the first column of a line stops above it.
    const endLine =
      range.endColumn === 0 && range.endLine > startLine
        ? range.endLine - 1
        : range.endLine;
    const text = lines.slice(startLine - 1, endLine).join("\n");
    return [{ startLine, endLine, message, text }];
  });
}

/**
 * Whether a staged line of the file, added or removed, is in the place. Lines
 * removed just above or below it were in it where they were in one of the
 * committed places.
 */
function touches(
  { startLine, endLine }: Place,
  file: StagedPath,
  removed: readonly DeletionHunk[],
  committed: readonly Place[],
): boolean {
  return (
    file.hunkRanges.some(
      (hunk) => startLine <= hunk.end && hunk.start <= endLine,
    ) ||
    removed.some(
      ({ after, oldStart, oldCount }) =>
        startLine - 1 <= after &&
        after <= endLine &&
        ((startLine <= after && after < endLine) ||
          committed.some(
            (place) =>
              place.startLine < oldStart + oldCount &&
              oldStart <= place.endLine,
          )),
    )
  );
}

/**
 * The places a macro keeps Kibi from reading that this change changes. A place
 * whose lines stand in the committed file as such a place only moved.
 */
export function changedMacroPlaces(
  inventory: readonly StagedPath[],
  analyses: ReadonlyMap<string, SourceChangeAnalysis>,
): ChangedMacroPlace[] {
  return inventory.flatMap((file) => {
    const change = analyses.get(file.path);
    const analysis = change?.after;
    const places = placesOf(analysis, file.content);
    if (!analysis || places.length === 0) return [];
    const before = placesOf(change?.before, file.previousContent);
    const committed = before.map((place) => place.text);
    const taken = (text: string): boolean => {
      const at = committed.indexOf(text);
      if (at >= 0) committed.splice(at, 1);
      return at >= 0;
    };
    const removed = parseDeletions(file.diffText ?? "");
    // Untouched places take their committed text first, so that a copy of
    // one is new.
    const changed = places.filter((place) => {
      const touched = touches(place, file, removed, before);
      if (!touched) taken(place.text);
      return touched;
    });
    return changed
      .filter((place) => !taken(place.text))
      .map((place) => ({ ...place, path: file.path, analysis }));
  });
}

/** What blocks, where, and what lets the author go on. */
export function describeMacroPlaces(
  places: readonly ChangedMacroPlace[],
): string {
  const found = places.map(({ path, startLine, endLine, message }) => {
    const lines =
      startLine === endLine
        ? `line ${startLine}`
        : `lines ${startLine}-${endLine}`;
    return `  ${path} ${lines}: ${message}`;
  });
  const allowances = [
    ...new Set(
      places.flatMap(({ analysis }) =>
        analysis.diagnostics.map(
          ({ code }) =>
            `  ${JSON.stringify({
              providerId: analysis.providerId,
              providerFingerprint: `sha256:${analysis.providerFingerprint}`,
              diagnosticCode: code,
            })}`,
        ),
      ),
    ),
  ];
  return [
    "This change edits code Kibi cannot read because of a macro:",
    ...found,
    "Leave those lines as they are, or write them so that Kibi can read them, or have the change reviewed:",
    `an authored impact review (kb_prepare_impact_review, then kb_author_impact_review) under the ${IMPACT_POLICY_PATH} of the base branch,`,
    "whose allowedPartial lists each of these with the same limitationClass:",
    ...allowances,
  ].join("\n");
}
