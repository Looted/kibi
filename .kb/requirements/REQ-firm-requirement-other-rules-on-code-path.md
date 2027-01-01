---
title: A result that shows a firm requirement lists the other requirements on its code path
status: closed
priority: should
required_evidence: tested
firmness: default
tags:
  - firmness
  - historical-status:superseded
  - hooks
  - search
semantic_text: When kb_query, kb_review_firm_edit or the first kb_search result shows a firm requirement, the result must also list the other current requirements linked to the same code path, each with its reason, and ask that a question to the person name every one the change touches.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 43d3b7288096b66e2269c93f8c28c4530b288fab4e7252bc14fcb32441839e5a
semantic_inventory:
  - claim_key: CLAIM-F91BCE1BAB7BE4A7
    claim_text: When kb_query, kb_review_firm_edit or the first kb_search result shows a firm requirement, the result must also list the other current requirements linked to the same code path, each with its reason, and ask that a question to the person name every one the change touches
    role: condition
    status: modeled
    span:
      start: 0
      end: 271
logic_claims:
  - CLAIM-F91BCE1BAB7BE4A7
origin:
  kind: agent
  recorded_at: '2026-12-10T16:28:27.508Z'
  ref: 'Statement approved as written on 2026-12-10: "Approve both as written".'
  approved_by: maintainer
id: REQ-firm-requirement-other-rules-on-code-path
type: req
---
When kb_query, kb_review_firm_edit or the first kb_search result shows a firm requirement, the result must also list the other current requirements linked to the same code path, each with its reason, and ask that a question to the person name every one the change touches.

## Context

Reason not stated by the person who asked for it. Kibi's reading: a result that shows only the firm requirement makes a question to the person name that one rule, while other current requirements implemented by the same file, or by what its code calls, are touched by the same change and go unmentioned. The code path is the symbols' file plus what the firm requirement's code calls or reads, as the read hooks already compute it.

## Source

> When kb_query, kb_review_firm_edit or the first kb_search result shows a firm requirement, the result must also list the other current requirements linked to the same code path, each with its reason, and ask that a question to the person name every one the change touches.
