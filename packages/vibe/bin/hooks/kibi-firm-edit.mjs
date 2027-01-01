#!/usr/bin/env node
// pre_tool hook for edit tools, shell commands and pull request tools. A call
// that opens a pull request is refused while an assumption is open. An edit of code that implements a current
// firm requirement is held once, before it lands, with the requirement's
// statement (and anything that puts it in doubt) and the review input: the
// Vibe form of the question the other hosts ask before such an edit. A keeps
// receipt recorded after that lets the retry of the same edit through.
// Payload: { hook_event_name: "pre_tool", tool_name, tool_input, cwd, session_id, ... }
// Fails open: any error lets the edit run.
import {
  guardNote,
  kbRefused,
  readStdinJson,
  resolveHookWorkspace,
} from "./kibi-common.mjs";
import {
  ensureGitForKibiProject,
  firmEditBeforeReason,
  kbSchemaGate,
  pullRequestBeforeReason,
  recordRoute,
} from "./kibi-guard.mjs";

try {
  recordRoute("hook", "vibe:firm-edit");
  const payload = await readStdinJson();
  // The hook reads Git, which may not be on the host's PATH.
  ensureGitForKibiProject(payload);
  const workspace = resolveHookWorkspace(payload);
  // A KB a newer Kibi wrote holds nothing this build can judge an edit by.
  if (kbRefused(workspace, payload, kbSchemaGate)) process.exit(0);
  const reason =
    guardNote(pullRequestBeforeReason, workspace, payload) ??
    guardNote(firmEditBeforeReason, workspace, payload);
  if (reason)
    process.stdout.write(`${JSON.stringify({ decision: "deny", reason })}\n`);
} catch {
  // fail-open
}
process.exitCode = 0;
