---
title: The meaning list has a score floor
status: open
tags:
  - search
  - retrieval
rationale: 'The meaning list was noisy (about 1 correct id in 100) and on every gold set no list item below 0.27 was the governing decision, so the floor removes noise without losing any find; the fusion floor stays at 0.22. Measured with floor 0.27: Papra user-language questions 154 (list items 912 to 716, 9 of 9 list finds kept), Papra agent searches 251 distinct (1718 to 1651, 16 of 16 kept), Kibi hints gold 20 (134 to 118, 6 of 6 kept), Kibi repo gold v4 37 (254 to 239). A floor of 0.30 lost a find on two sets.'
semantic_text: A decision must have a credited meaning score of at least 0.27 to appear in the kb_search meaning list.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: d01c1034960b431a2b9822568e4ec8f9fc213c17d9814f07fc61cc311d67c184
semantic_inventory:
  - claim_key: CLAIM-6604E797019DDC4A
    claim_text: A decision must have a credited meaning score of at least 0.27 to appear in the kb_search meaning list
    role: normative
    status: modeled
    span:
      start: 0
      end: 102
logic_claims:
  - CLAIM-6604E797019DDC4A
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-25, on the request to approve "A decision must have a credited meaning score of at least 0.27 to appear in the kb_search meaning list.": "Approved."'
  approved_by: maintainer
  recorded_at: '2026-12-25T09:35:06.190Z'
id: REQ-search-meaning-list-floor
type: req
required_evidence: tested
priority: should
---
A decision must have a credited meaning score of at least 0.27 to appear in the kb_search meaning list.

## Context

The meaning list was noisy (about 1 correct id in 100) and on every gold set no list item below 0.27 was the governing decision, so the floor removes noise without losing any find; the fusion floor stays at 0.22. Measured with floor 0.27: Papra user-language questions 154 (list items 912 to 716, 9 of 9 list finds kept), Papra agent searches 251 distinct (1718 to 1651, 16 of 16 kept), Kibi hints gold 20 (134 to 118, 6 of 6 kept), Kibi repo gold v4 37 (254 to 239). A floor of 0.30 lost a find on two sets.
