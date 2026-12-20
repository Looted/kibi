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
semantic_text: The engine runs a typed read request beside other reads. It runs a query goal beside other reads when the predicates the goal calls are known to read the store, and alone otherwise. Any other request runs alone.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 8255016ad4a56be8c41c339f7c2f9f549dc26e0bc4b6838072027339effd3517
semantic_inventory:
  - claim_key: CLAIM-C128D4F79B81656A
    claim_text: The engine runs a typed read request beside other reads
    role: descriptive
    status: modeled
    span:
      start: 0
      end: 55
    subjects:
      - kibi.engine.read_classification
  - claim_key: CLAIM-B5CA309A3B816D95
    claim_text: It runs a query goal beside other reads when the predicates the goal calls are known to read the store, and alone otherwise
    role: normative
    status: modeled
    span:
      start: 57
      end: 180
    subjects:
      - kibi.engine.read_classification
  - claim_key: CLAIM-971DCD4ABADEE7E2
    claim_text: Any other request runs alone
    role: descriptive
    status: modeled
    span:
      start: 182
      end: 210
    subjects:
      - kibi.engine.read_classification
logic_claims:
  - CLAIM-C128D4F79B81656A
  - CLAIM-B5CA309A3B816D95
  - CLAIM-971DCD4ABADEE7E2
id: REQ-engine-read-goal-classification
type: req
rationale: Part of the concurrent Prolog engine step of the kibi check speed plan, approved by the maintainer as a plan; this requirement itself awaits approval. The framed protocol replaces scraping the SWI toplevel so several connections can be served at once.
---
The engine runs a typed read request beside other reads. It runs a query goal beside other reads when the predicates the goal calls are known to read the store, and alone otherwise. Any other request runs alone.

## Context

Part of the concurrent Prolog engine step of the kibi check speed plan, approved by the maintainer as a plan; this requirement itself awaits approval. The framed protocol replaces scraping the SWI toplevel so several connections can be served at once.

## Source

> Phase 3 of the kibi check speed plan (concurrent Prolog engine); pending maintainer approval
