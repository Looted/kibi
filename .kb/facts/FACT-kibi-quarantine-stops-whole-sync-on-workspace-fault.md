---
title: stops whole sync on workspace fault
status: active
fact_kind: property_value
subject_key: kibi.sync.workspace_faults
property_key: stops_whole_sync_on_workspace_fault
operator: eq
value_type: bool
value_bool: true
canonical_key: kibi.sync.workspace_faults.stops_whole_sync_on_workspace_fault.eq.true
claim_key: CLAIM-281F018103A21DFC
claim_text: 'kibi sync must stop without publishing anything on a failure of the workspace rather than of one source: unresolved Git conflicts, a branch that cannot be resolved, a legacy branch store layout or a store newer than the CLI, an engine, lock, save or publish failure, a damaged coordinate artifact, and a pending-source receipt path that escapes the workspace'
text_ref: packages/cli/src/commands/sync/discovery.ts
origin:
  kind: agent
  recorded_at: '2026-12-14T11:11:27.901Z'
id: FACT-kibi-quarantine-stops-whole-sync-on-workspace-fault
type: fact
---
