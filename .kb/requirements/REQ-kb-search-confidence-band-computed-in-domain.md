---
title: The kb_search confidence band must be computed from fitted band parameters and the scores that the searched knowledge base's own requirement titles get from requirements of other areas, or from a frozen prior while fewer than ten of those scores exist, and may then be raised by the code links of the leading cards
status: open
firmness: default
required_evidence: tested
origin:
  kind: human
  approved_by: maintainer
  recorded_at: '2026-12-31T12:12:41.457Z'
  ref: 'Maintainer decision, 2026-12-31, on the card "Approve the new confidence-band rule wordings?": "Approve all five". Reworded on 2027-01-01 without a new sign-off, under the maintainer''s standing rule that wording sign-offs aren''t needed when a wording only makes a rule match what the code already does.'
tags: []
rationale: 'A best score means little alone: it says whether a card stands out only against the scores that questions the cards do not answer get, and those are closest to real ones when they come from the same knowledge base.'
semantic_text: The kb_search confidence band must be computed from fitted band parameters and the scores that the searched knowledge base's own requirement titles get from requirements of other areas, or from a frozen prior while fewer than ten of those scores exist, and may then be raised by the code links of the leading cards.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 296fa4e7706e8705baf7686d36d8825dabb058778cbb1da37ca23a8e909c3417
semantic_inventory:
  - claim_key: CLAIM-6187287D92673AEE
    claim_text: The kb_search confidence band must be computed from fitted band parameters and the scores that the searched knowledge base's own requirement titles get from requirements of other areas, or from a frozen prior while fewer than ten of those scores exist, and may then be raised by the code links of the leading cards
    role: normative
    status: modeled
    span:
      start: 0
      end: 314
    subjects:
      - kibi.search.confidence_label
logic_claims:
  - CLAIM-6187287D92673AEE
id: REQ-kb-search-confidence-band-computed-in-domain
type: req
---
The kb_search confidence band must be computed from fitted band parameters and the scores that the searched knowledge base's own requirement titles get from requirements of other areas, or from a frozen prior while fewer than ten of those scores exist, and may then be raised by the code links of the leading cards.

## Why this changed

A best score means little alone: it says whether a card stands out only against the scores that questions the cards do not answer get, and those are closest to real ones when they come from the same knowledge base.

The code already keeps the frozen prior until ten of the knowledge base's own scores exist, not only while it has none. Reworded on 2027-01-01 without a new sign-off, under the maintainer's standing rule that wording sign-offs aren't needed when a wording only makes a rule match what the code already does.

## Context

kb_search labels each answer `governing`, `weak` or `low confidence` with the bundled reranking plugin's model over the scores of the leading cards. The plugin reads each knowledge base's requirements and, in a background job after the first search of a changed knowledge base, asks their titles against requirements of other areas.

## Source

> Maintainer decision, 2026-12-31, on the card "Approve the new confidence-band rule wordings?": "Approve all five".