---
title: kb_search returns an entity the answer already quotes only once
status: open
firmness: default
priority: should
required_evidence: tested
tags:
  - search
  - mcp
  - cost
semantic_text: When kb_search returns an answer and fields is not "full", a result whose entity the answer already quotes with its statement or claim must give only its id, type, title, score and match reasons. Every other result keeps the summary fields its own line does not already spell out.
origin:
  kind: agent
  ref: 'Maintainer approval, 2026-11-24, of the statement as worded: "All approved." Its second sentence was reworded on 2026-12-13 because REQ-kb-search-result-text-once, approved by the owner as written (decision card "Approve all as written", 17:53Z), gives a row''s text once; the owner''s approval covers rewording what those statements make false.'
  approved_by: maintainer
  recorded_at: '2026-11-24T19:21:47.600Z'
semantic_inventory:
  - claim_key: CLAIM-619357C05778C80E
    claim_text: When kb_search returns an answer
    role: condition
    status: modeled
    span:
      start: 0
      end: 32
  - claim_key: CLAIM-AB6CCA2C6CFCC618
    claim_text: fields is not "full", a result whose entity the answer already quotes with its statement or claim must give only its id, type, title, score and match reasons
    role: normative
    status: modeled
    span:
      start: 37
      end: 194
  - claim_key: CLAIM-F842B05FEAD1928E
    claim_text: Every other result keeps the summary fields its own line does not already spell out
    role: descriptive
    status: modeled
    span:
      start: 196
      end: 279
logic_claims:
  - CLAIM-619357C05778C80E
  - CLAIM-AB6CCA2C6CFCC618
  - CLAIM-F842B05FEAD1928E
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 46ba36332b8bc7b7d971ce91dd59b5470a60f463f6373e7ad21cd0b045822a07
rationale: 'A kb_search result and the answer beside it carried the same entity twice: the answer quotes a governing requirement''s statement and each fact''s claim, and the result repeated the entity with its snippet and evidence. On this repository''s own questions that repetition was 8 to 15 percent of a kb_search result.'
id: REQ-kb-search-answered-results-identity-only
type: req
---
When kb_search returns an answer and fields is not "full", a result whose entity the answer already quotes with its statement or claim must give only its id, type, title, score and match reasons. Every other result keeps the summary fields its own line does not already spell out.

## Context

A kb_search result and the answer beside it carried the same entity twice: the answer quotes a governing requirement's statement and each fact's claim, and the result repeated the entity with its snippet and evidence. On this repository's own questions that repetition was 8 to 15 percent of a kb_search result.

## Source

> All approved.

Maintainer reply, 2026-11-24, to the four statements proposed for the second benchmark cost change.
