---
title: A file of another checkout counts as the workspace's own
status: active
fact_kind: property_value
subject_key: kibi.agent_core.workspace_ownership
property_key: files_owned_below_a_nested_boundary_or_through_an_unresolved_symlink
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-23T22:59:02.246Z'
id: FACT-NEG-workspace-ownership-misjudged-files
type: fact
---
A path lies below a nested worktree, repository or Kibi workspace, or a symlink leads there or out of the workspace; calling it owned would count another checkout's edit.