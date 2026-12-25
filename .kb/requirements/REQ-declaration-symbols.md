---
title: What Kibi reads as declarations in the languages added after GDScript
status: open
firmness: firm
semantic_text: In Kotlin, Swift, Dart, Lua, Scala and Elixir files, Kibi must report the types, functions and methods that the file declares. In Kotlin, Swift, Dart, Lua, Scala and Elixir files, Kibi must not report declarations local to a function body.
semantic_clauses:
  - In Kotlin, Swift, Dart, Lua, Scala and Elixir files, Kibi must report the types, functions and methods that the file declares
  - In Kotlin, Swift, Dart, Lua, Scala and Elixir files, Kibi must not report declarations local to a function body
origin:
  kind: agent
  ref: 'Maintainer approval, 2026-12-25: "Approve the rule". The approved rule names eight languages; this records the part that is implemented. Recorded now for Kotlin, Swift, Dart and Scala. Lua and Elixir added to the record; the approved clauses on Elixir clauses and run-time names are recorded in REQ-declaration-symbol-names.'
  approved_by: maintainer
  recorded_at: '2026-12-25T13:16:28.768Z'
rationale: A requirement can only be linked to a declaration Kibi can name, and a local declaration or a guessed name would make a link point at nothing stable.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: e19f7ec6d8d6d0524614bf89a2ca24f29d3ca53b8c5b21b4eb79892b5878ece6
semantic_inventory:
  - claim_key: CLAIM-3BD3057FA24ED8CF
    claim_text: In Kotlin, Swift, Dart, Lua, Scala and Elixir files, Kibi must report the types, functions and methods that the file declares
    role: normative
    status: modeled
    span:
      start: 0
      end: 125
    subjects:
      - kibi.plugin.declaration_symbols
  - claim_key: CLAIM-A1DBC0A48E2C644F
    claim_text: In Kotlin, Swift, Dart, Lua, Scala and Elixir files, Kibi must not report declarations local to a function body
    role: normative
    status: modeled
    span:
      start: 127
      end: 238
    subjects:
      - kibi.plugin.declaration_symbols
logic_claims:
  - CLAIM-3BD3057FA24ED8CF
  - CLAIM-A1DBC0A48E2C644F
id: REQ-declaration-symbols
type: req
---
In Kotlin, Swift, Dart, Lua, Scala and Elixir files, Kibi must report the types, functions and methods that the file declares. In Kotlin, Swift, Dart, Lua, Scala and Elixir files, Kibi must not report declarations local to a function body.

## Why

A requirement can only be linked to a declaration Kibi can name, and a local declaration or a guessed name would make a link point at nothing stable.

## Source

> Maintainer approval, 2026-12-25: "Approve the rule". The approved rule names eight languages; this records the part that is implemented. Recorded now for Kotlin, Swift, Dart and Scala. Lua and Elixir added to the record; the approved clauses on Elixir clauses and run-time names are recorded in REQ-declaration-symbol-names.
