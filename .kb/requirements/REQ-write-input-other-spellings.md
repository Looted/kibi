---
title: A write reads another of Kibi's spellings as the canonical input
status: open
priority: must
origin:
  kind: human
  ref: 'Owner''s approval on 2026-12-22 of the statement, first as worded with the ending "and refuse the input when it gives both forms" ("Approve both as written"), then with the ending changed to "and refuse the input when the two forms give different values" ("Refuse only if they differ"): "When a write operation is given a value under another of Kibi''s own names for its field, or beside the object it belongs in, it must record what the canonical input records and list that reading in its result, and refuse the input when the two forms give different values."'
  approved_by: maintainer
  recorded_at: '2026-12-22T23:05:00.000Z'
firmness: firm
semantic_clauses:
  - When a write operation is given a value under another of Kibi's own names for its field, or beside the object it belongs in, it must record what the canonical input records
  - and list that reading in its result
  - and refuse the input when the two forms give different values
rationale: Writers send the whole payload again when Kibi refuses a value it understands, written the way another Kibi tool spells it.
semantic_text: When a write operation is given a value under another of Kibi's own names for its field, or beside the object it belongs in, it must record what the canonical input records and list that reading in its result, and refuse the input when the two forms give different values.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 13440c47ee63ac0be8d7fd9f1426bb1bf1656f5bc0a2584f260203e0637e9e76
semantic_inventory:
  - claim_key: CLAIM-7E1C63968AA8150E
    claim_text: When a write operation is given a value under another of Kibi's own names for its field, or beside the object it belongs in, it must record what the canonical input records
    role: condition
    status: modeled
    span:
      start: 0
      end: 172
  - claim_key: CLAIM-60D5FFDC2FA54B2D
    claim_text: and list that reading in its result
    role: descriptive
    status: modeled
    span:
      start: 173
      end: 208
  - claim_key: CLAIM-A6F720F9BB16D930
    claim_text: and refuse the input when the two forms give different values
    role: normative
    status: modeled
    span:
      start: 210
      end: 271
logic_claims:
  - CLAIM-7E1C63968AA8150E
  - CLAIM-60D5FFDC2FA54B2D
  - CLAIM-A6F720F9BB16D930
id: REQ-write-input-other-spellings
type: req
required_evidence: tested
---
When a write operation is given a value under another of Kibi's own names for its field, or beside the object it belongs in, it must record what the canonical input records and list that reading in its result, and refuse the input when the two forms give different values.

## Context

Writers send the whole payload again when Kibi refuses a value it understands, written the way another Kibi tool spells it.
