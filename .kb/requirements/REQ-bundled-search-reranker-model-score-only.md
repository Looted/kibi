---
title: The bundled search reranker must model-score only the leading cards of an unclear first stage
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-30T18:11:02.731Z'
  ref: 'Maintainer decision, 2026-12-30, on the card "Approve the search reranker rule wordings (now 7 blocks, 10 rules)?": "Approve all, rename third band".'
  approved_by: maintainer
rationale: Scoring costs time on every search, and a first stage that is already clear gains nothing from a second opinion.
semantic_text: The bundled search reranker must model-score only the leading cards of an unclear first stage.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 4a665227da06d13871bd85eefd0e837e2ace077581e1651ad97f93e75a3f2686
semantic_inventory:
  - claim_key: CLAIM-3849D67109FF2E80
    claim_text: The bundled search reranker must model-score only the leading cards of an unclear first stage
    role: normative
    status: modeled
    span:
      start: 0
      end: 93
    subjects:
      - kibi.search.rerank
logic_claims:
  - CLAIM-3849D67109FF2E80
id: REQ-bundled-search-reranker-model-score-only
type: req
approved_by: maintainer
approval_ref: 'Maintainer decision, 2026-12-30, on the card "Approve the search reranker rule wordings (now 7 blocks, 10 rules)?": "Approve all, rename third band".'
required_evidence: tested
---
The bundled search reranker must model-score only the leading cards of an unclear first stage.

## Context

Scoring costs time on every search, and a first stage that is already clear gains nothing from a second opinion.

## Source

> Maintainer decision, 2026-12-30, on the card "Approve the search reranker rule wordings (now 7 blocks, 10 rules)?": "Approve all, rename third band".