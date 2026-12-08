---
title: A superseding requirement keeps what the old one rested on
status: open
priority: should
firmness: default
tags:
  - supersession
  - capture
required_evidence: tested
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-08, approving the proposed Kibi changes after the Qwen benchmark round: "Ok, let''s do the no-brainer ones." Statement approved as written on 2026-12-08: "Approve all as written".'
  recorded_at: '2026-12-08T17:20:57.077Z'
  approved_by: maintainer
rationale: In the Dec 8 2026 Qwen benchmark, the invite-cap decision rested on 'nobody is in more than one organization'. The record that replaced it dropped that assumption, so no later session could see that the decision had stopped holding.
semantic_text: When a requirement supersedes others and its write does not set rests_on, kb_upsert must record in its rests_on every assumption the superseded requirements recorded in theirs; when the write sets rests_on and leaves one of them out, kb_upsert must warn and name it.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 1fed243d191f9a42b6200a9b8ab2fd51ba402e5ef6d484eed28f470cc6460095
semantic_inventory:
  - claim_key: CLAIM-A55C6CAE5729C945
    status: modeled
    subjects:
      - kibi.requirement.rests_on
    claim_text: When a requirement supersedes others and its write does not set rests_on, kb_upsert must record in its rests_on every assumption the superseded requirements recorded in theirs; when the write sets rests_on and leaves one of them out, kb_upsert must warn and name it
    role: condition
    span:
      start: 0
      end: 265
logic_claims:
  - CLAIM-A55C6CAE5729C945
id: REQ-rests-on-carried-on-supersede
type: req
pair_reviews: []
semantic_clauses:
  - When a requirement supersedes others and its write does not set rests_on, kb_upsert must record in its rests_on every assumption the superseded requirements recorded in theirs; when the write sets rests_on and leaves one of them out, kb_upsert must warn and name it.
---
When a requirement supersedes others and its write does not set rests_on, kb_upsert must record in its rests_on every assumption the superseded requirements recorded in theirs; when the write sets rests_on and leaves one of them out, kb_upsert must warn and name it.

## Context

In the Dec 8 2026 Qwen benchmark, the invite-cap decision rested on 'nobody is in more than one organization'. The record that replaced it dropped that assumption, so no later session could see that the decision had stopped holding.

## Source

> Maintainer decision, 2026-12-08, approving the proposed Kibi changes after the Qwen benchmark round: "Ok, let's do the no-brainer ones." Statement approved as written on 2026-12-08: "Approve all as written".
