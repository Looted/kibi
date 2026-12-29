---
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 048b22fc956a673c9f331490abc5e34f03dcfb5bb87fdb223f74d72ccc8db76a
logic_claims:
  - CLAIM-C0A30D044F7B3298
title: Nested functions do not make a link on their enclosing function coarse
status: open
priority: should
tags:
  - symbols
  - typescript
  - traceability
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-29, choosing "Approve both rules" for the statement: "The symbol granularity check must not count a nested function or callable variable of a declared symbol as a narrower symbol of it."'
  approved_by: maintainer
  recorded_at: '2026-12-29T12:56:02.207Z'
firmness: default
semantic_text: The symbol granularity check must not count a nested function or callable variable of a declared symbol as a narrower symbol of it.
semantic_clauses:
  - The symbol granularity check must not count a nested function or callable variable of a declared symbol as a narrower symbol of it
semantic_inventory:
  - claim_key: CLAIM-C0A30D044F7B3298
    claim_text: The symbol granularity check must not count a nested function or callable variable of a declared symbol as a narrower symbol of it
    role: normative
    status: modeled
    span:
      start: 0
      end: 130
rationale: Read from the code of the two-view TypeScript declaration index, which lets links name declarations a file does not export. Reason not stated.
id: REQ-granularity-nested-function-not-narrower
type: req
required_evidence: tested
---
The symbol granularity check must not count a nested function or callable variable of a declared symbol as a narrower symbol of it.

## Context

Read from the code of the two-view TypeScript declaration index, which lets links name declarations a file does not export. Reason not stated.
