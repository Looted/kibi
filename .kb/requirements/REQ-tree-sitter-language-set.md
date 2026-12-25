---
title: Tree-sitter plugin languages and extensions
status: open
priority: must
firmness: firm
semantic_text: A tree-sitter plugin language shall be python, go, rust, java, csharp, php, c, cpp, bash, ruby, gdscript, kotlin, swift, dart, scala, prolog, terraform or hcl. A Python source file shall end in .py or .pyi. A Go source file shall end in .go. A Rust source file shall end in .rs.
semantic_clauses:
  - A tree-sitter plugin language shall be python, go, rust, java, csharp, php, c, cpp, bash, ruby, gdscript, kotlin, swift, dart, scala, prolog, terraform or hcl.
  - A Python source file shall end in .py or .pyi.
  - A Go source file shall end in .go.
  - A Rust source file shall end in .rs.
tags:
  - proof
origin:
  kind: agent
  ref: 'Languages added 2026-12-25: "Can we add gdscript support to kibi? Also any popular languages we don''t support yet?", then, asked about the missing ones, "Yes, all we can support confidently." Kotlin and Swift recorded with their readers.'
  approved_by: maintainer
  recorded_at: '2026-12-25T10:21:22.847Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 69db78603557bc09fdc0f6463d0de89df8b263d66221ccfb9a30475320d9781b
semantic_inventory:
  - claim_key: CLAIM-BF486221C4D28A35
    claim_text: A tree-sitter plugin language shall be python, go, rust, java, csharp, php, c, cpp, bash, ruby, gdscript, kotlin, swift, dart, scala, prolog, terraform or hcl
    role: normative
    status: modeled
    span:
      start: 0
      end: 158
  - claim_key: CLAIM-7EF27325E2CE1902
    claim_text: A Python source file shall end in .py or .pyi
    role: normative
    status: modeled
    span:
      start: 160
      end: 205
  - claim_key: CLAIM-D3B5367E18F80DF4
    claim_text: A Go source file shall end in .go
    role: normative
    status: modeled
    span:
      start: 207
      end: 240
  - claim_key: CLAIM-D5BAED30A693179C
    claim_text: A Rust source file shall end in .rs
    role: normative
    status: modeled
    span:
      start: 242
      end: 277
logic_claims:
  - CLAIM-BF486221C4D28A35
  - CLAIM-7EF27325E2CE1902
  - CLAIM-D3B5367E18F80DF4
  - CLAIM-D5BAED30A693179C
id: REQ-tree-sitter-language-set
type: req
---
A tree-sitter plugin language shall be python, go, rust, java, csharp, php, c, cpp, bash, ruby, gdscript, kotlin, swift, dart, scala, prolog, terraform or hcl. A Python source file shall end in .py or .pyi. A Go source file shall end in .go. A Rust source file shall end in .rs.

## Context

packages/plugin-treesitter/src/catalog.ts is the language catalog REQ-tree-sitter-language-authoring-scaffold adds new languages to. The supported language ids and the extensions of the most used languages are stated here so they are proved against the catalog.

## Source

Maintainer decision, 2026-10-27, approving requirement rewrites and splits that let structural claims be proved: "Please work towards full proof." Restated 2026-10-28: "Can we do more than 7? Kibi doesn't have a UI, so it should be possible to proove more?"
