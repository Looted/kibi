---
title: A cut reason keeps its closing sentence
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
  recorded_at: '2026-12-08T17:21:08.977Z'
  approved_by: maintainer
rationale: In the Dec 8 2026 Qwen benchmark, the invite-cap decision rested on 'nobody is in more than one organization'. The record that replaced it dropped that assumption, so no later session could see that the decision had stopped holding. The reason that named the stopgap ended on it, and the 280-character cut dropped it.
semantic_text: When a requirement's reason or a decision excerpt is cut to fit, kb_search and the hooks must keep its closing sentence after the opening sentences that fit, within the same character limit.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 1ea006ded2252469ab935a12afaa15d10eff29a2de368cf3e3476daee943837a
semantic_inventory:
  - claim_key: CLAIM-C4FC978FE7340CE6
    status: modeled
    subjects:
      - kibi.search_answer.requirement_reasons
      - kibi.edit_snippet.requirement_reason
    claim_text: When a requirement's reason or a decision excerpt is cut to fit, kb_search and the hooks must keep its closing sentence after the opening sentences that fit, within the same character limit
    role: condition
    span:
      start: 0
      end: 189
logic_claims:
  - CLAIM-C4FC978FE7340CE6
id: REQ-cut-reason-keeps-closing-sentence
type: req
semantic_clauses:
  - When a requirement's reason or a decision excerpt is cut to fit, kb_search and the hooks must keep its closing sentence after the opening sentences that fit, within the same character limit.
---
When a requirement's reason or a decision excerpt is cut to fit, kb_search and the hooks must keep its closing sentence after the opening sentences that fit, within the same character limit.

## Context

In the Dec 8 2026 Qwen benchmark, the invite-cap decision rested on 'nobody is in more than one organization'. The record that replaced it dropped that assumption, so no later session could see that the decision had stopped holding. The reason that named the stopgap ended on it, and the 280-character cut dropped it.

## Source

> Maintainer decision, 2026-12-08, approving the proposed Kibi changes after the Qwen benchmark round: "Ok, let's do the no-brainer ones." Statement approved as written on 2026-12-08: "Approve all as written".
