---
title: A superseded requirement's reason is carried or dropped on the person's words
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - supersession
  - reason
origin:
  kind: human
  ref: 'Statement approved as written on 2026-12-15: "Approve all three". Statement: "When a requirement supersedes another, the superseded requirement''s reason must be carried onto the new record or dropped explicitly with the words that drop it; kb_record and kb_upsert refuse a supersede that does neither."'
  approved_by: maintainer
  recorded_at: '2026-12-15T18:19:24.360Z'
rationale: A replacing record that holds only its own reason leaves the reason the rule was first made for on a closed record that later sessions do not read. Only the person can say a reason no longer applies, so a write that drops one must cite their words.
semantic_text: When a requirement supersedes another, the superseded requirement's reason must be carried onto the new record or dropped explicitly with the words that drop it; kb_record and kb_upsert refuse a supersede that does neither.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 07fedb01ed079b547e257202c17ccc36b808ba2a4250ff97080a4f5c9a25eab3
semantic_inventory:
  - claim_key: CLAIM-0B306AFBA99D7490
    claim_text: When a requirement supersedes another, the superseded requirement's reason must be carried onto the new record or dropped explicitly with the words that drop it
    role: condition
    status: modeled
    span:
      start: 0
      end: 160
    subjects:
      - kibi.requirement.reason
  - claim_key: CLAIM-9E3B60B6C8C30AFA
    claim_text: kb_record and kb_upsert refuse a supersede that does neither
    role: descriptive
    status: modeled
    span:
      start: 162
      end: 222
    subjects:
      - kibi.requirement.reason
logic_claims:
  - CLAIM-0B306AFBA99D7490
  - CLAIM-9E3B60B6C8C30AFA
id: REQ-supersede-reason-carried-or-dropped
type: req
---
When a requirement supersedes another, the superseded requirement's reason must be carried onto the new record or dropped explicitly with the words that drop it; kb_record and kb_upsert refuse a supersede that does neither.

## Context

A replacing record that holds only its own reason leaves the reason the rule was first made for on a closed record that later sessions do not read. Only the person can say a reason no longer applies, so a write that drops one must cite their words.

## Source

> Statement approved as written on 2026-12-15: "Approve all three". Statement: "When a requirement supersedes another, the superseded requirement's reason must be carried onto the new record or dropped explicitly with the words that drop it; kb_record and kb_upsert refuse a supersede that does neither."
