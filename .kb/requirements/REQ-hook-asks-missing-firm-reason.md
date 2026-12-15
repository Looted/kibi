---
title: A hook asks for the reason a firm requirement lacks
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - hooks
  - reason
origin:
  kind: human
  ref: 'Statement approved as written on 2026-12-15: "Approve all three". Statement: "When a hook shows a firm requirement with no recorded reason, it must ask the agent to record the reason if the person has given one."'
  approved_by: maintainer
  recorded_at: '2026-12-15T18:19:17.997Z'
rationale: A firm rule recorded without its reason loses the reason when the person already gave it in a request and nothing prompted the agent to record it; the hook that shows the rule is where the agent can still do so.
semantic_text: When a hook shows a firm requirement with no recorded reason, it must ask the agent to record the reason if the person has given one.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 74eeba6bd5f5b090e00e765987c79f24ad4aae9335fb07818252b7e15181044e
semantic_inventory:
  - claim_key: CLAIM-BEC9E223402BA5FB
    claim_text: When a hook shows a firm requirement with no recorded reason, it must ask the agent to record the reason if the person has given one
    role: condition
    status: modeled
    span:
      start: 0
      end: 132
    subjects:
      - kibi.requirement.reason
logic_claims:
  - CLAIM-BEC9E223402BA5FB
id: REQ-hook-asks-missing-firm-reason
type: req
---
When a hook shows a firm requirement with no recorded reason, it must ask the agent to record the reason if the person has given one.

## Context

A firm rule recorded without its reason loses the reason when the person already gave it in a request and nothing prompted the agent to record it; the hook that shows the rule is where the agent can still do so.

## Source

> Statement approved as written on 2026-12-15: "Approve all three". Statement: "When a hook shows a firm requirement with no recorded reason, it must ask the agent to record the reason if the person has given one."
