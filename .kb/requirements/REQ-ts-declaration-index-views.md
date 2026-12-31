---
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 70aa628730a7f11d78f204297befeb73a68f579a5d7d9905564fa055ca5babf9
logic_claims:
  - CLAIM-672C684D5A62BFB6
  - CLAIM-EC8A866100DE578C
title: The TypeScript declaration index keeps unexported declarations internal and resolves a title to an exported one first
status: open
priority: should
tags:
  - symbols
  - typescript
  - traceability
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-29, choosing "Approve both rules" for the statement: "The builtin TypeScript declaration index must list unexported top-level declarations, non-private members of unexported classes and uniquely named nested helpers only as internal. A title lookup in the builtin TypeScript declaration index must prefer an exported declaration over an unexported declaration of the same name."'
  approved_by: maintainer
  recorded_at: '2026-12-29T12:55:28.126Z'
firmness: default
semantic_text: The builtin TypeScript declaration index must list unexported top-level declarations, non-private members of unexported classes and uniquely named nested helpers only as internal. A title lookup in the builtin TypeScript declaration index must prefer an exported declaration over an unexported declaration of the same name.
semantic_clauses:
  - The builtin TypeScript declaration index must list unexported top-level declarations, non-private members of unexported classes and uniquely named nested helpers only as internal
  - A title lookup in the builtin TypeScript declaration index must prefer an exported declaration over an unexported declaration of the same name
semantic_inventory:
  - claim_key: CLAIM-672C684D5A62BFB6
    claim_text: The builtin TypeScript declaration index must list unexported top-level declarations, non-private members of unexported classes and uniquely named nested helpers only as internal
    role: normative
    status: modeled
    span:
      start: 0
      end: 178
  - claim_key: CLAIM-EC8A866100DE578C
    claim_text: A title lookup in the builtin TypeScript declaration index must prefer an exported declaration over an unexported declaration of the same name
    role: normative
    status: modeled
    span:
      start: 180
      end: 322
rationale: Read from the code of the two-view TypeScript declaration index, which lets links name declarations a file does not export. Reason not stated.
id: REQ-ts-declaration-index-views
type: req
required_evidence: tested
---
The builtin TypeScript declaration index must list unexported top-level declarations, non-private members of unexported classes and uniquely named nested helpers only as internal. A title lookup in the builtin TypeScript declaration index must prefer an exported declaration over an unexported declaration of the same name.

## Context

Read from the code of the two-view TypeScript declaration index, which lets links name declarations a file does not export. Reason not stated.
