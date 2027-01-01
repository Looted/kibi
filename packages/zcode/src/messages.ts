import { sessionBriefWith } from "@getkibi/agent-core/session-brief";

// The plugin stays silent in workspaces that never opted into Kibi, so there
// is deliberately no bootstrap reminder: initialization happens only when the
// user explicitly runs the kibi-bootstrap skill or `kibi init`.
export const DIRECT_KB_EDIT_WARNING =
  "Avoid direct edits to .kb/. Use Kibi MCP tools for KB discovery and mutations so project memory stays valid.";

export const SESSION_START_CONTEXT = sessionBriefWith([
  "Kibi is active for this workspace. Keep .kb/ out of direct file edits, check kb_status whenever freshness matters, and load the kibi-usage skill (kb_skills action load) for workflow guidance.",
]);

export function freshnessReminder(dirtyPaths: readonly string[]): string {
  const preview = dirtyPaths.slice(0, 10).map((dirtyPath) => `- ${dirtyPath}`);
  const remaining = dirtyPaths.length - preview.length;
  const suffix = remaining > 0 ? [`- …and ${remaining} more`] : [];

  return [
    "Kibi freshness reminder: source, test, or documentation paths changed during this ZCode session.",
    "Before finishing, use Kibi MCP tools to resolve KB freshness or record a no-impact rationale.",
    ...preview,
    ...suffix,
  ].join("\n");
}

/** PostToolUse context after source edits: the impact check to run. */
export function postEditImpactNote(sourcePaths: readonly string[]): string {
  const sourceFiles = JSON.stringify(sourcePaths.slice(0, 10));
  return [
    `Kibi impact review: run kb_check({changed:true, sourceFiles:${sourceFiles}}) while this edit is fresh; it gives the commit gate's verdict.`,
    "Check whether the linked requirements, scenarios and tests still cover the changed behavior.",
  ].join("\n");
}

/** Most files one Stop reminder names; the rest wait for the next one. */
export const MAX_REMINDED_SOURCE_PATHS = 10;

export function impactCheckReminder(sourcePaths: readonly string[]): string {
  const preview = sourcePaths.slice(0, MAX_REMINDED_SOURCE_PATHS);
  const sourceFiles = JSON.stringify(preview);
  const remaining = sourcePaths.length - preview.length;
  const suffix = remaining > 0 ? [`- …and ${remaining} more`] : [];

  return [
    "Kibi impact reminder: source paths changed during this ZCode session.",
    `Run kb_check({changed:true, sourceFiles:${sourceFiles}}) before finishing; findings with blocks:"commit" stop the commit.`,
    "Review symbol granularity and semantic review of linked requirements/tests before stopping.",
    ...preview.map((sourcePath) => `- ${sourcePath}`),
    ...suffix,
  ].join("\n");
}
