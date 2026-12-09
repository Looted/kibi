---
title: Dropping what a superseded requirement rested on needs cited words
status: open
priority: must
firmness: default
required_evidence: tested
tags:
  - supersession
  - capture
origin:
  kind: agent
  ref: 'Observed in use: agents replaced a requirement with an empty rests_on and dropped a stopgap that only the old requirement''s reason recorded. Statement approved as written on 2026-12-09: "Approve all as written".'
  recorded_at: '2026-12-09T12:11:51.143Z'
  approved_by: maintainer
semantic_text: When a requirement that supersedes others is written with a rests_on that omits something they rested on, kb_upsert must refuse the write, quoting the omitted items, unless origin.ref cites words changed by that write.
rationale: 'A warning did not stop agents from dropping a stopgap: some read only the status and nextActions of a result, and some sent an empty rests_on. Only the person can say an assumption no longer holds, so a write that drops one needs their words, cited in origin.ref, or it does not go through.'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: db6d844f9c618b10ad7a1adef136d8137a112a23812002e41f8ed21be0d48c4b
semantic_inventory:
  - claim_key: CLAIM-B746823D9BF0589F
    claim_text: When a requirement that supersedes others is written with a rests_on that omits something they rested on, kb_upsert must refuse the write, quoting the omitted items, unless origin.ref cites words changed by that write
    role: condition
    status: modeled
    span:
      start: 0
      end: 217
    subjects:
      - kibi.requirement.rests_on
logic_claims:
  - CLAIM-B746823D9BF0589F
id: REQ-rests-on-drop-needs-cited-words
type: req
semantic_clauses:
  - When a requirement that supersedes others is written with a rests_on that omits something they rested on, kb_upsert must refuse the write, quoting the omitted items, unless origin.ref cites words changed by that write.
---
When a requirement that supersedes others is written with a rests_on that omits something they rested on, kb_upsert must refuse the write, quoting the omitted items, unless origin.ref cites words changed by that write.

## Context

A warning did not stop agents from dropping a stopgap: some read only the status and nextActions of a result, and some sent an empty rests_on. Only the person can say an assumption no longer holds, so a write that drops one needs their words, cited in origin.ref, or it does not go through.

## Source

> Observed in use: agents replaced a requirement with an empty rests_on and dropped a stopgap that only the old requirement's reason recorded. Statement approved as written on 2026-12-09: "Approve all as written".
