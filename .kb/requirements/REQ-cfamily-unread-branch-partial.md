---
title: 'A C, C++ or C# file with an unread #if branch is partly analyzed'
status: open
firmness: default
required_evidence: tested
semantic_text: 'Kibi must report a C, C++ or C# file as partly analyzed when one of its #if branches parses in no reading.'
rationale: A file reported as complete is taken to have no declaration left unread, so a branch that was never read has to be said.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 46855f658a76cdc846251d064351457be5142da5b9c077c091f05f246710ca15
semantic_inventory:
  - claim_key: CLAIM-B51ECA18522D3BC7
    claim_text: 'Kibi must report a C, C++ or C# file as partly analyzed when one of its #if branches parses in no reading'
    role: normative
    status: modeled
    span:
      start: 0
      end: 105
    subjects:
      - kibi.plugin.cfamily_symbols
logic_claims:
  - CLAIM-B51ECA18522D3BC7
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-27, choosing "Approve this rule" for the statement: "Kibi must report a C, C++ or C# file as partly analyzed when one of its #if branches parses in no reading."'
  approved_by: maintainer
  recorded_at: '2026-12-27T17:42:21.000Z'
id: REQ-cfamily-unread-branch-partial
type: req
---
Kibi must report a C, C++ or C# file as partly analyzed when one of its #if branches parses in no reading.

## Context

A narrower part of REQ-c-family-declarations. A file whose conditionals cut its syntax apart is read several times, once for each way their conditions can come out. A limit on the readings, conditions that cannot be tied and a disabled branch that is no code each have a finding of their own at the conditional.

`.m` files go through the same reading; the statement keeps naming the languages its approval names.