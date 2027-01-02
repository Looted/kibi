#!/usr/bin/env node
// pre_agent hook: the rule note for a prompt that reads as a rule (with the
// person's reason when the prompt gives one). Like the other hosts, it does
// not search the KB for the prompt: requirements reach the agent next to the
// code, when it reads, searches or edits it (kibi-file-context, kibi-firm-edit).
// Payload: { hook_event_name: "pre_agent", prompt, cwd, ... }
import {
  emitAdditionalContext,
  guardNote,
  kbSchemaNotice,
  readStdinJson,
  resolveHookWorkspace,
} from "./kibi-common.mjs";
import {
  ensureGitForKibiProject,
  kbSchemaGate,
  promptNote,
  recordRoute,
} from "./kibi-guard.mjs";

try {
  recordRoute("hook", "vibe:prompt-context");
  const payload = await readStdinJson();
  // The hook reads Git, which may not be on the host's PATH.
  ensureGitForKibiProject(payload);
  const prompt = String(payload?.prompt ?? "").trim();
  if (!prompt) process.exit(0);
  const workspace = resolveHookWorkspace(payload);
  const refusal = kbSchemaNotice("prompt", workspace, payload, kbSchemaGate);
  // A KB a newer Kibi wrote: the upgrade notice once, and nothing built from it.
  emitAdditionalContext(
    refusal.refused
      ? refusal.notice
      : guardNote(promptNote, workspace, payload),
  );
} catch {
  // fail-open
}
process.exitCode = 0;
