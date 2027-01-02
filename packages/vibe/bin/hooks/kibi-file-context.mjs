#!/usr/bin/env node
// post_tool hook. After read_file, grep or bash: the requirement rows for the
// code the call put in view, each requirement once per session (the shared
// read-context composer). After an edit: the firm-requirement notice and the
// Kibi entities linked to the edited file, so the model sees which
// requirement it implements and what must stay true.
// Payload: { hook_event_name: "post_tool", tool_name, tool_input, tool_status, cwd, ... }
import { resolve } from "node:path";
import {
  clip,
  emitAdditionalContext,
  guardNote,
  joinParts,
  kbRefused,
  parseKibiData,
  readStdinJson,
  resolveHookWorkspace,
  runKibi,
  toRepoRelative,
} from "./kibi-common.mjs";
import {
  ensureGitForKibiProject,
  isReadTool,
  kbSchemaGate,
  postEditNote,
  readRowsNote,
  recordRoute,
  workspaceRelative,
} from "./kibi-guard.mjs";

try {
  recordRoute("hook", "vibe:file-context");
  const payload = await readStdinJson();
  // The hook reads Git, which may not be on the host's PATH.
  ensureGitForKibiProject(payload);
  if (payload?.tool_status !== "success") process.exit(0);
  const workspace = resolveHookWorkspace(payload);
  if (kbRefused(workspace, payload, kbSchemaGate)) process.exit(0);
  if (isReadTool(payload?.tool_name)) {
    const tool = String(payload?.tool_name ?? "").replace(/^file_system\./, "");
    const parts = [guardNote(readRowsNote, workspace, payload)];
    if (tool === "bash") {
      parts.push(guardNote(postEditNote, workspace, payload));
    }
    emitAdditionalContext(joinParts(parts));
  } else {
    await editContext(payload, workspace);
  }
} catch {
  // fail-open
}
process.exitCode = 0;

/**
 * @param {Record<string, any> | null} payload
 * @param {string} workspace
 */
async function editContext(payload, workspace) {
  /** @type {Record<string, any>} */
  const input = payload?.tool_input ?? {};
  const file =
    input.file_path ?? input.path ?? input.new_path ?? input.newFilePath;
  // After an edit: the firm-requirement notice and the rule-capture
  // template, ahead of the linked entities. The guard reads the edit's own
  // paths, so it runs before (and independently of) the entity lookup.
  const guard = guardNote(postEditNote, workspace, payload);
  // A relative tool path is relative to the folder the tool ran in. A file of
  // a nested checkout is not this workspace's to look up.
  const named = toRepoRelative(file, workspace, payload?.cwd);
  const rel = named && workspaceRelative(workspace, resolve(workspace, named));
  /** @type {string[]} */
  let lines = [];
  if (rel) {
    const res = await runKibi(workspace, ["query", "--input", "-"], {
      sourceFile: rel,
      limit: 10,
    });
    const data = res.code === 0 ? parseKibiData(res.stdout) : null;
    /** @type {Array<{ id: string, type: string, status: string, title: string }>} */
    const entities = Array.isArray(data?.entities) ? data.entities : [];
    lines = entities
      .slice(0, 8)
      .map((e) => `- ${e.id} (${e.type}, ${e.status}): ${clip(e.title, 140)}`);
  }
  emitAdditionalContext(
    joinParts([
      guard,
      lines.length === 0
        ? undefined
        : `Kibi entities linked to ${rel}:\n${lines.join("\n")}`,
    ]),
  );
}
