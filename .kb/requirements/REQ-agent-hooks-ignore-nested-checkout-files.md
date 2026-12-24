---
title: Agent host hooks ignore files of a checkout nested in the workspace
status: open
tags:
  - hooks
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-23, on the listed rule wordings: "Approve all as listed".'
  approved_by: maintainer
  recorded_at: '2026-12-23T08:21:03.982Z'
rationale: A worktree or sub-repository is another checkout with its own knowledge and commit gate, so notes and reminders of the enclosing workspace would be about the wrong requirements.
semantic_text: Agent host hooks must not count a file below a nested Git checkout or Kibi workspace as a file of the enclosing workspace.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 18755b54e9b5eb75c7a0ae08338050bf101c138d42cd363de4600f27d97d436e
semantic_inventory:
  - claim_key: CLAIM-B59E9334B41F9F90
    claim_text: Agent host hooks must not count a file below a nested Git checkout or Kibi workspace as a file of the enclosing workspace
    role: normative
    status: modeled
    span:
      start: 0
      end: 121
logic_claims:
  - CLAIM-B59E9334B41F9F90
id: REQ-agent-hooks-ignore-nested-checkout-files
type: req
pair_reviews:
  - with: REQ-shared-workspace-ownership-check-resolve-symlinks
    verdict: no_conflict
    separated_by: the host hooks (what they count), as against the shared ownership check (which files it owns); both exclude the same nested files
    claims:
      - CLAIM-B59E9334B41F9F90
      - CLAIM-10533CD7B347B423
    origin:
      kind: agent
approved_by: maintainer
semantic_clauses:
  - Agent host hooks must not count a file below a nested Git checkout or Kibi workspace as a file of the enclosing workspace.
required_evidence: tested
---
Agent host hooks must not count a file below a nested Git checkout or Kibi workspace as a file of the enclosing workspace.

## Context

A worktree or sub-repository is another checkout with its own knowledge and commit gate, so notes and reminders of the enclosing workspace would be about the wrong requirements.
