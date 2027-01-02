---
title: A Kibi command must end with ENGINE_UNRESPONSIVE, naming the engine pid and kibi engine stop, when the engine it connected to does not answer the handshake within five seconds
status: open
firmness: default
origin:
  kind: agent
  approved_by: maintainer
  ref: A frozen engine made read commands wait without limit, 2026-12-18; maintainer approved the statement as written
  recorded_at: '2026-12-18T14:01:20.129Z'
rationale: A stopped or wedged engine process made every command that reads through the engine wait without limit; a query a live engine is running has no deadline.
semantic_text: A Kibi command must end with ENGINE_UNRESPONSIVE, naming the engine pid and kibi engine stop, when the engine it connected to does not answer the handshake within five seconds.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: ca839f3ef9de2b4c2fea2413a72ce0a3538bc109ef713b1edb490fcb08570f77
semantic_inventory:
  - claim_key: CLAIM-FD4ED6CE1A3E2621
    claim_text: A Kibi command must end with ENGINE_UNRESPONSIVE, naming the engine pid and kibi engine stop, when the engine it connected to does not answer the handshake within five seconds
    role: normative
    status: modeled
    span:
      start: 0
      end: 175
    subjects:
      - kibi.engine.unresponsive
logic_claims:
  - CLAIM-FD4ED6CE1A3E2621
id: REQ-kibi-command-talks-engine-end-engine
type: req
required_evidence: tested
---
A Kibi command must end with ENGINE_UNRESPONSIVE, naming the engine pid and kibi engine stop, when the engine it connected to does not answer the handshake within five seconds.

## Context

A stopped or wedged engine process made every command that reads through the engine wait without limit; a query a live engine is running has no deadline.

## Source

> A frozen engine made read commands wait without limit, 2026-12-18; maintainer approved the statement as written
