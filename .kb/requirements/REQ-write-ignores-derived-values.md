---
title: A write ignores derived values sent back
status: open
priority: should
origin:
  kind: agent
  recorded_at: '2026-12-24T08:53:32.122Z'
  ref: 'Approved as written on 2026-12-25: "A write sent a relationship row with the id Kibi returned it with must leave the row fields Kibi derives out and list them in its result instead of refusing the write."'
  approved_by: maintainer
firmness: default
rationale: Writers copy rows out of Kibi's own answers, and refusing what Kibi derives cost another call for nothing the writer had to decide.
semantic_text: A write sent a relationship row with the id Kibi returned it with must leave the row fields Kibi derives out and list them in its result instead of refusing the write.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f8cf42c70b21d7c206d2d259855f274d866e4072b7dde0d508c5f53cd0e4d072
semantic_inventory:
  - claim_key: CLAIM-A7DA565467615A68
    claim_text: A write sent a relationship row with the id Kibi returned it with must leave the row fields Kibi derives out and list them in its result instead of refusing the write
    role: normative
    status: modeled
    span:
      start: 0
      end: 166
    subjects:
      - kibi.sent_back_values
logic_claims:
  - CLAIM-A7DA565467615A68
id: REQ-write-ignores-derived-values
type: req
required_evidence: tested
---
A write sent a relationship row with the id Kibi returned it with must leave the row fields Kibi derives out and list them in its result instead of refusing the write.

## Context

Writers copy rows out of Kibi's own answers, and refusing what Kibi derives cost another call for nothing the writer had to decide.
