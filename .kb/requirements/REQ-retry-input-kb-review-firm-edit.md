---
title: A refused sibling verdict call is retried with every review it carried
status: open
firmness: firm
required_evidence: tested
origin:
  kind: agent
  approved_by: maintainer
  recorded_at: '2026-12-30T13:37:20.000Z'
  ref: 'Maintainer decision, 2026-12-30, choosing "Approve the new rule" for the statement: "The retry input of a kb_review_firm_edit refused for its sibling-rule verdicts must hold every review of the call and its dryRun as sent, with a placeholder in each refused review for what only the caller can supply."'
semantic_text: The retry input of a kb_review_firm_edit refused for its sibling-rule verdicts must hold every review of the call and its dryRun as sent, with a placeholder in each refused review for what only the caller can supply.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: d68f0eef029dcf80a1edfbcc194906e957543c3f691ecd62fe622b72c4b84933
semantic_inventory:
  - claim_key: CLAIM-AF3CAAFE1AFA1A5E
    claim_text: The retry input of a kb_review_firm_edit refused for its sibling-rule verdicts must hold every review of the call and its dryRun as sent, with a placeholder in each refused review for what only the caller can supply
    role: normative
    status: modeled
    span:
      start: 0
      end: 215
    subjects:
      - kibi.operation_result
logic_claims:
  - CLAIM-AF3CAAFE1AFA1A5E
id: REQ-retry-input-kb-review-firm-edit
type: req
---
The retry input of a kb_review_firm_edit refused for its sibling-rule verdicts must hold every review of the call and its dryRun as sent, with a placeholder in each refused review for what only the caller can supply.

## Context

A kb_review_firm_edit call with refused sibling-rule verdicts used to offer a retry only when one review was refused, so the caller fixed several refusals one call at a time. Recorded from SiblingRefusal and the refusal it feeds in firm-edit-review.ts.

## Source

> Maintainer decision, 2026-12-30, choosing "Approve the new rule" for the statement: "The retry input of a kb_review_firm_edit refused for its sibling-rule verdicts must hold every review of the call and its dryRun as sent, with a placeholder in each refused review for what only the caller can supply."
