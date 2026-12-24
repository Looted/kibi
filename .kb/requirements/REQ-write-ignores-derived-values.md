---
title: A write ignores derived values sent back
status: open
priority: should
origin:
  kind: agent
  recorded_at: '2026-12-24T08:53:32.122Z'
firmness: default
rationale: Writers copy rows and symbols out of Kibi's own answers, and refusing what Kibi derives cost another call for nothing the writer had to decide.
semantic_text: A write must leave out a relationship row field or symbol coordinate that Kibi derives, and list it in its result, instead of refusing the write.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 96997c5b44ffaa96a0441c6e41e2a593722342efabd7c1c2b990178213946314
semantic_inventory:
  - claim_key: CLAIM-C0709ED08B812D2B
    claim_text: A write must leave out a relationship row field or symbol coordinate that Kibi derives, and list it in its result, instead of refusing the write
    role: normative
    status: missing
    span:
      start: 0
      end: 144
    subjects:
      - kibi.sent_back_values
logic_claims:
  - CLAIM-C0709ED08B812D2B
id: REQ-write-ignores-derived-values
type: req
---
A write must leave out a relationship row field or symbol coordinate that Kibi derives, and list it in its result, instead of refusing the write.

## Context

Writers copy rows and symbols out of Kibi's own answers, and refusing what Kibi derives cost another call for nothing the writer had to decide.
