---
title: Local semantic plugin tokenizer and structural feature extraction
status: open
firmness: default
origin:
  kind: human
  ref: Approved the requirements.
  recorded_at: '2026-12-21T23:06:14.289Z'
semantic_text: The @getkibi/plugin-local-semantic WordPiece tokenizer and structural feature extractors must produce deterministic offline features matching Python parity.
tags:
  - plugins
  - local-semantic
  - offline
rationale: Keeps tokenizer and structural feature extraction symbols cleanly scoped under the symbol-fanout threshold for @getkibi/plugin-local-semantic.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 3c12c6dae6afb221988cfcd9592d6eaed978f004ff3eb462604757d21988206c
semantic_inventory:
  - claim_key: CLAIM-C5F6F0001497F4C8
    claim_text: The @getkibi/plugin-local-semantic WordPiece tokenizer and structural feature extractors must produce deterministic offline features matching Python parity
    role: normative
    status: modeled
    span:
      start: 0
      end: 155
    subjects:
      - kibi.plugin.local_semantic
logic_claims:
  - CLAIM-C5F6F0001497F4C8
id: REQ-local-semantic-feature-extraction
type: req
required_evidence: tested
---
The @getkibi/plugin-local-semantic WordPiece tokenizer and structural feature extractors must produce deterministic offline features matching Python parity.

## Context

Keeps tokenizer and structural feature extraction symbols cleanly scoped under the symbol-fanout threshold for @getkibi/plugin-local-semantic.

## Source

> Approved the requirements.
