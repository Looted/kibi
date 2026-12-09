---
title: Read and search hooks show requirements of symbols the code in view calls
status: open
priority: should
firmness: default
required_evidence: tested
tags:
  - hooks
  - read-rows
semantic_text: A read or search hook must also show a current requirement implemented by a symbol that the lines in view call or reference without defining, after the requirements of the symbols defined in view and within the same per-event and per-session budgets, naming the symbol it reaches through.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 14da9f8f9673e7efbb18a601a8113cfca012257b783df07051fd010971a38ae9
semantic_inventory:
  - claim_key: CLAIM-0D71017B805A140D
    claim_text: A read or search hook must also show a current requirement implemented by a symbol that the lines in view call or reference without defining, after the requirements of the symbols defined in view and within the same per-event and per-session budgets, naming the symbol it reaches through
    role: normative
    status: modeled
    span:
      start: 0
      end: 287
    subjects:
      - kibi.host.read_rows
logic_claims:
  - CLAIM-0D71017B805A140D
origin:
  kind: agent
  recorded_at: '2026-12-09T22:36:46.703Z'
rationale: The hook named requirements only for symbols defined in the lines in view, so a handler that called a function a requirement was linked to showed nothing about it, and the rule never reached the reader of the calling code.
id: REQ-hook-read-called-symbol-rows
type: req
---
A read or search hook must also show a current requirement implemented by a symbol that the lines in view call or reference without defining, after the requirements of the symbols defined in view and within the same per-event and per-session budgets, naming the symbol it reaches through.

## Context

The hook named requirements only for symbols defined in the lines in view, so a handler that called a function a requirement was linked to showed nothing about it, and the rule never reached the reader of the calling code.
