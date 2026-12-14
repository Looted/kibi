---
title: A current requirement shows what the closed one it replaced still rested on
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - supersession
  - search
  - hooks
origin:
  kind: human
  ref: 'Statement approved as written on 2026-12-13: "Approve both as written". Statement: "When kb_query, kb_search or a read hook shows a current requirement that supersedes a closed one, it must also show each item the closed requirement rested on that the current one''s rests_on does not hold, naming the closed requirement."'
  recorded_at: '2026-12-13T08:38:48.249Z'
  approved_by: maintainer
semantic_text: When kb_query, kb_search or a read hook shows a current requirement that supersedes a closed one, it must also show each item the closed requirement rested on that the current one's rests_on does not hold, naming the closed requirement.
rationale: A replacing requirement can leave out something the closed one rested on, because the person said it no longer holds or because it was dropped by mistake. Either way a later session reads only the current requirement, so the closed requirement's footing is invisible unless the result that shows the current one also names it.
semantic_clauses:
  - When kb_query, kb_search or a read hook shows a current requirement that supersedes a closed one, it must also show each item the closed requirement rested on that the current one's rests_on does not hold, naming the closed requirement.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 45d915e59d70b74922f91c7326d91bedafc191968af461ae73ff53421d80a27a
semantic_inventory:
  - claim_key: CLAIM-3A42D7261ABF19AB
    claim_text: When kb_query, kb_search or a read hook shows a current requirement that supersedes a closed one, it must also show each item the closed requirement rested on that the current one's rests_on does not hold, naming the closed requirement
    role: condition
    status: modeled
    span:
      start: 0
      end: 235
    subjects:
      - kibi.requirement.rests_on
logic_claims:
  - CLAIM-3A42D7261ABF19AB
id: REQ-rests-on-closed-requirement-shown
type: req
---
When kb_query, kb_search or a read hook shows a current requirement that supersedes a closed one, it must also show each item the closed requirement rested on that the current one's rests_on does not hold, naming the closed requirement.

## Context

A replacing requirement can leave out something the closed one rested on, because the person said it no longer holds or because it was dropped by mistake. Either way a later session reads only the current requirement, so the closed requirement's footing is invisible unless the result that shows the current one also names it.

## Source

> Statement approved as written on 2026-12-13: "Approve both as written". Statement: "When kb_query, kb_search or a read hook shows a current requirement that supersedes a closed one, it must also show each item the closed requirement rested on that the current one's rests_on does not hold, naming the closed requirement."
