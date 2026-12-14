---
title: kb_record returns the current requirement that has the statement and writes nothing
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - capture
  - agent-writes
origin:
  kind: human
  ref: Owner's approval on 2026-12-13 (decision card "Approve all as written", 17:53Z) of the statement "When kb_record is given a statement that matches the statement of a current requirement, it must return that requirement and write nothing."
  approved_by: maintainer
  recorded_at: '2026-12-13T17:53:00.000Z'
rationale: A repeated kb_record call recorded the same rule a second time under a new id.
semantic_text: When kb_record is given a statement that matches the statement of a current requirement, it must return that requirement and write nothing.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 342950207660d24a715770cfef85071f4ec762185d8fe4f418faecb66bcc0d0f
semantic_inventory:
  - claim_key: CLAIM-2D2B4C6DB4FB7264
    claim_text: When kb_record is given a statement that matches the statement of a current requirement, it must return that requirement and write nothing
    role: condition
    status: modeled
    span:
      start: 0
      end: 138
logic_claims:
  - CLAIM-2D2B4C6DB4FB7264
id: REQ-kb-record-duplicate-statement
type: req
---
When kb_record is given a statement that matches the statement of a current requirement, it must return that requirement and write nothing.

## Context

A repeated kb_record call recorded the same rule a second time under a new id.

## Source

> When kb_record is given a statement that matches the statement of a current requirement, it must return that requirement and write nothing.

Owner approval, 2026-12-13 17:53Z, decision card "Approve all as written".
