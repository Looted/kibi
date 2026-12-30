---
title: Tree-sitter plugin languages and extensions
status: open
priority: must
firmness: firm
semantic_text: A tree-sitter plugin language shall be python, go, rust, java, csharp, php, c, cpp, bash, ruby, gdscript, kotlin, swift, dart, lua, scala, elixir, powershell, zig, objc, objcpp, prolog, terraform or hcl. A Python source file shall end in .py or .pyi. A Go source file shall end in .go. A Rust source file shall end in .rs. An Objective-C source file shall end in .m.
semantic_clauses:
  - A tree-sitter plugin language shall be python, go, rust, java, csharp, php, c, cpp, bash, ruby, gdscript, kotlin, swift, dart, lua, scala, elixir, powershell, zig, objc, objcpp, prolog, terraform or hcl.
  - A Python source file shall end in .py or .pyi.
  - A Go source file shall end in .go.
  - A Rust source file shall end in .rs.
  - An Objective-C source file shall end in .m.
tags:
  - proof
origin:
  kind: agent
  ref: 'Languages added 2026-12-25: "Can we add gdscript support to kibi? Also any popular languages we don''t support yet?", then, asked about the missing ones, "Yes, all we can support confidently." Kotlin and Swift recorded with their readers. Lua and Elixir recorded with their readers. PowerShell and Zig recorded with their readers. Objective-C recorded with its reader. Objective-C++ added as one more name on the words of 2026-12-25, after being asked whether to take on the `.mm` grammar: "Yes, please do, and also look at the other languages if there are problems like that that we could solve in some smart way." Wording with objcpp and "An Objective-C source file shall end in .m." approved 2026-12-30: "Approve both additions".'
  approved_by: maintainer
  recorded_at: '2026-12-25T14:26:43.983Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: a8296481b8c2e213cb277804e6a1720d31b3c31678fc89afa68a936964cc5148
semantic_inventory:
  - claim_key: CLAIM-AA7C66885A061AB8
    claim_text: A tree-sitter plugin language shall be python, go, rust, java, csharp, php, c, cpp, bash, ruby, gdscript, kotlin, swift, dart, lua, scala, elixir, powershell, zig, objc, objcpp, prolog, terraform or hcl
    role: normative
    status: modeled
    span:
      start: 0
      end: 202
  - claim_key: CLAIM-7EF27325E2CE1902
    claim_text: A Python source file shall end in .py or .pyi
    role: normative
    status: modeled
    span:
      start: 204
      end: 249
  - claim_key: CLAIM-D3B5367E18F80DF4
    claim_text: A Go source file shall end in .go
    role: normative
    status: modeled
    span:
      start: 251
      end: 284
  - claim_key: CLAIM-D5BAED30A693179C
    claim_text: A Rust source file shall end in .rs
    role: normative
    status: modeled
    span:
      start: 286
      end: 321
  - claim_key: CLAIM-E60E11BF43F70F9D
    claim_text: An Objective-C source file shall end in .m
    role: normative
    status: modeled
    span:
      start: 323
      end: 365
logic_claims:
  - CLAIM-AA7C66885A061AB8
  - CLAIM-7EF27325E2CE1902
  - CLAIM-D3B5367E18F80DF4
  - CLAIM-D5BAED30A693179C
  - CLAIM-E60E11BF43F70F9D
id: REQ-tree-sitter-language-set
type: req
---
A tree-sitter plugin language shall be python, go, rust, java, csharp, php, c, cpp, bash, ruby, gdscript, kotlin, swift, dart, lua, scala, elixir, powershell, zig, objc, objcpp, prolog, terraform or hcl. A Python source file shall end in .py or .pyi. A Go source file shall end in .go. A Rust source file shall end in .rs.

## Context

packages/plugin-treesitter/src/catalog.ts is the language catalog REQ-tree-sitter-language-authoring-scaffold adds new languages to. The supported language ids and the extensions of the most used languages are stated here so they are proved against the catalog.

## Source

Maintainer decision, 2026-10-27, approving requirement rewrites and splits that let structural claims be proved: "Please work towards full proof." Restated 2026-10-28: "Can we do more than 7? Kibi doesn't have a UI, so it should be possible to proove more?" An Objective-C source file shall end in .m.