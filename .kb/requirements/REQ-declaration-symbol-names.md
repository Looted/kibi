---
title: How Kibi counts Elixir clauses and reports names known only at run time
status: open
firmness: firm
semantic_text: Elixir clauses with the same module, name and arity must count as one function. Where Lua or Elixir code declares something whose name is only known at run time, Kibi must report the file as partly analyzed and name the place.
semantic_clauses:
  - Elixir clauses with the same module, name and arity must count as one function
  - Where Lua or Elixir code declares something whose name is only known at run time, Kibi must report the file as partly analyzed and name the place
origin:
  kind: agent
  ref: 'Maintainer approval, 2026-12-25: "Approve the rule". The approved rule covers Lua, Elixir and PowerShell run-time names; this records the Elixir clause sentence and the run-time sentence for the languages implemented, Lua and Elixir.'
  approved_by: maintainer
  recorded_at: '2026-12-25T13:16:34.641Z'
rationale: Each clause of an Elixir function is one definition of the same function, so a link must not split between them, and a name built at run time cannot be listed, so a result that looked whole would hide it.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 7e8f06306ceed24f79f5b7214d9fa6ed4bd8a129b0abc73ba95cef1bdb48e225
semantic_inventory:
  - claim_key: CLAIM-4F31C485D3529311
    claim_text: Elixir clauses with the same module, name and arity must count as one function
    role: normative
    status: modeled
    span:
      start: 0
      end: 78
    subjects:
      - kibi.plugin.declaration_symbols
  - claim_key: CLAIM-80ECCD46C24695C7
    claim_text: Where Lua or Elixir code declares something whose name is only known at run time, Kibi must report the file as partly analyzed and name the place
    role: normative
    status: modeled
    span:
      start: 80
      end: 225
    subjects:
      - kibi.plugin.declaration_symbols
logic_claims:
  - CLAIM-4F31C485D3529311
  - CLAIM-80ECCD46C24695C7
id: REQ-declaration-symbol-names
type: req
---
Elixir clauses with the same module, name and arity must count as one function. Where Lua or Elixir code declares something whose name is only known at run time, Kibi must report the file as partly analyzed and name the place.

## Why

Each clause of an Elixir function is one definition of the same function, so a link must not split between them, and a name built at run time cannot be listed, so a result that looked whole would hide it.

## Source

> Maintainer approval, 2026-12-25: "Approve the rule". The approved rule covers Lua, Elixir and PowerShell run-time names; this records the Elixir clause sentence and the run-time sentence for the languages implemented, Lua and Elixir.
