---
title: Onboarding plugin WordPiece tokenizer and SI quantity preprocessing
status: open
semantic_text: The @getkibi/plugin-onboarding WordPiece tokenizer, identifier splitter, and SI quantity parser must produce deterministic offline tokens and canonical physical quantities.
rationale: Keeps @getkibi/plugin-onboarding tokenizer and quantity normalization symbols cleanly scoped under the requirement symbol-fanout threshold.
firmness: default
required_evidence: tested
origin:
  kind: human
  ref: Separate @getkibi/plugin-onboarding package, offered in kb_plan_bootstrap pluginOffers alongside @getkibi/plugin-local-semantic.
  recorded_at: '2026-12-22T11:06:39.776Z'
tags:
  - plugins
  - onboarding
  - bootstrap
  - offline
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 28957c12356431dff16bf1cec4badfa1978974744780190427bfd4bb8c65b7c7
semantic_inventory:
  - claim_key: CLAIM-06F5D5177F87B150
    claim_text: The @getkibi/plugin-onboarding WordPiece tokenizer, identifier splitter, and SI quantity parser must produce deterministic offline tokens and canonical physical quantities
    role: normative
    status: modeled
    span:
      start: 0
      end: 171
logic_claims:
  - CLAIM-06F5D5177F87B150
id: REQ-plugin-onboarding-tokenizer-preprocessing
type: req
---
The @getkibi/plugin-onboarding WordPiece tokenizer, identifier splitter, and SI quantity parser must produce deterministic offline tokens and canonical physical quantities.

## Context

Keeps @getkibi/plugin-onboarding tokenizer and quantity normalization symbols cleanly scoped under the requirement symbol-fanout threshold.

## Source

> Separate @getkibi/plugin-onboarding package, offered in kb_plan_bootstrap pluginOffers alongside @getkibi/plugin-local-semantic.
