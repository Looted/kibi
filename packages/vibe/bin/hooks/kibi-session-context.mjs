#!/usr/bin/env node
// session_start hook: summarize the attached Kibi KB for the model.
// Payload: { hook_event_name: "session_start", cwd, source, ... }
import {
  emitAdditionalContext,
  guardNote,
  joinParts,
  kbSchemaNotice,
  parseKibiData,
  readStdinJson,
  resolveHookWorkspace,
  runKibi,
} from "./kibi-common.mjs";
import {
  ensureGitForKibiProject,
  kbSchemaGate,
  pluginOfferSessionNote,
  recordRoute,
  sessionStartNote,
} from "./kibi-guard.mjs";

try {
  recordRoute("hook", "vibe:session-context");
  const payload = await readStdinJson();
  // The hook reads Git, which may not be on the host's PATH.
  ensureGitForKibiProject(payload);
  const workspace = resolveHookWorkspace(payload);
  const refusal = kbSchemaNotice(
    "session-start",
    workspace,
    payload,
    kbSchemaGate,
  );
  if (refusal.refused) {
    // A KB a newer Kibi wrote: the upgrade notice, and nothing built from it.
    emitAdditionalContext(refusal.notice);
  } else {
    await summarize(workspace, payload);
  }
} catch {
  // fail-open
}
process.exitCode = 0;

/**
 * @param {string} workspace
 * @param {Record<string, any> | null} payload
 */
async function summarize(workspace, payload) {
  const guard = guardNote(sessionStartNote, workspace, payload);
  const res = await runKibi(workspace, ["status", "--format", "json"]);
  if (res.code !== 0) return;
  const status = parseKibiData(res.stdout);
  if (!status || typeof status !== "object") return;
  const lines = [
    `Kibi KB attached at this workspace: branch ${String(status.branch ?? "?")}, ` +
      `${status.dirty ? "dirty" : "clean"}, ${Number(status.staleReasonCount ?? 0)} stale reason(s).`,
    "Discovery: kb_search (plain question) first, then kb_query for exact id/type/sourceFile lookups; " +
      "load the bundled skill with kb_skills {action:'load', id:'kibi-usage'} before Kibi mutations.",
  ];
  // Asked for only once the hook has something to say: a failed run stays
  // silent, and the offer is not used up unseen.
  const offer = guardNote(
    (root) => pluginOfferSessionNote(root),
    workspace,
    payload,
  );
  emitAdditionalContext(joinParts([lines.join("\n"), guard, offer]));
}
