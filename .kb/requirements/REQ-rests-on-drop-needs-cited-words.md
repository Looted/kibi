---
title: A replacing requirement keeps what it rested on unless the person's words end it
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - supersession
  - capture
origin:
  kind: human
  ref: 'Statement approved as written on 2026-12-13: "Approve both as written". Statement: "When a requirement that supersedes others is written with a rests_on that omits something they rested on, kb_upsert must keep each omitted item in the new rests_on and say so, unless origin.ref quotes the person saying that item no longer holds."'
  recorded_at: '2026-12-13T08:36:56.824Z'
  approved_by: maintainer
semantic_text: When a requirement that supersedes others is written with a rests_on that omits something they rested on, kb_upsert must keep each omitted item in the new rests_on and say so, unless origin.ref quotes the person saying that item no longer holds.
rationale: 'A warning did not stop agents from dropping an assumption that still held, and a refusal that any new origin.ref could clear did not either: a replacing requirement always has a new id, so any citation passed. Only the person can say an assumption no longer holds, so a write that leaves one out gets it back in the written list, with a note naming it, unless origin.ref quotes the person saying that item no longer holds.'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 20c7af4cadde314968d3cce3436a22077b47267691db3501346fcd5483fdfcca
semantic_inventory:
  - claim_key: CLAIM-87DEBEABF929F259
    claim_text: When a requirement that supersedes others is written with a rests_on that omits something they rested on, kb_upsert must keep each omitted item in the new rests_on and say so, unless origin.ref quotes the person saying that item no longer holds
    role: condition
    status: modeled
    span:
      start: 0
      end: 244
    subjects:
      - kibi.requirement.rests_on
logic_claims:
  - CLAIM-87DEBEABF929F259
id: REQ-rests-on-drop-needs-cited-words
type: req
semantic_clauses:
  - When a requirement that supersedes others is written with a rests_on that omits something they rested on, kb_upsert must keep each omitted item in the new rests_on and say so, unless origin.ref quotes the person saying that item no longer holds.
---
When a requirement that supersedes others is written with a rests_on that omits something they rested on, kb_upsert must keep each omitted item in the new rests_on and say so, unless origin.ref quotes the person saying that item no longer holds.

## Context

A warning did not stop agents from dropping an assumption that still held, and a refusal that any new origin.ref could clear did not either: a replacing requirement always has a new id, so any citation passed. Only the person can say an assumption no longer holds, so a write that leaves one out gets it back in the written list, with a note naming it, unless origin.ref quotes the person saying that item no longer holds.

## Source

> Statement approved as written on 2026-12-13: "Approve both as written". Statement: "When a requirement that supersedes others is written with a rests_on that omits something they rested on, kb_upsert must keep each omitted item in the new rests_on and say so, unless origin.ref quotes the person saying that item no longer holds."
