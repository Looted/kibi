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
  ref: 'Maintainer decision, 2026-12-08, approving the proposed Kibi changes: "Ok, let''s do the no-brainer ones." Restated statement covering stopgap sentences of the recorded reason. Statement approved as written on 2026-12-09: "Approve all as written".'
  recorded_at: '2026-12-08T17:20:57.077Z'
  approved_by: maintainer
rationale: The invite-cap decision rested on 'nobody is in more than one organization'. The record that replaced it dropped that assumption, so no later session could see that the decision had stopped holding. The stopgap often lives only in a requirement's recorded reason, never in rests_on, so a replacement that carries only rests_on loses it too.
semantic_text: When a requirement supersedes others without setting rests_on, kb_upsert must record in its rests_on each assumption the superseded requirements rested on, whether it was recorded in their rests_on or only as a stopgap sentence of their recorded reasons.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 9c3b5248ec6943af26a843aeb90103ac7e118440fc11cba568f67dcd7ce351bf
semantic_inventory:
  - claim_key: CLAIM-9DB4FD7926134AFB
    claim_text: When a requirement supersedes others without setting rests_on, kb_upsert must record in its rests_on each assumption the superseded requirements rested on, whether it was recorded in their rests_on or only as a stopgap sentence of their recorded reasons
    role: condition
    status: modeled
    span:
      start: 0
      end: 253
    subjects:
      - kibi.requirement.rests_on
logic_claims:
  - CLAIM-9DB4FD7926134AFB
id: REQ-rests-on-carried-on-supersede
type: req
pair_reviews: []
semantic_clauses:
  - When a requirement supersedes others without setting rests_on, kb_upsert must record in its rests_on each assumption the superseded requirements rested on, whether it was recorded in their rests_on or only as a stopgap sentence of their recorded reasons.
---
When a requirement supersedes others without setting rests_on, kb_upsert must record in its rests_on each assumption the superseded requirements rested on, whether it was recorded in their rests_on or only as a stopgap sentence of their recorded reasons.

## Context

The invite-cap decision rested on 'nobody is in more than one organization'. The record that replaced it dropped that assumption, so no later session could see that the decision had stopped holding. The stopgap often lives only in a requirement's recorded reason, never in rests_on, so a replacement that carries only rests_on loses it too.

## Source

> Maintainer decision, 2026-12-08, approving the proposed Kibi changes: "Ok, let's do the no-brainer ones." Restated statement covering stopgap sentences of the recorded reason. Statement approved as written on 2026-12-09: "Approve all as written".
