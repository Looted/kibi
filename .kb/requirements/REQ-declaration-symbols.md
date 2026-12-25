---
title: What Kibi reads as declarations in the languages added after GDScript
status: open
firmness: firm
semantic_text: In Kotlin, Swift, Dart, Lua, Scala, Elixir, PowerShell and Zig files, Kibi must report the types, functions and methods that the file declares. In Kotlin, Swift, Dart, Lua, Scala, Elixir, PowerShell and Zig files, Kibi must not report declarations local to a function body.
semantic_clauses:
  - In Kotlin, Swift, Dart, Lua, Scala, Elixir, PowerShell and Zig files, Kibi must report the types, functions and methods that the file declares
  - In Kotlin, Swift, Dart, Lua, Scala, Elixir, PowerShell and Zig files, Kibi must not report declarations local to a function body
origin:
  kind: agent
  ref: 'Maintainer approval, 2026-12-25: "Approve the rule"; the approved rule names eight languages, and this records it for all eight: Kotlin, Swift, Dart, Lua, Scala, Elixir, PowerShell and Zig.'
  approved_by: maintainer
  recorded_at: '2026-12-25T14:27:14.002Z'
rationale: A requirement can only be linked to a declaration Kibi can name, and a local declaration or a guessed name would make a link point at nothing stable.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 1bd1fe15e94e37c8b047a75f13d9cf2f8314ebe6d312326df5c8c5507b582c62
semantic_inventory:
  - claim_key: CLAIM-AD5B9D21DA77C555
    claim_text: In Kotlin, Swift, Dart, Lua, Scala, Elixir, PowerShell and Zig files, Kibi must report the types, functions and methods that the file declares
    role: normative
    status: modeled
    span:
      start: 0
      end: 142
    subjects:
      - kibi.plugin.declaration_symbols
  - claim_key: CLAIM-EC607F2B89F6E7CF
    claim_text: In Kotlin, Swift, Dart, Lua, Scala, Elixir, PowerShell and Zig files, Kibi must not report declarations local to a function body
    role: normative
    status: modeled
    span:
      start: 144
      end: 272
    subjects:
      - kibi.plugin.declaration_symbols
logic_claims:
  - CLAIM-AD5B9D21DA77C555
  - CLAIM-EC607F2B89F6E7CF
id: REQ-declaration-symbols
type: req
---
In Kotlin, Swift, Dart, Lua, Scala, Elixir, PowerShell and Zig files, Kibi must report the types, functions and methods that the file declares. In Kotlin, Swift, Dart, Lua, Scala, Elixir, PowerShell and Zig files, Kibi must not report declarations local to a function body.

## Why

A requirement can only be linked to a declaration Kibi can name, and a local declaration or a guessed name would make a link point at nothing stable.

## Source

> Maintainer approval, 2026-12-25: "Approve the rule"; the approved rule names eight languages, and this records it for all eight: Kotlin, Swift, Dart, Lua, Scala, Elixir, PowerShell and Zig.
