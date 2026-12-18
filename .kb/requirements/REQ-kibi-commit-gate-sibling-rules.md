---
title: A commit that links new code to a requirement must have a verdict on each sibling rule
status: open
priority: must
firmness: firm
required_evidence: tested
origin:
  kind: human
  ref: 'Maintainer decision on 2026-12-18 approving this statement as worded, as a firm rule: "When a commit links new code to a requirement, the commit gate lists the other current requirements on the same subject and refuses the commit until each is marked as holding for the new code, with a test, or as not applying, with a reason."'
  approved_by: maintainer
  recorded_at: '2026-12-18T16:55:28.260Z'
rationale: New routes and code paths that implemented one requirement have broken sibling rules on the same subject that the existing routes honour (for example a new write route that skipped the firmness or evidence rules the other write routes honour), because nothing asked the author to consider the other requirements on that subject.
semantic_text: When a commit links new code to a requirement, the commit gate lists the other current requirements on the same subject and refuses the commit until each is marked as holding for the new code, with a test, or as not applying, with a reason.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 51fb5a8df8280c6423bbf6a1978a2e300ac7913446f50e5198c62226df8f3c0b
semantic_inventory:
  - claim_key: CLAIM-4A90E63B9E01857B
    claim_text: When a commit links new code to a requirement, the commit gate lists the other current requirements on the same subject and refuses the commit until each is marked as holding for the new code, with a test, or as not applying, with a reason
    role: condition
    status: modeled
    span:
      start: 0
      end: 239
    reason: Grounded by the linked fact with this claim key.
logic_claims:
  - CLAIM-4A90E63B9E01857B
id: REQ-kibi-commit-gate-sibling-rules
type: req
tags: []
---
When a commit links new code to a requirement, the commit gate lists the other current requirements on the same subject and refuses the commit until each is marked as holding for the new code, with a test, or as not applying, with a reason.

## Context

New routes and paths have implemented their own requirement and broken sibling rules on the same subject, for example a new write route that skipped the firmness or evidence rules the other write routes honour. A sibling is a current requirement (not retired or superseded; a closed one still governs) with code, that shares a claim subject with a requirement the new symbol implements; a subject shared by more than three requirements lists only those implemented in the symbol's directory. Recording and storing the verdicts is REQ-kibi-sibling-rule-verdicts.
