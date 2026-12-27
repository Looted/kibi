---
title: Writes warn when a related firm rule's code predates its record
status: closed
firmness: default
origin:
  kind: agent
  ref: Piotr chose "Approve all, four hosts refuse too" on the card "Approve the nine rule wordings and the PR refusal on the four advise-only hosts?", 2026-12-26T06:43:18Z
  recorded_at: '2026-12-25T12:43:14.719Z'
  approved_by: Piotr
rationale: In 34 stale-record benchmark runs the edit hook detected every conflict between a firm record and the code, but what reached the person often lacked the commit behind the code, so they could not tell a deliberate change from drift.
semantic_text: A kb_record or requirement kb_upsert result must warn when a related current firm requirement's implementing code got its current behaviour in a commit older than that record, naming the requirement, the commit and its subject, and saying that the no-conflict outcome compares records and not code.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: b370d1da6a5c16693fb98531630504c84f69ba910e2677bdd5e87163c051d613
semantic_inventory:
  - claim_key: CLAIM-61F9773185C6E043
    claim_text: A kb_record or requirement kb_upsert result must warn when a related current firm requirement's implementing code got its current behaviour in a commit older than that record, naming the requirement, the commit and its subject, and saying that the no-conflict outcome compares records and not code
    role: normative
    status: missing
    span:
      start: 0
      end: 297
    subjects:
      - kibi.write_result.predating_code_warning
logic_claims:
  - CLAIM-61F9773185C6E043
id: REQ-record-warns-code-predating-record
type: req
required_evidence: tested
tags:
  - historical-status:superseded
---
A kb_record or requirement kb_upsert result must warn when a related current firm requirement's implementing code got its current behaviour in a commit older than that record, naming the requirement, the commit and its subject, and saying that the no-conflict outcome compares records and not code.

## Context

In 34 stale-record benchmark runs the edit hook detected every conflict between a firm record and the code, but what reached the person often lacked the commit behind the code, so they could not tell a deliberate change from drift.

## Source

> Piotr chose "Approve all, four hosts refuse too" on the card "Approve the nine rule wordings and the PR refusal on the four advise-only hosts?", 2026-12-26T06:43:18Z
