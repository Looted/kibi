---
title: Read and search hooks show requirements of symbols the code in view calls
status: open
priority: should
firmness: default
required_evidence: tested
tags:
  - hooks
  - read-rows
semantic_text: A read or search hook must also show a current requirement implemented by a symbol that the lines in view call, or by a setting they read, without defining it, within the same per-event row and character limits as the rows of the symbols defined in view, naming the symbol or setting it reaches through.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 5144dd1f4b1eb8771114a6a289c5a0f0488e45ba32555d165ed9bf1e2456878e
semantic_inventory:
  - claim_key: CLAIM-58582C742CD04D89
    claim_text: A read or search hook must also show a current requirement implemented by a symbol that the lines in view call, or by a setting they read, without defining it, within the same per-event row and character limits as the rows of the symbols defined in view, naming the symbol or setting it reaches through
    role: normative
    status: modeled
    span:
      start: 0
      end: 302
    subjects:
      - kibi.host.read_rows
logic_claims:
  - CLAIM-58582C742CD04D89
origin:
  kind: agent
  recorded_at: '2026-12-09T23:00:42.646Z'
  ref: 'Statement approved as written on 2026-12-10: "Approve all as written".'
  approved_by: maintainer
rationale: The hook named requirements only for symbols defined in the lines in view, so a handler that called a function a requirement was linked to showed nothing about it, and the rule never reached the reader of the calling code.
id: REQ-hook-read-called-symbol-rows
type: req
---
A read or search hook must also show a current requirement implemented by a symbol that the lines in view call, or by a setting they read, without defining it, within the same per-event row and character limits as the rows of the symbols defined in view, naming the symbol or setting it reaches through.

## Context

The hook named requirements only for symbols defined in the lines in view, so a handler that called a function a requirement was linked to showed nothing about it, and the rule never reached the reader of the calling code.
