---
title: kb_record writes one kb_upsert payload
status: open
priority: must
firmness: default
required_evidence: tested
tags:
  - kb-record
  - write-path
origin:
  kind: agent
  ref: 'Maintainer request: a stated rule is recorded with one kb_record call, translated into one kb_upsert payload, that returns the commit gate''s verdict; facts and other modeling stay on kb_upsert. Reworded on 2026-12-13 to exclude a statement that is a current requirement''s, which REQ-kb-record-duplicate-statement (approved by the owner as written, decision card "Approve all as written", 17:53Z) answers without writing.'
  approved_by: maintainer
  recorded_at: '2026-12-13T19:46:33.553Z'
rationale: A second write path would drift from kb_upsert's validation and let in a rule a hand-written payload is refused for; one payload through kb_upsert keeps a single set of checks for every write.
semantic_text: Unless its statement is a current requirement's, kb_record must translate its input into exactly one kb_upsert payload, never setting origin.approved_by, and must write only by running that payload through kb_upsert. For the same knowledge base, the entities, relationships and verdict such a kb_record call produces must be identical to those of kb_upsert with that payload followed by kb_check with changed:true for the same files. Such a kb_record call with dryRun:true must return that payload and kb_upsert's dry-run result for it, and write nothing.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: ad6ef8a32e61901e3020b556697ad4e3e82f8b45710476b83cbd2b7c740a94bc
semantic_inventory:
  - claim_key: CLAIM-82D33381BDE29711
    claim_text: Unless its statement is a current requirement's, kb_record must translate its input into exactly one kb_upsert payload, never setting origin.approved_by, and must write only by running that payload through kb_upsert
    role: exception
    status: modeled
    span:
      start: 0
      end: 215
  - claim_key: CLAIM-096C40A0DE7B6B82
    claim_text: For the same knowledge base, the entities, relationships and verdict such a kb_record call produces must be identical to those of kb_upsert with that payload followed by kb_check with changed:true for the same files
    role: normative
    status: modeled
    span:
      start: 217
      end: 432
  - claim_key: CLAIM-BE283B9E5B0AE89C
    claim_text: Such a kb_record call with dryRun:true must return that payload and kb_upsert's dry-run result for it, and write nothing
    role: normative
    status: modeled
    span:
      start: 434
      end: 554
logic_claims:
  - CLAIM-82D33381BDE29711
  - CLAIM-096C40A0DE7B6B82
  - CLAIM-BE283B9E5B0AE89C
id: REQ-kb-record-upsert-equivalence
type: req
---
Unless its statement is a current requirement's, kb_record must translate its input into exactly one kb_upsert payload, never setting origin.approved_by, and must write only by running that payload through kb_upsert. For the same knowledge base, the entities, relationships and verdict such a kb_record call produces must be identical to those of kb_upsert with that payload followed by kb_check with changed:true for the same files. Such a kb_record call with dryRun:true must return that payload and kb_upsert's dry-run result for it, and write nothing.

## Context

A second write path would drift from kb_upsert's validation and let in a rule a hand-written payload is refused for; one payload through kb_upsert keeps a single set of checks for every write.

## Source

> Maintainer request: a stated rule is recorded with one kb_record call, translated into one kb_upsert payload, that returns the commit gate's verdict; facts and other modeling stay on kb_upsert.
