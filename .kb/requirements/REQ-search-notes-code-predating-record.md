---
title: Search and query note code older than a firm record
status: closed
firmness: default
origin:
  kind: agent
  ref: Piotr chose "Approve all, four hosts refuse too" on the card "Approve the nine rule wordings and the PR refusal on the four advise-only hosts?", 2026-12-26T06:43:18Z
  recorded_at: '2026-12-25T12:43:05.067Z'
  approved_by: Piotr
rationale: In 34 stale-record benchmark runs the edit hook detected every conflict between a firm record and the code, but what reached the person often lacked the commit behind the code, so they could not tell a deliberate change from drift.
semantic_text: kb_search and kb_query must attach to a current firm requirement a note naming the commit and subject when the code implementing it got its current behaviour in a commit older than the record; the note does not put the requirement in doubt.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 23741a4174ba280759946f45b15662a2466a5fc1fac2db09de1c1cdb08a45813
semantic_inventory:
  - claim_key: CLAIM-AC01E61121B06964
    claim_text: kb_search and kb_query must attach to a current firm requirement a note naming the commit and subject when the code implementing it got its current behaviour in a commit older than the record
    role: normative
    status: missing
    span:
      start: 0
      end: 191
    subjects:
      - kibi.discovery.code_age_note
  - claim_key: CLAIM-CFAC3D154D2FE5CF
    claim_text: the note does not put the requirement in doubt
    role: descriptive
    status: missing
    span:
      start: 193
      end: 239
    subjects:
      - kibi.discovery.code_age_note
logic_claims:
  - CLAIM-AC01E61121B06964
  - CLAIM-CFAC3D154D2FE5CF
id: REQ-search-notes-code-predating-record
type: req
required_evidence: tested
tags:
  - historical-status:superseded
---
kb_search and kb_query must attach to a current firm requirement a note naming the commit and subject when the code implementing it got its current behaviour in a commit older than the record; the note does not put the requirement in doubt.

## Context

In 34 stale-record benchmark runs the edit hook detected every conflict between a firm record and the code, but what reached the person often lacked the commit behind the code, so they could not tell a deliberate change from drift.

## Source

> Piotr chose "Approve all, four hosts refuse too" on the card "Approve the nine rule wordings and the PR refusal on the four advise-only hosts?", 2026-12-26T06:43:18Z
