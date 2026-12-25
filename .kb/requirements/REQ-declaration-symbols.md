---
title: What Kibi reads as declarations in the languages added after GDScript
status: open
firmness: firm
semantic_text: In Kotlin, Swift, Dart, Lua, Scala, Elixir, PowerShell and Zig files, Kibi must report the types, functions and methods that the file declares. In Kotlin, Swift, Dart, Lua, Scala, Elixir, PowerShell and Zig files, Kibi must not report declarations local to a function body. Elixir clauses with the same module, name and arity must count as one function. Where Lua, Elixir or PowerShell code declares something whose name is only known at run time, Kibi must report the file as partly analyzed and name the place.
semantic_clauses:
  - In Kotlin, Swift, Dart, Lua, Scala, Elixir, PowerShell and Zig files, Kibi must report the types, functions and methods that the file declares
  - In Kotlin, Swift, Dart, Lua, Scala, Elixir, PowerShell and Zig files, Kibi must not report declarations local to a function body
  - Elixir clauses with the same module, name and arity must count as one function
  - Where Lua, Elixir or PowerShell code declares something whose name is only known at run time, Kibi must report the file as partly analyzed and name the place
origin:
  kind: agent
  ref: 'Maintainer approval, 2026-12-25, of this rule as written: "Approve the rule". The approved text names all eight languages; this records it in full.'
  approved_by: maintainer
  recorded_at: '2026-12-25T05:28:30.336Z'
rationale: A requirement can only be linked to a declaration Kibi can name, and a local declaration or a guessed name would make a link point at nothing stable.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: b7ea57c16c299779ab06dd2d9f4822fed0a1d91e7d56b20a7ffc3367aa254a07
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
  - claim_key: CLAIM-4F31C485D3529311
    claim_text: Elixir clauses with the same module, name and arity must count as one function
    role: normative
    status: modeled
    span:
      start: 274
      end: 352
    subjects:
      - kibi.plugin.declaration_symbols
  - claim_key: CLAIM-82F1AFD313B612AD
    claim_text: Where Lua, Elixir or PowerShell code declares something whose name is only known at run time, Kibi must report the file as partly analyzed and name the place
    role: normative
    status: modeled
    span:
      start: 354
      end: 511
    subjects:
      - kibi.plugin.declaration_symbols
logic_claims:
  - CLAIM-AD5B9D21DA77C555
  - CLAIM-EC607F2B89F6E7CF
  - CLAIM-4F31C485D3529311
  - CLAIM-82F1AFD313B612AD
id: REQ-declaration-symbols
type: req
---
In Kotlin, Swift, Dart, Lua, Scala, Elixir, PowerShell and Zig files, Kibi must report the types, functions and methods that the file declares. In Kotlin, Swift, Dart, Lua, Scala, Elixir, PowerShell and Zig files, Kibi must not report declarations local to a function body. Elixir clauses with the same module, name and arity must count as one function. Where Lua, Elixir or PowerShell code declares something whose name is only known at run time, Kibi must report the file as partly analyzed and name the place.

## Why

A requirement can only be linked to a declaration Kibi can name, and a local declaration or a guessed name would make a link point at nothing stable.

## Source

> Maintainer approval, 2026-12-25, of this rule as written: "Approve the rule". The approved text names all eight languages; this records it in full.
