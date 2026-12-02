---
title: kb_review_firm_edit returns the commit gate's verdict on the reviewed files, and hooks count it as their impact check
status: open
priority: should
required_evidence: tested
tags:
  - hooks
  - firmness
  - cost
semantic_text: When kb_review_firm_edit writes receipts (not a dry run), its result must carry the commit gate's verdict on the reviewed files with those receipts, the same verdict kb_check {changed:true, sourceFiles} would give next, or say why that verdict could not be computed. The hooks of every harness must count such a call as the impact check of those files.
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-01, approving the receipt-plus-check statement as worded: "Approve as worded" (decision card, 21:30Z). Requested as: "if we can reduce the cost by being smart about doing things, that''s fine. But if we are cutting cost while also cutting precision, then I would be careful there."'
  recorded_at: '2026-12-01T21:31:45.412Z'
rationale: After an agent recorded its keeps receipt, the end-of-session hook still asked for a separate kb_check on the same files, about one extra turn per work step in the Nov 26 benchmark rerun (1.1 kb_check calls per step). The review now runs the same commit-gate check on the files it reviewed and returns it, so the agent sees the same findings one turn earlier. A gate that cannot run is reported in the result, which is what a separate kb_check would have shown. A later edit of the file makes it pending again, and the capture reminder is unchanged because a keeps receipt records no new decision.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 09cb612e965e7c5c96fbd35b0d39185e39425a69619de2731c9ac516bd17e094
semantic_inventory:
  - claim_key: CLAIM-EA0C9B3F305D75E4
    claim_text: When kb_review_firm_edit writes receipts (not a dry run), its result must carry the commit gate's verdict on the reviewed files with those receipts, the same verdict kb_check {changed:true, sourceFiles} would give next, or say why that verdict could not be computed
    role: condition
    status: modeled
    span:
      start: 0
      end: 265
    subjects:
      - kibi.firm_edit_review
  - claim_key: CLAIM-9D7F54D820C19BA8
    claim_text: The hooks of every harness must count such a call as the impact check of those files
    role: normative
    status: modeled
    span:
      start: 267
      end: 351
    subjects:
      - kibi.firm_edit_review
logic_claims:
  - CLAIM-EA0C9B3F305D75E4
  - CLAIM-9D7F54D820C19BA8
id: REQ-firm-edit-review-carries-commit-gate-verdict
type: req
---
When kb_review_firm_edit writes receipts (not a dry run), its result must carry the commit gate's verdict on the reviewed files with those receipts, the same verdict kb_check {changed:true, sourceFiles} would give next, or say why that verdict could not be computed. The hooks of every harness must count such a call as the impact check of those files.

## Context

After an agent recorded its keeps receipt, the end-of-session hook still asked for a separate kb_check on the same files, about one extra turn per work step in the Nov 26 benchmark rerun (1.1 kb_check calls per step). The review now runs the same commit-gate check on the files it reviewed and returns it, so the agent sees the same findings one turn earlier. A gate that cannot run is reported in the result, which is what a separate kb_check would have shown. A later edit of the file makes it pending again, and the capture reminder is unchanged because a keeps receipt records no new decision.

## Source

> Maintainer decision, 2026-12-01, approving the receipt-plus-check statement as worded: "Approve as worded" (decision card, 21:30Z). Requested as: "if we can reduce the cost by being smart about doing things, that's fine. But if we are cutting cost while also cutting precision, then I would be careful there."
