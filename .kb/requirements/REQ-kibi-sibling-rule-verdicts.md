---
title: A sibling-rule verdict is bound to the sibling's statement and to the new symbol, and goes stale when either changes
status: open
priority: must
firmness: default
required_evidence: tested
origin:
  kind: agent
  ref: Maintainer decision, 2026-12-18, approving this statement as worded.
  approved_by: maintainer
  recorded_at: '2026-12-18T17:08:13.328Z'
rationale: The commit gate asks for a verdict on each sibling rule of new code. A verdict that stayed valid after the sibling's statement or the new code changed would let the commit through on a judgement made about something else.
semantic_text: Kibi records a verdict on a sibling rule of new code through kb_review_firm_edit, as a file bound to the sibling's statement and to the new code, and a later edit to either makes the verdict stale and asks again.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 532dac2d38bb26168afe61937e9ccc7c22e67eedb97d9416c84747fe870b7b2b
semantic_inventory:
  - claim_key: CLAIM-F725750BA8EFF350
    claim_text: Kibi records a verdict on a sibling rule of new code through kb_review_firm_edit, as a file bound to the sibling's statement and to the new code, and a later edit to either makes the verdict stale and asks again
    role: descriptive
    status: modeled
    span:
      start: 0
      end: 211
logic_claims:
  - CLAIM-F725750BA8EFF350
id: REQ-kibi-sibling-rule-verdicts
type: req
---
Kibi records a verdict on a sibling rule of new code through kb_review_firm_edit, as a file bound to the sibling's statement and to the new code, and a later edit to either makes the verdict stale and asks again.

## Context

The verdict is one file under .kb/sibling-reviews/<requirement>/, written by kb_review_firm_edit as sibling_holds (with a test the symbol is covered by) or sibling_not_applicable (with a reason of at least six words). It carries the hash of the sibling's statement and of the symbol's code. The commit gate that asks for the verdicts is REQ-kibi-commit-gate-sibling-rules.
