---
title: Kibi's install must not carry the ONNX runtime; the search rerank plugin downloads it on first use, like its model
status: open
firmness: firm
origin:
  kind: human
  ref: Download it on first use
  recorded_at: '2026-12-30T18:06:16.142Z'
rationale: Most installs would otherwise carry about 294 MB of runtime they may never use; a first-use fetch matches how the model arrives and falls back to the current ranking.
semantic_text: Kibi's install must not carry the ONNX runtime; the search rerank plugin downloads it on first use, like its model.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: fed7ee9f64fa772fc83c556f896b4f21e7be60d9ca9d9c8c46a47b0a512c598a
semantic_inventory:
  - claim_key: CLAIM-E80DF00A4E8F31FA
    claim_text: Kibi's install must not carry the ONNX runtime
    role: normative
    status: modeled
    span:
      start: 0
      end: 46
    subjects:
      - kibi.search_rerank.onnx_runtime
  - claim_key: CLAIM-1FB0F0684B113F7D
    claim_text: the search rerank plugin downloads it on first use, like its model
    role: descriptive
    status: modeled
    span:
      start: 48
      end: 114
    subjects:
      - kibi.search_rerank.onnx_runtime
logic_claims:
  - CLAIM-E80DF00A4E8F31FA
  - CLAIM-1FB0F0684B113F7D
id: REQ-kibi-s-install-not-carry-onnx
type: req
required_evidence: tested
---
Kibi's install must not carry the ONNX runtime; the search rerank plugin downloads it on first use, like its model.

## Context

Most installs would otherwise carry about 294 MB of runtime they may never use; a first-use fetch matches how the model arrives and falls back to the current ranking.

## Source

> Download it on first use
