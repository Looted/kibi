---
title: '`kibi supersede` must write nothing until the caller sends the hash of the plan it returned'
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-16T15:04:06.218Z'
rationale: A supersede is a rewrite of several records at once, so the caller must see the whole plan and approve its hash before any of it is written.
semantic_text: '`kibi supersede` must write nothing until the caller sends the hash of the plan it returned.'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 133e8ab4e257d691ab10867698044307a11eb07e7058f95eb995f62b43139e95
semantic_inventory:
  - claim_key: CLAIM-C462C8D4EF38D8FF
    claim_text: '`kibi supersede` must write nothing until the caller sends the hash of the plan it returned'
    role: normative
    status: modeled
    span:
      start: 0
      end: 91
logic_claims:
  - CLAIM-C462C8D4EF38D8FF
id: REQ-kibi-supersede-write-nothing-until-caller
type: req
required_evidence: tested
---
`kibi supersede` must write nothing until the caller sends the hash of the plan it returned.

## Context

A supersede is a rewrite of several records at once, so the caller must see the whole plan and approve its hash before any of it is written.
