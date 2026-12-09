---
title: Search and hooks show what a requirement rests on
status: open
priority: should
firmness: default
tags:
  - search
  - hooks
required_evidence: tested
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-08, approving the proposed Kibi changes after the Qwen benchmark round: "Ok, let''s do the no-brainer ones." Statement approved as written on 2026-12-08: "Approve all as written".'
  recorded_at: '2026-12-08T17:21:04.665Z'
  approved_by: maintainer
rationale: In the Dec 8 2026 Qwen benchmark, the invite-cap decision rested on 'nobody is in more than one organization'. The record that replaced it dropped that assumption, so no later session could see that the decision had stopped holding. Even when the record keeps an assumption, an agent only acts on it if it sees it beside the requirement.
semantic_text: kb_search cards, the kb_search answer and the hooks' requirement rows must show what a current requirement records in rests_on.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: fe030fa2c218dcff9dc93698576a2d4e70042e91ed610077da1e31124b165d36
semantic_inventory:
  - claim_key: CLAIM-79249A333E8E9E04
    claim_text: kb_search cards, the kb_search answer and the hooks' requirement rows must show what a current requirement records in rests_on
    role: normative
    status: modeled
    span:
      start: 0
      end: 126
    subjects:
      - kibi.requirement.rests_on
      - kibi.search.decision_card
logic_claims:
  - CLAIM-79249A333E8E9E04
id: REQ-rests-on-shown-with-requirement
type: req
semantic_clauses:
  - kb_search cards, the kb_search answer and the hooks' requirement rows must show what a current requirement records in rests_on.
---
kb_search cards, the kb_search answer and the hooks' requirement rows must show what a current requirement records in rests_on.

## Context

In the Dec 8 2026 Qwen benchmark, the invite-cap decision rested on 'nobody is in more than one organization'. The record that replaced it dropped that assumption, so no later session could see that the decision had stopped holding. Even when the record keeps an assumption, an agent only acts on it if it sees it beside the requirement.

## Source

> Maintainer decision, 2026-12-08, approving the proposed Kibi changes after the Qwen benchmark round: "Ok, let's do the no-brainer ones." Statement approved as written on 2026-12-08: "Approve all as written".
