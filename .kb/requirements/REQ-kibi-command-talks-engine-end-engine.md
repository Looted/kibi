---
title: A Kibi command that talks to an engine must end with ENGINE_UNRESPONSIVE, naming the engine pid…
status: open
firmness: default
origin:
  kind: agent
  ref: '5 frozen engine on reads: no unbounded wait on a peer that never answers. Do NOT put a short deadline on a long legitimate query; instead check liveness first'
  recorded_at: '2026-12-18T13:14:32.238Z'
rationale: A stopped or wedged engine process made every command that reads through the engine wait without limit.
semantic_text: A Kibi command that talks to an engine must end with ENGINE_UNRESPONSIVE, naming the engine pid and kibi engine stop, when the engine accepts the connection but does not answer the handshake within five seconds, and must put no deadline on a query the engine is running.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 63ae4a404dc550adbf0b26299b6b009fac09d1a566f57627a88f30108d6b4c00
semantic_inventory:
  - claim_key: CLAIM-6AD17FCADB402D23
    claim_text: A Kibi command that talks to an engine must end with ENGINE_UNRESPONSIVE, naming the engine pid
    role: normative
    status: missing
    span:
      start: 0
      end: 95
  - claim_key: CLAIM-2700937519F462D2
    claim_text: kibi engine stop, when the engine accepts the connection but does not answer the handshake within five seconds, and must put no deadline on a query the engine is running
    role: normative
    status: missing
    span:
      start: 100
      end: 269
logic_claims:
  - CLAIM-6AD17FCADB402D23
  - CLAIM-2700937519F462D2
id: REQ-kibi-command-talks-engine-end-engine
type: req
---
A Kibi command that talks to an engine must end with ENGINE_UNRESPONSIVE, naming the engine pid and kibi engine stop, when the engine accepts the connection but does not answer the handshake within five seconds, and must put no deadline on a query the engine is running.

## Context

A stopped or wedged engine process made every command that reads through the engine wait without limit.

## Source

> 5 frozen engine on reads: no unbounded wait on a peer that never answers. Do NOT put a short deadline on a long legitimate query; instead check liveness first
