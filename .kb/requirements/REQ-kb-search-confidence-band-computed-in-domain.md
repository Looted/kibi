---
title: The kb_search confidence band must be computed from fitted band parameters and the scores that the…
status: open
firmness: default
required_evidence: tested
origin:
  kind: human
  ref: 'Maintainer decision, 2026-12-31, on the card "Approve the new confidence-band rule wordings?": "Approve all five".'
  approved_by: maintainer
  recorded_at: '2026-12-31T12:12:41.457Z'
tags: []
rationale: 'A best score means little alone: it says whether a card stands out only against the scores that questions the cards do not answer get, and those are closest to real ones when they come from the same knowledge base.'
semantic_text: The kb_search confidence band must be computed from fitted band parameters and the scores that the searched knowledge base's own requirement titles get from requirements of other areas, or from a frozen prior until those scores exist, and may then be raised by the code links of the leading cards.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 57f41a91eda7e24a53c8b1fe90a11c615357dbbf626cfec8c12a69c818a9f414
semantic_inventory:
  - claim_key: CLAIM-BA51DA74A866ADD3
    claim_text: The kb_search confidence band must be computed from fitted band parameters and the scores that the searched knowledge base's own requirement titles get from requirements of other areas, or from a frozen prior until those scores exist, and may then be raised by the code links of the leading cards
    role: normative
    status: modeled
    span:
      start: 0
      end: 296
    subjects:
      - kibi.search.confidence_label
logic_claims:
  - CLAIM-BA51DA74A866ADD3
id: REQ-kb-search-confidence-band-computed-in-domain
type: req
---
The kb_search confidence band must be computed from fitted band parameters and the scores that the searched knowledge base's own requirement titles get from requirements of other areas, or from a frozen prior until those scores exist, and may then be raised by the code links of the leading cards.

## Why this changed

A best score means little alone: it says whether a card stands out only against the scores that questions the cards do not answer get, and those are closest to real ones when they come from the same knowledge base.

## Context

kb_search labels each answer `governing`, `weak` or `low confidence` with the bundled reranking plugin's model over the scores of the leading cards. The plugin reads each knowledge base's requirements and, in a background job after the first search of a changed knowledge base, asks their titles against requirements of other areas.

## Source

> Maintainer decision, 2026-12-31, on the card "Approve the new confidence-band rule wordings?": "Approve all five".