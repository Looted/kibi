---
title: The doctor Host plugins check compares every host that has a plugin version to read
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-17T16:06:16.274Z'
  ref: Maintainer decision, 2026-12-17, approving this statement as worded.
  approved_by: maintainer
rationale: The check was titled for all hosts but only compared OpenCode, so a stale Codex or Cursor plugin passed it silently.
semantic_text: The doctor Host plugins check must compare the installed plugin version with the CLI version for every host that has an installed plugin version to read.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f7d950e61a7ea084e089211be21dc4e9d8566ee1fb9c5c43124438a591794f87
semantic_inventory:
  - claim_key: CLAIM-6AA2E3B82F34EDA9
    claim_text: The doctor Host plugins check must compare the installed plugin version with the CLI version for every host that has an installed plugin version to read
    role: normative
    status: modeled
    span:
      start: 0
      end: 152
logic_claims:
  - CLAIM-6AA2E3B82F34EDA9
id: REQ-doctor-host-plugins-check-compare-installed
type: req
semantic_clauses:
  - The doctor Host plugins check must compare the installed plugin version with the CLI version for every host that has an installed plugin version to read.
required_evidence: tested
---
The doctor Host plugins check must compare the installed plugin version with the CLI version for every host that has an installed plugin version to read.

## Context

The check was titled for all hosts but only compared OpenCode, so a stale Codex or Cursor plugin passed it silently. It also names the hosts it does not version-check (Claude, ZCode, Antigravity, Vibe), which have no installed plugin version to read.
