---
title: Requirement links follow a renamed declaration when kibi syncs
status: open
priority: should
firmness: default
required_evidence: tested
tags:
  - sync
  - symbols
semantic_text: When a commit renames a function, class, method or constant that requirements are linked to and leaves its definition otherwise unchanged, kibi must move those links to the new name when it syncs, and report each link it moved.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 04aa0d9c10cabe18ec3fc52dd131136727de33bf4ddf2b78faf883281b1e3b1f
semantic_inventory:
  - claim_key: CLAIM-B66A332DAE637505
    claim_text: When a commit renames a function, class, method or constant that requirements are linked to
    role: condition
    status: modeled
    span:
      start: 0
      end: 91
    subjects:
      - kibi.symbol.links
  - claim_key: CLAIM-F77119A757F2E113
    claim_text: leaves its definition otherwise unchanged, kibi must move those links to the new name when it syncs, and report each link it moved
    role: normative
    status: modeled
    span:
      start: 96
      end: 226
    subjects:
      - kibi.symbol.links
logic_claims:
  - CLAIM-B66A332DAE637505
  - CLAIM-F77119A757F2E113
origin:
  kind: agent
  recorded_at: '2026-12-09T22:39:00.447Z'
  ref: 'Statement approved as written on 2026-12-10: "Approve all as written".'
  approved_by: maintainer
rationale: Symbol records are matched to code by name, so a rename that changed nothing else left every requirement linked to the old name and to nothing in the renamed code, and a reader of that code was no longer told the rule applies there.
id: REQ-symbol-links-follow-rename
type: req
---
When a commit renames a function, class, method or constant that requirements are linked to and leaves its definition otherwise unchanged, kibi must move those links to the new name when it syncs, and report each link it moved.

## Context

Symbol records are matched to code by name, so a rename that changed nothing else left every requirement linked to the old name and to nothing in the renamed code, and a reader of that code was no longer told the rule applies there.
