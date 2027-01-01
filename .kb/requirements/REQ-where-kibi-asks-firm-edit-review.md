---
title: A firm-edit review names its accepted verdicts and a refusal carries the review to send
status: open
firmness: default
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-31, on the card "Approve the new rule for the upsert verdict fixes in PR 1333?": "Approve the rule".'
  recorded_at: '2026-12-31T10:20:20.865Z'
rationale: Agents guessed verdicts that depend on state they cannot see, so many first tries were refused.
semantic_text: Where Kibi asks for a firm-edit review of a symbol it must name the verdicts kb_review_firm_edit accepts now for that symbol, and a review it refuses over the verdict or a missing conflictQuestion must carry the review to send instead.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 38e0642025602f7ed3bc82c7733447bd07ec75d47df4377cf4a2a481193c9967
semantic_inventory:
  - claim_key: CLAIM-A61974246508569C
    claim_text: Where Kibi asks for a firm-edit review of a symbol it must name the verdicts kb_review_firm_edit accepts now for that symbol
    role: normative
    status: modeled
    span:
      start: 0
      end: 124
    subjects:
      - kibi.firm_edit_review
  - claim_key: CLAIM-C635D753F64E8447
    claim_text: a review it refuses over the verdict or a missing conflictQuestion must carry the review to send instead
    role: normative
    status: modeled
    span:
      start: 130
      end: 234
    subjects:
      - kibi.firm_edit_review
logic_claims:
  - CLAIM-A61974246508569C
  - CLAIM-C635D753F64E8447
id: REQ-where-kibi-asks-firm-edit-review
type: req
required_evidence: tested
---
Where Kibi asks for a firm-edit review of a symbol it must name the verdicts kb_review_firm_edit accepts now for that symbol, and a review it refuses over the verdict or a missing conflictQuestion must carry the review to send instead.

## Context

Agents guessed verdicts that depend on state they cannot see, so many first tries were refused.

## Source

> Maintainer decision, 2026-12-31, on the card "Approve the new rule for the upsert verdict fixes in PR 1333?": "Approve the rule".
