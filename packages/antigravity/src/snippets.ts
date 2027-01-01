/**
 * Antigravity wording around the shared progressive-disclosure snippets.
 *
 * The file snippet itself (requirements, what the lead requirement must keep
 * true, the decision behind it, tests, and the next-layer calls) is built by
 * kibi-agent-core so every host adapter shows the same projection; this module
 * keeps only the Antigravity session, search, and stop messages.
 */

export {
  captureReminder,
  claimSignoffReminder,
  claimStopDecisionNote,
  claimWaitingNote,
  firmEditNotice,
  isRequirementUpsert,
  markDecisionFlag,
  ruleCaptureTemplate,
  rulePromptNote,
  signoffReminder,
  startDecisionSession,
  statedReason,
  statedRule,
} from "@getkibi/agent-core/decision-guard";
import { sessionBriefWith } from "@getkibi/agent-core/session-brief";
import { MAX_REMINDER_PATHS } from "@getkibi/agent-core/snippets";
export {
  type LineRange,
  MAX_SNIPPET_CHARS,
  type SnippetInput,
  editFocus,
  MAX_REMINDER_PATHS,
  claimDownstreamNote,
  downstreamEditNote,
  editKnowledgeUpdate,
  fileKnowledgeSnippet,
  focusUpdate,
  focusedSymbols,
  unownedSourceNote,
  unreadableManifestNote,
  snippetBudgetWith,
  withDownstreamNote,
} from "@getkibi/agent-core/snippets";

export function searchTip(linkedFileCount: number): string {
  return `Kibi tip: this repository records requirements, scenarios, decisions, and code ownership in a Kibi knowledge base (${linkedFileCount} source files have requirement-linked symbols). For intent questions — why code exists, what it must do — kb_search answers from that knowledge, naming the governing requirements, facts, decisions and tests; kb_query({sourceFile:"<path>"}) lists what a file implements.`;
}

export const DIRECT_KB_ACCESS_NOTE =
  "Kibi: .kb/ holds Kibi-managed knowledge. kb_query/kb_search read it and kb_upsert writes it while keeping the branch store, relationships, and validation consistent; direct file reads miss relationships and direct edits bypass validation.";

export function sessionStartContext(linkedFileCount: number): string {
  return sessionBriefWith([
    `Kibi hooks show requirement snippets for the ${linkedFileCount} linked source files and ask before edits to firm requirements. MCP tools: kb_* (server: antigravity_kibi); CLI peer: \`npx --no-install kibi <route> --input -\`. Guidance: the kibi-usage skill.`,
  ]);
}

export function stopReminder(paths: readonly string[]): string {
  const shown = paths.slice(0, MAX_REMINDER_PATHS);
  const more =
    paths.length > shown.length ? ` +${paths.length - shown.length}` : "";
  return [
    `Kibi: ${paths.length} source ${paths.length === 1 ? "file" : "files"} changed this session without a Kibi impact check: ${shown.join(", ")}${more}.`,
    `kb_check({changed:true, sourceFiles:${JSON.stringify(shown)}}) gives the commit gate's verdict on ${paths.length === 1 ? "it" : "them"}: each finding says whether it blocks the commit. If the change has no KB impact, a one-line no-impact rationale in the final report closes this out.`,
  ].join("\n");
}
