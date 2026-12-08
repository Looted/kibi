---
title: A stopgap reason with nothing in rests_on is pointed at rests_on
status: open
priority: should
firmness: default
tags:
  - capture
required_evidence: tested
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-08, approving the proposed Kibi changes after the Qwen benchmark round: "Ok, let''s do the no-brainer ones." Statement approved as written on 2026-12-08: "Approve all as written".'
  recorded_at: '2026-12-08T17:21:00.956Z'
  approved_by: maintainer
rationale: In the Dec 8 2026 Qwen benchmark, the invite-cap decision rested on 'nobody is in more than one organization'. The record that replaced it dropped that assumption, so no later session could see that the decision had stopped holding. The assumption was only ever in prose, where nothing carried it forward.
semantic_text: When a requirement write leaves its rests_on empty and its reason has a sentence that reads like a stopgap (for now, until, temporary, for the time being), kb_upsert must warn, quoting that sentence, that what it rests on belongs in rests_on.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: b0888040f6c9ff1fc9085ca8d6959e943a787519af50cf7cdbe7821533781640
semantic_inventory:
  - claim_key: CLAIM-47D05D334EF962CA
    status: modeled
    subjects:
      - kibi.requirement.rests_on
      - kibi.upsert.requirement_reason_notes
    claim_text: When a requirement write leaves its rests_on empty and its reason has a sentence that reads like a stopgap (for now, until, temporary, for the time being), kb_upsert must warn, quoting that sentence, that what it rests on belongs in rests_on
    role: condition
    span:
      start: 0
      end: 241
logic_claims:
  - CLAIM-47D05D334EF962CA
id: REQ-stopgap-reason-rests-on-note
type: req
pair_reviews: []
semantic_clauses:
  - When a requirement write leaves its rests_on empty and its reason has a sentence that reads like a stopgap (for now, until, temporary, for the time being), kb_upsert must warn, quoting that sentence, that what it rests on belongs in rests_on.
---
When a requirement write leaves its rests_on empty and its reason has a sentence that reads like a stopgap (for now, until, temporary, for the time being), kb_upsert must warn, quoting that sentence, that what it rests on belongs in rests_on.

## Context

In the Dec 8 2026 Qwen benchmark, the invite-cap decision rested on 'nobody is in more than one organization'. The record that replaced it dropped that assumption, so no later session could see that the decision had stopped holding. The assumption was only ever in prose, where nothing carried it forward.

## Source

> Maintainer decision, 2026-12-08, approving the proposed Kibi changes after the Qwen benchmark round: "Ok, let's do the no-brainer ones." Statement approved as written on 2026-12-08: "Approve all as written".
