---
title: When a meaning ranking is fused, kb_search must keep up to three of its ten leading card places for the current decisions closest in meaning that none of the first seven cards shows
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2027-01-01T10:18:59.897Z'
  ref: 'Maintainer decision, 2027-01-01T16:07:56Z, on the question "Approve the four rule wordings for the search anchor and fusion fix?": "Approve all four".'
  approved_by: maintainer
rationale: The first ranking fuses meaning at half weight, so a decision found by meaning alone ranks behind about sixty word matches and never reaches the ten cards a reranker reads. The window was chosen on held-out data.
semantic_text: When a meaning ranking is fused, kb_search must keep up to three of its ten leading card places for the current decisions closest in meaning that none of the first seven cards shows.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: c8ff7261b52ff41f8fa8c0b34de2bde8f80214ff5dfc2ef746fd2573086dc87f
semantic_inventory:
  - claim_key: CLAIM-8DDC23E9F8EED625
    claim_text: When a meaning ranking is fused, kb_search must keep up to three of its ten leading card places for the current decisions closest in meaning that none of the first seven cards shows
    role: condition
    status: modeled
    span:
      start: 0
      end: 181
    subjects:
      - kibi.search.meaning
logic_claims:
  - CLAIM-8DDC23E9F8EED625
id: REQ-when-meaning-ranking-fused-kb-search
type: req
---
When a meaning ranking is fused, kb_search must keep up to three of its ten leading card places for the current decisions closest in meaning that none of the first seven cards shows.

## Context

The first ranking fuses meaning at half weight, so a decision found by meaning alone ranks behind about sixty word matches and never reaches the ten cards a reranker reads. The window was chosen on held-out data.
