---
title: Conflict texts name the commit behind the code
status: active
firmness: default
origin:
  kind: agent
  ref: Piotr chose "Approve all, four hosts refuse too" on the card "Approve the nine rule wordings and the PR refusal on the four advise-only hosts?", 2026-12-26T06:43:18Z
  recorded_at: '2026-12-25T12:42:53.630Z'
  approved_by: Piotr
rationale: In 34 stale-record benchmark runs the edit hook detected every conflict between a firm record and the code, but what reached the person often lacked the commit behind the code, so they could not tell a deliberate change from drift.
semantic_text: Every text in which Kibi reports a conflict between a firm requirement and the code must name the commit that introduced the code's current behaviour and that commit's subject.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: e604fda80c98e6c9bee21050219db2a6590fa1a8a68f7519efaee7bfec6a98c8
semantic_inventory:
  - claim_key: CLAIM-7EB19CDCFC9E70AB
    claim_text: Every text in which Kibi reports a conflict between a firm requirement and the code must name the commit that introduced the code's current behaviour and that commit's subject
    role: normative
    status: modeled
    span:
      start: 0
      end: 175
    subjects:
      - kibi.conflict_report.code_commit
logic_claims:
  - CLAIM-7EB19CDCFC9E70AB
id: REQ-conflict-texts-name-behaviour-commit
type: req
required_evidence: tested
---
Every text in which Kibi reports a conflict between a firm requirement and the code must name the commit that introduced the code's current behaviour and that commit's subject.

## Context

In 34 stale-record benchmark runs the edit hook detected every conflict between a firm record and the code, but what reached the person often lacked the commit behind the code, so they could not tell a deliberate change from drift.

## Source

> Piotr chose "Approve all, four hosts refuse too" on the card "Approve the nine rule wordings and the PR refusal on the four advise-only hosts?", 2026-12-26T06:43:18Z
