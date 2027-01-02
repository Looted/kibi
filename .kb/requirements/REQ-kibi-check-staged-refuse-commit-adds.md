---
title: The staged check refuses a cut requirement title
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2027-01-01T00:18:52.647Z'
  approved_by: maintainer
  ref: Owner's decision on 2027-01-01 16:23:57Z (decision card "Approve the PR's 10 new Kibi rules as written?", chosen "Approve all 10")
rationale: A cut title hides what the rule says from every later reader, and the commit is the last point where its writer still holds the context.
semantic_text: kibi check --staged must refuse a commit that adds or retitles a requirement with a title that ends in an ellipsis.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 05b3ea24d0ab9a6daa3c4eabb342419811edd9a0086eb85b84d373677b62fb05
semantic_inventory:
  - claim_key: CLAIM-ECDBAEED64E6102A
    claim_text: kibi check --staged must refuse a commit that adds or retitles a requirement with a title that ends in an ellipsis
    role: normative
    status: modeled
    span:
      start: 0
      end: 114
    subjects:
      - kibi.gate.requirement_title
logic_claims:
  - CLAIM-ECDBAEED64E6102A
id: REQ-kibi-check-staged-refuse-commit-adds
type: req
required_evidence: tested
---
kibi check --staged must refuse a commit that adds or retitles a requirement with a title that ends in an ellipsis.

## Context

A cut title hides what the rule says from every later reader, and the commit is the last point where its writer still holds the context.
