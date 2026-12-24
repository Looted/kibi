---
title: An ADR's proposition ledger is held to its statement
status: open
priority: should
semantic_text: Kibi must refuse an ADR proposition ledger that does not match the statement of that ADR.
rationale: An ADR is graded from the claims its ledger lists, so a ledger that lags behind the statement would report words proved that nothing proved.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: a54d77323456c96068f92ea0ee7ccd0d0daf5d7fc31ad8285938eb4a31ec43b9
semantic_inventory:
  - claim_key: CLAIM-C59538F93478E205
    claim_text: Kibi must refuse an ADR proposition ledger that does not match the statement of that ADR
    role: normative
    status: modeled
    span:
      start: 0
      end: 88
logic_claims:
  - CLAIM-C59538F93478E205
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-24, on the new rule for ADR ledgers: "Approve the rule".'
  approved_by: maintainer
  recorded_at: '2026-12-24T08:50:46.732Z'
id: REQ-kibi-adr-ledger-boundary
type: req
approved_by: maintainer
required_evidence: tested
---
Kibi must refuse an ADR proposition ledger that does not match the statement of that ADR.

## Context

An ADR is graded from the claims its ledger lists, so a ledger that lags behind the statement would report words proved that nothing proved. The boundary is the one requirements already have.