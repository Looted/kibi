---
title: The shared workspace ownership check must resolve symlinks and must not own a file below a nested Git checkout or Kibi workspace
status: open
firmness: default
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-23, on the listed rule wordings: "Approve all as listed".'
  approved_by: maintainer
  recorded_at: '2026-12-23T07:59:44.763Z'
rationale: A hook of an outer checkout must not count edits made in a worktree or sub-repository, and a symlinked path names the same file.
semantic_text: The shared workspace ownership check must resolve symlinks and must not own a file below a nested Git checkout or Kibi workspace.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 7761aee9742ce05a734524496f836f64c3b69d5db883dfb6a9806947aba45f22
semantic_inventory:
  - claim_key: CLAIM-10533CD7B347B423
    claim_text: The shared workspace ownership check must resolve symlinks and must not own a file below a nested Git checkout or Kibi workspace
    role: normative
    status: modeled
    span:
      start: 0
      end: 128
    subjects:
      - kibi.agent_core.workspace_ownership
logic_claims:
  - CLAIM-10533CD7B347B423
id: REQ-shared-workspace-ownership-check-resolve-symlinks
type: req
approved_by: maintainer
required_evidence: tested
---
The shared workspace ownership check must resolve symlinks and must not own a file below a nested Git checkout or Kibi workspace.

## Context

A hook of an outer checkout must not count edits made in a worktree or sub-repository, and a symlinked path names the same file.
