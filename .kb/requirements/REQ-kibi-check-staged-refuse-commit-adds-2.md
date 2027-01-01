---
title: The staged check refuses a key-shaped or clause-numbered fact title
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2027-01-01T00:19:57.822Z'
  approved_by: maintainer
  ref: Owner's decision on 2027-01-01 16:23:57Z (decision card "Approve the PR's 10 new Kibi rules as written?", chosen "Approve all 10")
rationale: A title such as a key and a number says nothing of what the fact claims, so search results and checks cannot be read.
semantic_text: kibi check --staged must refuse a commit that adds or retitles a fact with a title that names a key and a value or a clause number.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 96d916afb46fadd482f35cbc28c699bd03328e5d50ca19614a792ddf07e875e7
semantic_inventory:
  - claim_key: CLAIM-99ED6F11788A31B0
    claim_text: kibi check --staged must refuse a commit that adds or retitles a fact with a title that names a key and a value or a clause number
    role: normative
    status: modeled
    span:
      start: 0
      end: 130
    subjects:
      - kibi.gate.fact_title
logic_claims:
  - CLAIM-99ED6F11788A31B0
id: REQ-kibi-check-staged-refuse-commit-adds-2
type: req
required_evidence: tested
---
kibi check --staged must refuse a commit that adds or retitles a fact with a title that names a key and a value or a clause number.

## Context

A title such as a key and a number says nothing of what the fact claims, so search results and checks cannot be read.
