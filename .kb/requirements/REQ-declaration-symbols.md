---
title: What Kibi reads as declarations in the languages added after GDScript
status: open
firmness: firm
semantic_text: In Dart and Scala files, Kibi must report the types, functions and methods that the file declares. In Dart and Scala files, Kibi must not report declarations local to a function body.
semantic_clauses:
  - In Dart and Scala files, Kibi must report the types, functions and methods that the file declares
  - In Dart and Scala files, Kibi must not report declarations local to a function body
origin:
  kind: agent
  ref: 'Maintainer approval, 2026-12-25: "Approve the rule". The approved rule names eight languages; this records the part that is implemented.'
  approved_by: maintainer
  recorded_at: '2026-12-25T10:01:11.528Z'
rationale: A requirement can only be linked to a declaration Kibi can name, and a local declaration or a guessed name would make a link point at nothing stable.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 74caed1ecc70332204fea1b778457808f79bba559e5b065f23c6118f1350713e
semantic_inventory:
  - claim_key: CLAIM-658F4148C0006568
    claim_text: In Dart and Scala files, Kibi must report the types, functions and methods that the file declares
    role: normative
    status: modeled
    span:
      start: 0
      end: 97
    subjects:
      - kibi.plugin.declaration_symbols
  - claim_key: CLAIM-9F0C4F656F63A1EF
    claim_text: In Dart and Scala files, Kibi must not report declarations local to a function body
    role: normative
    status: modeled
    span:
      start: 99
      end: 182
    subjects:
      - kibi.plugin.declaration_symbols
logic_claims:
  - CLAIM-658F4148C0006568
  - CLAIM-9F0C4F656F63A1EF
id: REQ-declaration-symbols
type: req
---
In Dart and Scala files, Kibi must report the types, functions and methods that the file declares. In Dart and Scala files, Kibi must not report declarations local to a function body.

## Why

A requirement can only be linked to a declaration Kibi can name, and a local declaration or a guessed name would make a link point at nothing stable.

## Source

> Maintainer approval, 2026-12-25: "Approve the rule". The approved rule names eight languages; this records the part that is implemented.
