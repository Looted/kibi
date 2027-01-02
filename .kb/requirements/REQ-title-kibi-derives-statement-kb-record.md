---
title: Kibi derives the whole first sentence as a title and never cuts it
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-31T21:08:39.383Z'
  approved_by: maintainer
  ref: Owner's decision on 2027-01-01 16:23:57Z (decision card "Approve the PR's 10 new Kibi rules as written?", chosen "Approve all 10")
rationale: A title cut anywhere else, or ending in an ellipsis, says less or other than the rule does, so a reader has to open the entry to learn it.
semantic_text: A title Kibi derives from a statement, in kb_record, kb_supersede and a kb_model strict write set, must be the whole first sentence and must never end in an ellipsis. kb_record and kb_supersede must take a title the caller passes instead of the derived one.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 05c09b28b66ec04a2c073f8f91e10b16ac8120f54ee597d921c1a657aa584ac6
semantic_inventory:
  - claim_key: CLAIM-045C5785A3BF950A
    claim_text: A title Kibi derives from a statement, in kb_record, kb_supersede and a kb_model strict write set, must be the whole first sentence and must never end in an ellipsis. kb_record and kb_supersede must take a title the caller passes instead of the derived one
    role: normative
    status: modeled
    span:
      start: 0
      end: 256
    subjects:
      - kibi.knowledge.derived_title
logic_claims:
  - CLAIM-045C5785A3BF950A
id: REQ-title-kibi-derives-statement-kb-record
type: req
required_evidence: tested
---
A title Kibi derives from a statement, in kb_record, kb_supersede and a kb_model strict write set, must be the whole first sentence and must never end in an ellipsis. kb_record and kb_supersede must take a title the caller passes instead of the derived one.

## Context

A title cut anywhere else, or ending in an ellipsis, says less or other than the rule does, so a reader has to open the entry to learn it.
