---
title: Only goals known to read the store run beside other reads
status: open
priority: should
tags:
  - engine
  - concurrency
  - safety
required_evidence: tested
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan (concurrent Prolog engine); pending maintainer approval
  recorded_at: '2026-12-19T19:16:52.564Z'
semantic_text: The engine runs a typed read request beside other reads. It runs a query goal beside other reads when every predicate the goal calls is known to read the store, and alone otherwise. Every other request runs alone.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 15fce651c7b0f2e6dfe5544d7561eeffdd9956575a8fddbd9ffac3ba85560087
semantic_inventory:
  - claim_key: CLAIM-C128D4F79B81656A
    claim_text: The engine runs a typed read request beside other reads
    role: descriptive
    status: missing
    span:
      start: 0
      end: 55
    subjects:
      - kibi.engine.read_classification
  - claim_key: CLAIM-E6E56992C648ED15
    claim_text: It runs a query goal beside other reads when every predicate the goal calls is known to read the store, and alone otherwise
    role: normative
    status: missing
    span:
      start: 57
      end: 180
    subjects:
      - kibi.engine.read_classification
  - claim_key: CLAIM-E1A539F3F8B01099
    claim_text: Every other request runs alone
    role: descriptive
    status: missing
    span:
      start: 182
      end: 212
    subjects:
      - kibi.engine.read_classification
logic_claims:
  - CLAIM-C128D4F79B81656A
  - CLAIM-E6E56992C648ED15
  - CLAIM-E1A539F3F8B01099
id: REQ-engine-read-goal-classification
type: req
rationale: Part of the concurrent Prolog engine step of the kibi check speed plan, approved by the maintainer as a plan; this requirement itself awaits approval. The framed protocol replaces scraping the SWI toplevel so several connections can be served at once.
---
The engine runs a typed read request beside other reads. It runs a query goal beside other reads when every predicate the goal calls is known to read the store, and alone otherwise. Every other request runs alone.

## Context

Part of the concurrent Prolog engine step of the kibi check speed plan, approved by the maintainer as a plan; this requirement itself awaits approval. The framed protocol replaces scraping the SWI toplevel so several connections can be served at once.

## Source

> Phase 3 of the kibi check speed plan (concurrent Prolog engine); pending maintainer approval
