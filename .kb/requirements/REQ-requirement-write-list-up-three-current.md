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
semantic_text: A requirement write must list up to three current requirements that search puts closest to its statement, and a write that links a scenario or test to four or more current requirements must be warned about, without refusing either.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 2c0af056f8e12335da766da4e2b986769e1ef74456957d3aea2dd3a7b5e6918f
semantic_inventory:
  - claim_key: CLAIM-DFAFA2E6297296AF
    claim_text: A requirement write must list up to three current requirements that search puts closest to its statement
    role: normative
    status: modeled
    span:
      start: 0
      end: 104
    subjects:
      - kibi.write.overlap_hints
  - claim_key: CLAIM-0702004D0A1BFCF5
    claim_text: a write that links a scenario or test to four or more current requirements must be warned about, without refusing either
    role: normative
    status: modeled
    span:
      start: 110
      end: 230
    subjects:
      - kibi.write.overlap_hints
logic_claims:
  - CLAIM-DFAFA2E6297296AF
  - CLAIM-0702004D0A1BFCF5
id: REQ-requirement-write-list-up-three-current
type: req
required_evidence: tested
---
A requirement write must list up to three current requirements that search puts closest to its statement, and a write that links a scenario or test to four or more current requirements must be warned about, without refusing either.

## Context

Duplicate and overlapping rules are found while writing only when the closest ones are shown, and search is too often wrong about overlap to judge it.
