---
title: The search rerank plugin must unpack the ONNX runtime only from tarballs whose sha512 matches the…
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-30T18:14:02.610Z'
rationale: The runtime is native code that runs inside the user's process, so it must be exactly the release that was reviewed.
semantic_text: The search rerank plugin must unpack the ONNX runtime only from tarballs whose sha512 matches the pinned one.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 4b768c2f154088861ba9047785858c90fa2ffec2a40f42a5c18322ab612d126d
semantic_inventory:
  - claim_key: CLAIM-AC318D57E0C08469
    claim_text: The search rerank plugin must unpack the ONNX runtime only from tarballs whose sha512 matches the pinned one
    role: normative
    status: modeled
    span:
      start: 0
      end: 108
    subjects:
      - kibi.search_rerank.onnx_runtime
logic_claims:
  - CLAIM-AC318D57E0C08469
id: REQ-search-rerank-plugin-unpack-onnx-runtime
type: req
---
The search rerank plugin must unpack the ONNX runtime only from tarballs whose sha512 matches the pinned one.

## Context

The runtime is native code that runs inside the user's process, so it must be exactly the release that was reviewed.
