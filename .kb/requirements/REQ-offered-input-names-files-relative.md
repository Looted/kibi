---
title: A call Kibi offers back names workspace files relative to the workspace
status: open
tags:
  - strict-modeling
  - confidence:0.95
  - confidence-band:high
  - provenance:mcp-kibi-model-requirement
  - lane:strict
semantic_text: An input of a call Kibi offers back must name each file inside the workspace by its workspace-relative path.
semantic_clauses:
  - An input of a call Kibi offers back must name each file inside the workspace by its workspace-relative path.
priority: must
firmness: default
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-29, choosing "Approve this rule" for the statement: "An input of a call Kibi offers back must name each file inside the workspace by its workspace-relative path."'
  approved_by: maintainer
  recorded_at: '2026-12-29T19:36:35.000Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: b59423825a6b4d2aec3abc9715364ec932d7a0816b1260414be922a86963adcb
semantic_inventory:
  - claim_key: CLAIM-B8EA75BF051FCE9F
    claim_text: An input of a call Kibi offers back must name each file inside the workspace by its workspace-relative path
    role: normative
    status: modeled
    span:
      start: 0
      end: 107
logic_claims:
  - CLAIM-B8EA75BF051FCE9F
id: REQ-offered-input-names-files-relative
type: req
required_evidence: tested
---
An input of a call Kibi offers back must name each file inside the workspace by its workspace-relative path.

## Context

A suggested next step that repeats the caller's absolute path fails in another checkout, worktree or copy of the repository: the path then lies outside that workspace, so the offered call is refused.

Four spellings stay as they were sent: a path under a `plan`, whose hash covers its text; on systems where `/` separates folders, a path with a backslash, which is part of a file name there; the workspace folder itself; and a path that reaches the workspace through a symbolic link, which writes refuse anyway.
