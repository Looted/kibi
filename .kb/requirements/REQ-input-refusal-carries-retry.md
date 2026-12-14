---
title: A rejected kb_record, kb_upsert or kb_review_firm_edit lists every failing field and carries a retry input
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - agent-writes
  - mcp
  - cli
origin:
  kind: human
  ref: 'Owner''s approval on 2026-12-13 (decision card "Approve all as written", 17:53Z) of the statement "When kb_record, kb_upsert or kb_review_firm_edit rejects an input, the rejection must list every failing field and carry a retry input: the caller''s input with each fix Kibi can make itself already applied, and a named placeholder for each value only the caller can supply."'
  approved_by: maintainer
  recorded_at: '2026-12-13T17:53:00.000Z'
rationale: A rejected write listed one failing field at a time, so an agent needed several calls to learn what was wrong, and the many failed upserts cost every agent the same retries.
semantic_text: 'When kb_record, kb_upsert or kb_review_firm_edit rejects an input, the rejection must list every failing field and carry a retry input: the caller''s input with each fix Kibi can make itself already applied, and a named placeholder for each value only the caller can supply.'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: fcb4e7e59e607a64640bed260d2f105074d1c19a0c24bdee8b26429ebbc62cb2
semantic_inventory:
  - claim_key: CLAIM-E38003A1EDA6C282
    claim_text: 'When kb_record, kb_upsert or kb_review_firm_edit rejects an input, the rejection must list every failing field and carry a retry input: the caller''s input with each fix Kibi can make itself already applied, and a named placeholder for each value only the caller can supply'
    role: condition
    status: modeled
    span:
      start: 0
      end: 272
logic_claims:
  - CLAIM-E38003A1EDA6C282
id: REQ-input-refusal-carries-retry
type: req
---
When kb_record, kb_upsert or kb_review_firm_edit rejects an input, the rejection must list every failing field and carry a retry input: the caller's input with each fix Kibi can make itself already applied, and a named placeholder for each value only the caller can supply.

## Context

A rejected write listed one failing field at a time, so an agent needed several calls to learn what was wrong, and the many failed upserts cost every agent the same retries.

## Source

> When kb_record, kb_upsert or kb_review_firm_edit rejects an input, the rejection must list every failing field and carry a retry input: the caller's input with each fix Kibi can make itself already applied, and a named placeholder for each value only the caller can supply.

Owner approval, 2026-12-13 17:53Z, decision card "Approve all as written".
