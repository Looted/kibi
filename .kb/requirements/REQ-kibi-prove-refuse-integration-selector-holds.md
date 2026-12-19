---
title: kibi prove refuses a blank or unmatched integration selector
status: open
firmness: default
origin:
  kind: agent
  approved_by: maintainer
  ref: Maintainer approved the statement as written, 2026-12-18
  recorded_at: '2026-12-18T13:55:57.428Z'
rationale: 'A refused selector is the caller''s input to fix, so it must not be counted as an uncaught crash of kibi prove. Source: kibi prove selector failures seen in usage reports.'
semantic_text: kibi prove must refuse an integration selector that holds a blank id or matches no proof-bearing test with the error code VALIDATION_FAILED and a message that names the flag to correct.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 265dec7ebe70ac236c83f41d0ad87275cfa5b2c2d4868f8d947dc7b37153e725
semantic_inventory:
  - claim_key: CLAIM-D093D983709B0FA9
    claim_text: kibi prove must refuse an integration selector that holds a blank id or matches no proof-bearing test with the error code VALIDATION_FAILED and a message that names the flag to correct
    role: normative
    status: modeled
    span:
      start: 0
      end: 184
    subjects:
      - kibi.proof.prove_selector_refusal
logic_claims:
  - CLAIM-D093D983709B0FA9
id: REQ-kibi-prove-refuse-integration-selector-holds
type: req
pair_reviews: []
required_evidence: tested
---
kibi prove must refuse an integration selector that holds a blank id or matches no proof-bearing test with the error code VALIDATION_FAILED and a message that names the flag to correct.

## Context

A refused selector is the caller's input to fix, so it must not be counted as an uncaught crash of kibi prove. Source: kibi prove selector failures seen in usage reports.
