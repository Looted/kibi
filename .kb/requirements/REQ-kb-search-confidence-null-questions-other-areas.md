---
title: The search confidence label must build its in-domain null questions from requirements of other areas
status: open
firmness: firm
required_evidence: tested
origin:
  kind: human
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-31, on the card "Approve splitting the in-domain band rule into three narrower rules?": "Approve all three".'
  recorded_at: '2026-12-31T17:21:31.977Z'
semantic_text: The search confidence label must build its in-domain null questions by pairing a sampled requirement title only with requirements of other areas, where an area is the first subject-key segment that the knowledge base's keys don't nearly all share.
rationale: A null score stands for what a question gets when the cards do not answer it, and a card of the sampled requirement's own area may well answer it.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 44c059e21faca041f55e0786471f690342a1471272cc7298c1777cc7fcfb5b31
semantic_inventory:
  - claim_key: CLAIM-B4434F934C8E3CF5
    claim_text: The search confidence label must build its in-domain null questions by pairing a sampled requirement title only with requirements of other areas, where an area is the first subject-key segment that the knowledge base's keys don't nearly all share
    role: normative
    status: modeled
    span:
      start: 0
      end: 246
    subjects:
      - kibi.search.confidence_label
logic_claims:
  - CLAIM-B4434F934C8E3CF5
id: REQ-kb-search-confidence-null-questions-other-areas
type: req
---
The search confidence label must build its in-domain null questions by pairing a sampled requirement title only with requirements of other areas, where an area is the first subject-key segment that the knowledge base's keys don't nearly all share.

## Why

A null score stands for what a question gets when the cards do not answer it, and a card of the sampled requirement's own area may well answer it.

## Context

pseudoNulls in the bundled reranking plugin samples up to twenty current requirements and pairs each title with the three requirements of other areas that share the most words with it, never one of its own supersession chain. A probe with fewer than three such requirements gives no pair. sharedPrefix finds the leading key segments that at least eight keys in ten start with, and areaOf reads the next one. A requirement without a subject key takes its area from its id: that same prefix, found from subject keys only, is skipped over the id's words and the next word is read. One without a title is asked by its statement.

## Source

> Maintainer decision, 2026-12-31, on the card "Approve splitting the in-domain band rule into three narrower rules?": "Approve all three".
