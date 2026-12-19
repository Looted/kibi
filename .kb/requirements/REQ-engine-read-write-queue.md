---
title: Engine reads share the Prolog process while a write runs alone
status: open
priority: should
tags:
  - engine
  - concurrency
  - prolog
required_evidence: tested
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan (concurrent Prolog engine); pending maintainer approval
  recorded_at: '2026-12-19T19:16:48.811Z'
semantic_text: The engine queue runs a read beside other reads, up to the number of read connections. It runs a write after the reads queued before it, with nothing else running. Tasks queued after a write start when it ends. Tasks start in the order they were queued.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 8f83ec016b9f63b055c7be759f1719012c1d6813248b5fb6e3e44aafbe55e873
semantic_inventory:
  - claim_key: CLAIM-123EBA4B9137E4D0
    claim_text: The engine queue runs a read beside other reads, up to the number of read connections
    role: descriptive
    status: missing
    span:
      start: 0
      end: 85
    subjects:
      - kibi.engine.read_write_queue
  - claim_key: CLAIM-BB42862FF540025D
    claim_text: It runs a write after the reads queued before it, with nothing else running
    role: normative
    status: missing
    span:
      start: 87
      end: 162
    subjects:
      - kibi.engine.read_write_queue
  - claim_key: CLAIM-F4564C017EB5948B
    claim_text: Tasks queued after a write start when it ends
    role: normative
    status: missing
    span:
      start: 164
      end: 209
    subjects:
      - kibi.engine.read_write_queue
  - claim_key: CLAIM-A11EE0EB9F6BE30A
    claim_text: Tasks start in the order they were queued
    role: descriptive
    status: missing
    span:
      start: 211
      end: 252
    subjects:
      - kibi.engine.read_write_queue
logic_claims:
  - CLAIM-123EBA4B9137E4D0
  - CLAIM-BB42862FF540025D
  - CLAIM-F4564C017EB5948B
  - CLAIM-A11EE0EB9F6BE30A
id: REQ-engine-read-write-queue
type: req
rationale: Part of the concurrent Prolog engine step of the kibi check speed plan, approved by the maintainer as a plan; this requirement itself awaits approval. The framed protocol replaces scraping the SWI toplevel so several connections can be served at once.
---
The engine queue runs a read beside other reads, up to the number of read connections. It runs a write after the reads queued before it, with nothing else running. Tasks queued after a write start when it ends. Tasks start in the order they were queued.

## Context

Part of the concurrent Prolog engine step of the kibi check speed plan, approved by the maintainer as a plan; this requirement itself awaits approval. The framed protocol replaces scraping the SWI toplevel so several connections can be served at once.

## Source

> Phase 3 of the kibi check speed plan (concurrent Prolog engine); pending maintainer approval
