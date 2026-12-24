---
title: The shared workspace ownership check must resolve symlinks and must not own a file below a nested Git checkout or Kibi workspace.
status: active
fact_kind: property_value
subject_key: kibi.agent_core.workspace_ownership
property_key: files_owned_below_a_nested_boundary_or_through_an_unresolved_symlink
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-10533CD7B347B423
claim_text: The shared workspace ownership check must resolve symlinks and must not own a file below a nested Git checkout or Kibi workspace.
text_ref: REQ-shared-workspace-ownership-check-resolve-symlinks
origin:
  kind: agent
  recorded_at: '2026-12-23T22:50:11.667Z'
id: FACT-workspace-ownership-misjudged-files
type: fact
---
Counts files the check calls the workspace's own although, with symlinks resolved, they lie outside it or below a nested Git checkout or Kibi workspace; zero means only the workspace's own files count.