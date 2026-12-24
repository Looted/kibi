---
title: A write ignores derived values sent back
status: open
priority: should
origin:
  kind: agent
  recorded_at: '2026-12-24T08:53:32.122Z'
firmness: default
rationale: Writers copy rows and symbols out of Kibi's own answers, and refusing what Kibi derives cost another call for nothing the writer had to decide.
semantic_text: A write sent a relationship row with the id Kibi returned it with, or a symbol with its derived coordinates, must leave those derived fields out and list them in its result instead of refusing the write.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 2ad2f5351e1b3b0b8fb8ee2ec25928091f8b8848fb4c252fef2962897087866c
semantic_inventory:
  - claim_key: CLAIM-6987FA8BB1EFDB27
    claim_text: A write sent a relationship row with the id Kibi returned it with, or a symbol with its derived coordinates, must leave those derived fields out and list them in its result instead of refusing the write
    role: normative
    status: modeled
    span:
      start: 0
      end: 202
    subjects:
      - kibi.sent_back_values
logic_claims:
  - CLAIM-6987FA8BB1EFDB27
id: REQ-write-ignores-derived-values
type: req
---
A write sent a relationship row with the id Kibi returned it with, or a symbol with its derived coordinates, must leave those derived fields out and list them in its result instead of refusing the write.

## Context

Writers copy rows and symbols out of Kibi's own answers, and refusing what Kibi derives cost another call for nothing the writer had to decide.
