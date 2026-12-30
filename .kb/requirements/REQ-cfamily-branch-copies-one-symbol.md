---
title: 'One declaration written in several #if branches is one symbol'
status: open
firmness: default
required_evidence: tested
semantic_text: 'In a C, C++ or C# file, Kibi must report declarations of one kind and locator in different branches of one #if as one symbol when no other declaration has that locator, except in a C or C++ file with a ??= that starts a line or a ??/ that ends one.'
rationale: Only one of the branches is compiled, so they are one declaration, and a position in the locator would change when lines move.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 27b421b56d4fc9985b15c8584f4dc793c92c878bf5111bb2139f30cb01fa1b82
semantic_inventory:
  - claim_key: CLAIM-9C6EC40015FC0E94
    claim_text: 'In a C, C++ or C# file, Kibi must report declarations of one kind and locator in different branches of one #if as one symbol when no other declaration has that locator, except in a C or C++ file with a ??= that starts a line or a ??/ that ends one'
    role: exception
    status: modeled
    span:
      start: 0
      end: 247
    subjects:
      - kibi.plugin.cfamily_symbols
logic_claims:
  - CLAIM-9C6EC40015FC0E94
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-27, choosing "Approve this rule" for the statement: "In a C, C++ or C# file, Kibi must report declarations of one kind and locator in different branches of one #if as one symbol when no other declaration has that locator, except in a C or C++ file with a ??= that starts a line or a ??/ that ends one."'
  approved_by: maintainer
  recorded_at: '2026-12-27T17:42:22.000Z'
id: REQ-cfamily-branch-copies-one-symbol
type: req
---
In a C, C++ or C# file, Kibi must report declarations of one kind and locator in different branches of one #if as one symbol when no other declaration has that locator, except in a C or C++ file with a ??= that starts a line or a ??/ that ends one.

## Context

A narrower part of REQ-c-family-declarations. The symbol has a clause range for each branch, so an edit in any of them is judged by the requirement that owns it. Where another declaration of that name stands outside the `#if`, all of them keep a position in their locator. Declarations of different kinds, such as a struct and a class, stay apart. `??=` and `??/` are the trigraphs of `#` and `\`, which could spell a directive or join two lines; such a C or C++ file is read as written.

`.m` files go through the same reading; the statement keeps naming the languages its approval names.