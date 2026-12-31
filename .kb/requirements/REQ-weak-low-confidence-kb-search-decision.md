---
title: A weak or low confidence search answer names its cards' subject keys
status: open
firmness: firm
origin:
  kind: human
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-31 22:37Z, on the card "Approve the two rule wordings for the warm-scorer follow-up PR?": "Approve both".'
  recorded_at: '2026-12-31T22:39:07.999Z'
rationale: Agents' wording often differs from the KB's (synonyms such as labels vs tags caused most wrong low-confidence answers in a hand-graded audit), and showing the cards' own subject keys lets the agent recognise a match without a model.
semantic_text: A weak or low confidence kb_search decision answer must name the subject keys of its cards in its text and in its notes. A weak or low confidence kb_search decision answer must name at most eight subject keys, without repeats.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: d4711b58449afb0710b30d5a4063af03eb5a3ff2e75ed3d0bd930a69b302db7a
semantic_inventory:
  - claim_key: CLAIM-5CCDBDA31CEA3EEC
    claim_text: A weak or low confidence kb_search decision answer must name the subject keys of its cards in its text and in its notes
    role: normative
    status: modeled
    span:
      start: 0
      end: 119
    subjects:
      - kibi.search.weak_answer
  - claim_key: CLAIM-046BFDD4B460E9B0
    claim_text: A weak or low confidence kb_search decision answer must name at most eight subject keys, without repeats
    role: normative
    status: modeled
    span:
      start: 121
      end: 225
    subjects:
      - kibi.search.weak_answer
logic_claims:
  - CLAIM-5CCDBDA31CEA3EEC
  - CLAIM-046BFDD4B460E9B0
id: REQ-weak-low-confidence-kb-search-decision
type: req
required_evidence: tested
---
A weak or low confidence kb_search decision answer must name the subject keys of its cards in its text and in its notes. A weak or low confidence kb_search decision answer must name at most eight subject keys, without repeats.

## Context

Agents' wording often differs from the KB's (synonyms such as labels vs tags caused most wrong low-confidence answers in a hand-graded audit), and showing the cards' own subject keys lets the agent recognise a match without a model.

## Source

> Maintainer decision, 2026-12-31 22:37Z, on the card "Approve the two rule wordings for the warm-scorer follow-up PR?": "Approve both".
