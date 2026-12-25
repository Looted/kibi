---
title: How Kibi counts Elixir clauses and reports names known only at run time
status: open
firmness: firm
semantic_text: Elixir clauses with the same module, name and arity must count as one function. Where Lua, Elixir or PowerShell code declares something whose name is only known at run time, Kibi must report the file as partly analyzed and name the place.
semantic_clauses:
  - Elixir clauses with the same module, name and arity must count as one function
  - Where Lua, Elixir or PowerShell code declares something whose name is only known at run time, Kibi must report the file as partly analyzed and name the place
origin:
  kind: agent
  ref: 'Maintainer approval, 2026-12-25: "Approve the rule"; this records its Elixir clause sentence and its run-time name sentence, which covers Lua, Elixir and PowerShell.'
  approved_by: maintainer
  recorded_at: '2026-12-25T14:27:21.145Z'
rationale: Each clause of an Elixir function is one definition of the same function, so a link must not split between them, and a name built at run time cannot be listed, so a result that looked whole would hide it.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: afb410e109d40cb235845bc3e597a8117db959ea7861277280d5c0cc662d2967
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
  - claim_key: CLAIM-82F1AFD313B612AD
    claim_text: Where Lua, Elixir or PowerShell code declares something whose name is only known at run time, Kibi must report the file as partly analyzed and name the place
    role: normative
    status: modeled
    span:
      start: 80
      end: 237
    subjects:
      - kibi.plugin.declaration_symbols
logic_claims:
  - CLAIM-4F31C485D3529311
  - CLAIM-82F1AFD313B612AD
id: REQ-declaration-symbol-names
type: req
---
Elixir clauses with the same module, name and arity must count as one function. Where Lua, Elixir or PowerShell code declares something whose name is only known at run time, Kibi must report the file as partly analyzed and name the place.

## Why

Each clause of an Elixir function is one definition of the same function, so a link must not split between them, and a name built at run time cannot be listed, so a result that looked whole would hide it.

## Source

> Maintainer approval, 2026-12-25: "Approve the rule"; this records its Elixir clause sentence and its run-time name sentence, which covers Lua, Elixir and PowerShell.
