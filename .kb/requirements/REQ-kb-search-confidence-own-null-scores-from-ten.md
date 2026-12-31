---
title: The search confidence label must use the knowledge base's own null scores only from 10 of them
status: open
firmness: firm
required_evidence: tested
origin:
  kind: human
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-31, on the card "Approve splitting the in-domain band rule into three narrower rules?": "Approve all three".'
  recorded_at: '2026-12-31T17:21:49.086Z'
semantic_text: The search confidence label must use the knowledge base's own null scores only once it has at least 10 of them, and the frozen prior until then.
rationale: The 90th percentile of two or three scores is all but their maximum and their spread says next to nothing; from ten on the percentile lies below the maximum, the share below a score moves in tenths and the spread is known to about a quarter.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: ff948133b35f238e467675f9fd84f18c91cb8caa618eb6757f12100831968fe6
semantic_inventory:
  - claim_key: CLAIM-52EB498129819F67
    claim_text: The search confidence label must use the knowledge base's own null scores only once it has at least 10 of them, and the frozen prior until then
    role: normative
    status: modeled
    span:
      start: 0
      end: 143
    subjects:
      - kibi.search.confidence_label
logic_claims:
  - CLAIM-52EB498129819F67
id: REQ-kb-search-confidence-own-null-scores-from-ten
type: req
---
The search confidence label must use the knowledge base's own null scores only once it has at least 10 of them, and the frozen prior until then.

## Why

The 90th percentile of two or three scores is all but their maximum and their spread says next to nothing; from ten on the percentile lies below the maximum, the share below a score moves in tenths and the spread is known to about a quarter.

## Context

scoreNullJob keeps the best score of each pseudo-null probe it could ask. knowledgeBaseStats gives no statistics under MIN_NULL_VALUES (10), so the frozen freshKbNull prior of the parameter file labels the answer. From ten scores on they are read with a floor on their spread, spreadFloor.

## Source

> Maintainer decision, 2026-12-31, on the card "Approve splitting the in-domain band rule into three narrower rules?": "Approve all three".
