---
title: kibi sync stops the whole sync on a workspace fault (subject)
status: active
fact_kind: subject
subject_key: kibi.sync.workspace_faults
canonical_key: kibi.sync.workspace_faults
text_ref: packages/cli/src/commands/sync/discovery.ts
origin:
  kind: agent
  recorded_at: '2026-12-14T11:11:25.641Z'
id: FACT-kibi-sync-workspace-faults-subject
type: fact
---
The failures of the workspace rather than of one source that still stop the whole kibi sync and publish nothing: unresolved Git conflicts, a branch that cannot be resolved, a legacy branch store layout or a store newer than the CLI, engine, lock, save or publish failures, a damaged coordinate artifact, and a pending-source receipt path that escapes the workspace. They are not quarantined because no store could be trusted after them.