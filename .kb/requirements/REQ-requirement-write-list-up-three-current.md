---
title: Writes show the closest requirements and shared proofs, never refusing
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-31T21:53:43.156Z'
  approved_by: maintainer
  ref: Owner's decision on 2027-01-01 16:23:57Z (decision card "Approve the PR's 10 new Kibi rules as written?", chosen "Approve all 10")
rationale: Duplicate and overlapping rules are found while writing only when the closest ones are shown, and search is too often wrong about overlap to judge it.
semantic_text: A write that creates a requirement must list up to three current requirements closest to its statement or say the list was skipped for time, and a write that links a scenario or test to four or more current requirements must be warned about, without refusing either.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 7474e8cdc52066762ff2677875b3a1bc3b23fbca31b9b5826fb7e6ba533c38dc
semantic_inventory:
  - claim_key: CLAIM-95C8C774D4F6F1CF
    claim_text: A write that creates a requirement must list up to three current requirements closest to its statement or say the list was skipped for time
    role: normative
    status: modeled
    span:
      start: 0
      end: 139
    subjects:
      - kibi.write.overlap_hints
  - claim_key: CLAIM-0702004D0A1BFCF5
    claim_text: a write that links a scenario or test to four or more current requirements must be warned about, without refusing either
    role: normative
    status: modeled
    span:
      start: 145
      end: 265
    subjects:
      - kibi.write.overlap_hints
logic_claims:
  - CLAIM-95C8C774D4F6F1CF
  - CLAIM-0702004D0A1BFCF5
id: REQ-requirement-write-list-up-three-current
type: req
required_evidence: tested
---
A write that creates a requirement must list up to three current requirements closest to its statement or say the list was skipped for time, and a write that links a scenario or test to four or more current requirements must be warned about, without refusing either.

## Context

Duplicate and overlapping rules are found while writing only when the closest ones are shown, and search is too often wrong about overlap to judge it.
