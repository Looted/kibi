---
title: The staged evidence floor gives the same findings with or without the store-copy skip, for every requirement document name
status: open
firmness: default
origin:
  kind: agent
  ref: 'Owner decision 2026-12-17: asked "Approve the 17 new requirements the bug-hunt fixes add?", answered "Approve all 17".'
  approved_by: maintainer
  recorded_at: '2026-12-17T08:10:31.710Z'
rationale: The skip ruled out a requirement whose document file name differed from its id, so a commit that lowered that requirement below its evidence floor passed the commit gate.
semantic_text: The staged evidence floor must give the same findings whether or not the staged check skips copying the synced store, for every requirement document file name.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 5f72043b47ff9e63a50ba07e64e09997eead7014924b96d35dfca33d9dab5c26
semantic_inventory:
  - claim_key: CLAIM-B943F93379574E88
    claim_text: The staged evidence floor must give the same findings whether or not the staged check skips copying the synced store, for every requirement document file name
    role: normative
    status: modeled
    span:
      start: 0
      end: 158
logic_claims:
  - CLAIM-B943F93379574E88
id: REQ-staged-evidence-floor-give-same-findings
type: req
priority: must
required_evidence: tested
tags:
  - check
  - staged
  - evidence-floor
---
The staged evidence floor must give the same findings whether or not the staged check skips copying the synced store, for every requirement document file name.

## Context

The skip ruled out a requirement whose document file name differed from its id, so a commit that lowered that requirement below its evidence floor passed the commit gate.
