---
title: A write reads another of Kibi's spellings as the canonical input
status: open
priority: must
origin:
  kind: agent
  recorded_at: '2026-12-22T11:14:18.205Z'
firmness: default
semantic_clauses:
  - When a write operation is given a value under another of Kibi's own names for its field, or beside the object it belongs in, it must record what the canonical input records
  - and list that reading in its result
  - and refuse the input when it gives both forms
rationale: Writers send the whole payload again when Kibi refuses a value it understands, written the way another Kibi tool spells it.
semantic_text: When a write operation is given a value under another of Kibi's own names for its field, or beside the object it belongs in, it must record what the canonical input records and list that reading in its result, and refuse the input when it gives both forms.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: ca3c2e4ffc0e524dee1dbfb3a7d2390ba5e42cc363a777e67391123968d2f436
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
  - claim_key: CLAIM-78A1C9FD8D6403BD
    claim_text: and refuse the input when it gives both forms
    role: normative
    status: modeled
    span:
      start: 210
      end: 255
logic_claims:
  - CLAIM-7E1C63968AA8150E
  - CLAIM-60D5FFDC2FA54B2D
  - CLAIM-78A1C9FD8D6403BD
id: REQ-write-input-other-spellings
type: req
required_evidence: tested
---
When a write operation is given a value under another of Kibi's own names for its field, or beside the object it belongs in, it must record what the canonical input records and list that reading in its result, and refuse the input when it gives both forms.

## Context

Writers send the whole payload again when Kibi refuses a value it understands, written the way another Kibi tool spells it.
