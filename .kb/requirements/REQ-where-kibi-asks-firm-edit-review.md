---
title: A firm-edit review names its accepted verdicts and a refusal carries the review to send
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-31T10:20:20.865Z'
rationale: Agents guessed verdicts that depend on state they cannot see, so 109 first tries failed in 57 runs.
semantic_text: Where Kibi asks for a firm-edit review it must name the verdicts kb_review_firm_edit accepts now for each symbol, and a review it refuses over the verdict or a missing conflictQuestion must carry the review to send instead.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 045b13d555551ed3284924b67287a2a161d862cf2679ef592ed43a819a1c01a7
semantic_inventory:
  - claim_key: CLAIM-243FF178213EF097
    claim_text: Where Kibi asks for a firm-edit review it must name the verdicts kb_review_firm_edit accepts now for each symbol
    role: normative
    status: modeled
    span:
      start: 0
      end: 112
    subjects:
      - kibi.firm_edit_review
  - claim_key: CLAIM-C635D753F64E8447
    claim_text: a review it refuses over the verdict or a missing conflictQuestion must carry the review to send instead
    role: normative
    status: modeled
    span:
      start: 118
      end: 222
    subjects:
      - kibi.firm_edit_review
logic_claims:
  - CLAIM-243FF178213EF097
  - CLAIM-C635D753F64E8447
id: REQ-where-kibi-asks-firm-edit-review
type: req
required_evidence: tested
---
Where Kibi asks for a firm-edit review it must name the verdicts kb_review_firm_edit accepts now for each symbol, and a review it refuses over the verdict or a missing conflictQuestion must carry the review to send instead.

## Context

Agents guessed verdicts that depend on state they cannot see, so 109 first tries failed in 57 runs.
