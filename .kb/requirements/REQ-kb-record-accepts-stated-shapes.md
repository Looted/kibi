---
title: kb_record accepts the common near-miss shapes and records what the canonical input records
status: closed
priority: must
firmness: firm
required_evidence: tested
tags:
  - agent-writes
  - capture
  - historical-status:superseded
origin:
  kind: human
  ref: Owner's approval on 2026-12-13 (decision card "Approve all as written", 17:53Z) of the statement "kb_record must accept a code entry written as "file#symbol", or as one entry not wrapped in a list, origin.ref in place of quote, and rationale in place of why, and record the same requirement it records for the canonical input. kb_record must ignore type, title and tags, which it derives itself. Its result must show the canonical input it recorded."
  approved_by: maintainer
  recorded_at: '2026-12-13T17:53:00.000Z'
rationale: Agents called kb_record with code as a path string, as one object, or with origin.ref and rationale for quote and why; each call failed and cost a retry.
semantic_text: kb_record must accept a code entry written as "file#symbol", or as one entry not wrapped in a list, origin.ref in place of quote, and rationale in place of why, and record the same requirement it records for the canonical input. kb_record must ignore type, title and tags, which it derives itself. Its result must show the canonical input it recorded.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 98abf29b5e435b096aa20fd8bf04de5e73429902a02bce13ff78614727604412
semantic_inventory:
  - claim_key: CLAIM-B336548FB5046F70
    claim_text: kb_record must accept a code entry written as "file#symbol", or as one entry not wrapped in a list, origin.ref in place of quote, and rationale in place of why, and record the same requirement it records for the canonical input. kb_record must ignore type, title and tags, which it derives itself
    role: normative
    status: modeled
    span:
      start: 0
      end: 296
  - claim_key: CLAIM-50A55B19BDEE1ED9
    claim_text: Its result must show the canonical input it recorded
    role: normative
    status: modeled
    span:
      start: 298
      end: 350
logic_claims:
  - CLAIM-B336548FB5046F70
  - CLAIM-50A55B19BDEE1ED9
id: REQ-kb-record-accepts-stated-shapes
type: req
---
kb_record must accept a code entry written as "file#symbol", or as one entry not wrapped in a list, origin.ref in place of quote, and rationale in place of why, and record the same requirement it records for the canonical input. kb_record must ignore type, title and tags, which it derives itself. Its result must show the canonical input it recorded.

## Context

Agents called kb_record with code as a path string, as one object, or with origin.ref and rationale for quote and why; each call failed and cost a retry.

## Source

> kb_record must accept a code entry written as "file#symbol", or as one entry not wrapped in a list, origin.ref in place of quote, and rationale in place of why, and record the same requirement it records for the canonical input. kb_record must ignore type, title and tags, which it derives itself. Its result must show the canonical input it recorded.

Owner approval, 2026-12-13 17:53Z, decision card "Approve all as written".
