---
title: The schema 21 upgrade rewrites nothing and warns that older releases drop rests_on
status: open
priority: should
firmness: default
tags:
  - migration
required_evidence: tested
semantic_clauses:
  - The schema 21 upgrade must rewrite no file, and its notes must say that Kibi releases before schema 21 drop rests_on.
semantic_inventory:
  - claim_key: CLAIM-66645F7AE7A21985
    claim_text: The schema 21 upgrade must rewrite no file, and its notes must say that Kibi releases before schema 21 drop rests_on
    role: normative
    span:
      start: 0
      end: 116
    status: modeled
    subjects:
      - kibi.requirement.rests_on
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 56cd20559d6868f875f1224386895710bf9e3cb904ae5f1a10dc0ee80c6a7496
logic_claims:
  - CLAIM-66645F7AE7A21985
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-08, approving schema 21, which lets a requirement record what it rests on: "Ok, let''s do the no-brainer ones." Statement approved as written on 2026-12-08: "Approve all as written".'
  recorded_at: '2026-12-08T18:32:19.446Z'
  approved_by: maintainer
rationale: A Kibi release that predates schema 21 drops unknown front matter keys when it rewrites a requirement, so a mixed-version team would lose rests_on without a word.
semantic_text: The schema 21 upgrade must rewrite no file, and its notes must say that Kibi releases before schema 21 drop rests_on.
id: REQ-kibi-schema-21-rests-on
type: req
---
The schema 21 upgrade must rewrite no file, and its notes must say that Kibi releases before schema 21 drop rests_on.

## Context

A Kibi release that predates schema 21 drops unknown front matter keys when it rewrites a requirement, so a mixed-version team would lose rests_on without a word.

## Source

> Maintainer decision, 2026-12-08, approving schema 21, which lets a requirement record what it rests on: "Ok, let's do the no-brainer ones." Statement approved as written on 2026-12-08: "Approve all as written".
