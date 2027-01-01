---
title: kibi check --staged must report a staged requirement that supersedes another without a Why this changed section of at least twelve words, as kibi check does
status: open
firmness: default
origin:
  kind: agent
  ref: 'Owner decision 2026-12-17: asked "Approve the 17 new requirements the bug-hunt fixes add?", answered "Approve all 17".'
  approved_by: maintainer
  recorded_at: '2026-12-17T08:10:11.598Z'
rationale: The commit gate let such a requirement through and the CI check failed it afterwards, so the missing reason was found only after the commit.
semantic_text: kibi check --staged must report a staged requirement that supersedes another without a Why this changed section of at least twelve words, as kibi check does.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: ee0b6ada90a80eb94629daeffec460771f68675f801d4db4297dfef4e92fd999
semantic_inventory:
  - claim_key: CLAIM-54754341FF15790A
    claim_text: kibi check --staged must report a staged requirement that supersedes another without a Why this changed section of at least twelve words, as kibi check does
    role: normative
    status: modeled
    span:
      start: 0
      end: 156
logic_claims:
  - CLAIM-54754341FF15790A
id: REQ-kibi-check-staged-report-staged-requirement
type: req
semantic_clauses:
  - kibi check --staged must report a staged requirement that supersedes another without a Why this changed section of at least twelve words, as kibi check does.
required_evidence: tested
---
kibi check --staged must report a staged requirement that supersedes another without a Why this changed section of at least twelve words, as kibi check does.

## Context

The commit gate let such a requirement through and the CI check failed it afterwards, so the missing reason was found only after the commit.
