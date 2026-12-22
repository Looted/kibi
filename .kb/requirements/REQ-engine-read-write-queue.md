---
title: Engine reads share the Prolog process while a write runs alone
status: open
priority: should
tags:
  - engine
  - concurrency
  - prolog
required_evidence: tested
semantic_text: The engine queue runs a read beside other reads, up to the number of read connections. It runs a write after the reads queued before it, with nothing else running. Tasks queued after a write start when it ends. Tasks start in the order they were queued.
rationale: Part of the concurrent Prolog engine step of the kibi check speed plan, approved by the maintainer as a plan and as worded on 2026-12-20. The framed protocol replaces scraping the SWI toplevel so several connections can be served at once.
origin:
  kind: agent
  ref: 'Phase 3 of the kibi check speed plan (concurrent Prolog engine). Maintainer decision, 2026-12-20, approving the requirement as worded: "REQ-prolog-framed-query-protocol, REQ-engine-read-write-queue, REQ-engine-read-goal-classification, REQ-engine-read-connection-pool".'
  approved_by: maintainer
  recorded_at: '2026-12-20T13:02:52.721Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 8f83ec016b9f63b055c7be759f1719012c1d6813248b5fb6e3e44aafbe55e873
semantic_inventory:
  - claim_key: CLAIM-123EBA4B9137E4D0
    claim_text: The engine queue runs a read beside other reads, up to the number of read connections
    role: descriptive
    status: modeled
    span:
      start: 0
      end: 85
  - claim_key: CLAIM-BB42862FF540025D
    claim_text: It runs a write after the reads queued before it, with nothing else running
    role: normative
    status: modeled
    span:
      start: 87
      end: 162
  - claim_key: CLAIM-F4564C017EB5948B
    claim_text: Tasks queued after a write start when it ends
    role: normative
    status: modeled
    span:
      start: 164
      end: 209
  - claim_key: CLAIM-A11EE0EB9F6BE30A
    claim_text: Tasks start in the order they were queued
    role: descriptive
    status: modeled
    span:
      start: 211
      end: 252
logic_claims:
  - CLAIM-123EBA4B9137E4D0
  - CLAIM-BB42862FF540025D
  - CLAIM-F4564C017EB5948B
  - CLAIM-A11EE0EB9F6BE30A
id: REQ-engine-read-write-queue
type: req
---
The engine queue runs a read beside other reads, up to the number of read connections. It runs a write after the reads queued before it, with nothing else running. Tasks queued after a write start when it ends. Tasks start in the order they were queued.

## Context

Part of the concurrent Prolog engine step of the kibi check speed plan, approved by the maintainer as a plan and as worded on 2026-12-20. The framed protocol replaces scraping the SWI toplevel so several connections can be served at once.

## Source

> Phase 3 of the kibi check speed plan (concurrent Prolog engine); approved by the maintainer 2026-12-20
