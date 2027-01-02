---
title: The staged check refuses a hand-written title change to a firm decision
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-31T22:18:45.762Z'
  approved_by: maintainer
  ref: Owner's decision on 2027-01-01 16:23:57Z (decision card "Approve the PR's 10 new Kibi rules as written?", chosen "Approve all 10")
rationale: A title is part of what the rule says, and a file edited by hand reaches the commit without passing the write-time guard.
semantic_text: kibi check --staged must refuse a commit that changes the title of a firm requirement or ADR without new human words.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 230dd1c8fc41b9183b86955237130cc01e7d695faa32be1ea14741230026059e
semantic_inventory:
  - claim_key: CLAIM-C5BE410191678DA6
    claim_text: kibi check --staged must refuse a commit that changes the title of a firm requirement or ADR without new human words
    role: normative
    status: modeled
    span:
      start: 0
      end: 116
    subjects:
      - kibi.gate.firm_title
logic_claims:
  - CLAIM-C5BE410191678DA6
id: REQ-kibi-check-staged-refuse-commit-changes
type: req
required_evidence: tested
---
kibi check --staged must refuse a commit that changes the title of a firm requirement or ADR without new human words.

## Context

A title is part of what the rule says, and a file edited by hand reaches the commit without passing the write-time guard.
