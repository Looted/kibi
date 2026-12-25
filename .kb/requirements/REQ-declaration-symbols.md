---
title: What Kibi reads as declarations in the languages added after GDScript
status: open
firmness: firm
semantic_text: In Kotlin, Swift, Dart and Scala files, Kibi must report the types, functions and methods that the file declares. In Kotlin, Swift, Dart and Scala files, Kibi must not report declarations local to a function body.
semantic_clauses:
  - In Kotlin, Swift, Dart and Scala files, Kibi must report the types, functions and methods that the file declares
  - In Kotlin, Swift, Dart and Scala files, Kibi must not report declarations local to a function body
origin:
  kind: agent
  ref: 'Maintainer approval, 2026-12-25: "Approve the rule". The approved rule names eight languages; this records the part that is implemented. Recorded now for Kotlin, Swift, Dart and Scala.'
  approved_by: maintainer
  recorded_at: '2026-12-25T10:21:44.621Z'
rationale: A requirement can only be linked to a declaration Kibi can name, and a local declaration or a guessed name would make a link point at nothing stable.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 2116a37f53165de6a073d2f30798d8f27fac4f04a6cf5adebcc7f5716fbe44af
semantic_inventory:
  - claim_key: CLAIM-1C525FA97E00E03B
    claim_text: In Kotlin, Swift, Dart and Scala files, Kibi must report the types, functions and methods that the file declares
    role: normative
    status: modeled
    span:
      start: 0
      end: 112
    subjects:
      - kibi.plugin.declaration_symbols
  - claim_key: CLAIM-861873193489687A
    claim_text: In Kotlin, Swift, Dart and Scala files, Kibi must not report declarations local to a function body
    role: normative
    status: modeled
    span:
      start: 114
      end: 212
    subjects:
      - kibi.plugin.declaration_symbols
logic_claims:
  - CLAIM-1C525FA97E00E03B
  - CLAIM-861873193489687A
id: REQ-declaration-symbols
type: req
---
In Kotlin, Swift, Dart and Scala files, Kibi must report the types, functions and methods that the file declares. In Kotlin, Swift, Dart and Scala files, Kibi must not report declarations local to a function body.

## Why

A requirement can only be linked to a declaration Kibi can name, and a local declaration or a guessed name would make a link point at nothing stable.

## Source

> Maintainer approval, 2026-12-25: "Approve the rule". The approved rule names eight languages; this records the part that is implemented. Recorded now for Kotlin, Swift, Dart and Scala.
