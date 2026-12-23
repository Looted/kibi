---
title: The commit gate pairs a renamed symbol with its predecessor only when the declaration matches
status: open
priority: must
firmness: default
required_evidence: tested
semantic_text: The commit gate pairs a renamed or moved symbol with its predecessor only when its declaration matches after swapping the renamed identifiers, carrying its verdicts forward and treating any other replacement as new code.
rationale: Without declaration-confirmed rename pairing, renaming a symbol would spuriously flag existing links as new code while replacing a function body under an old name could evade sibling-rule review.
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer approved REQ-kibi-sibling-rules-rename-pairing: "Approve for both"'
  recorded_at: '2026-12-22T11:58:50.523Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 2016511c0a9c15ef3541379e4be9feae8705ce9ec9d2b67ed63c5e0b35885532
semantic_inventory:
  - claim_key: CLAIM-07843F5867539657
    claim_text: The commit gate pairs a renamed or moved symbol with its predecessor only when its declaration matches after swapping the renamed identifiers, carrying its verdicts forward and treating any other replacement as new code
    role: normative
    status: modeled
    span:
      start: 0
      end: 219
logic_claims:
  - CLAIM-07843F5867539657
id: REQ-kibi-sibling-rules-rename-pairing
type: req
---

## Context

Split out from `REQ-kibi-commit-gate-sibling-rules` and `REQ-kibi-sibling-rule-verdicts` in PR #1078 so the five declaration-confirmed rename-pairing helpers own a cohesive requirement and each sibling-rule requirement stays within the 8-symbol fanout threshold.

## Source

> Maintainer approved REQ-kibi-sibling-rules-rename-pairing: "Approve for both"
