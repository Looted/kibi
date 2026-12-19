---
title: The engine answers reads on a pool of Prolog connections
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
  recorded_at: '2026-12-19T19:16:55.938Z'
semantic_text: The engine answers reads on a pool of Prolog connections, four by default and fewer on a machine with fewer cores. The environment sets the pool size, and zero runs every request alone. The session defines its bounded-read helper at boot, before any read runs.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 93153565983ea86864cf982726913f9f0703e3e6a16690fdebdb394c5e62dee1
semantic_inventory:
  - claim_key: CLAIM-48DA412D8896D885
    claim_text: The engine answers reads on a pool of Prolog connections, four by default and fewer on a machine with fewer cores
    role: descriptive
    status: missing
    span:
      start: 0
      end: 113
    subjects:
      - kibi.engine.read_concurrency
  - claim_key: CLAIM-58ADD5CB6BF04E3B
    claim_text: The environment sets the pool size, and zero runs every request alone
    role: descriptive
    status: missing
    span:
      start: 115
      end: 184
    subjects:
      - kibi.engine.read_concurrency
  - claim_key: CLAIM-64E33B3DB2BB5173
    claim_text: The session defines its bounded-read helper at boot, before any read runs
    role: normative
    status: missing
    span:
      start: 186
      end: 259
    subjects:
      - kibi.engine.read_concurrency
logic_claims:
  - CLAIM-48DA412D8896D885
  - CLAIM-58ADD5CB6BF04E3B
  - CLAIM-64E33B3DB2BB5173
id: REQ-engine-read-connection-pool
type: req
rationale: Part of the concurrent Prolog engine step of the kibi check speed plan, approved by the maintainer as a plan; this requirement itself awaits approval. The framed protocol replaces scraping the SWI toplevel so several connections can be served at once.
---
The engine answers reads on a pool of Prolog connections, four by default and fewer on a machine with fewer cores. The environment sets the pool size, and zero runs every request alone. The session defines its bounded-read helper at boot, before any read runs.

## Context

Part of the concurrent Prolog engine step of the kibi check speed plan, approved by the maintainer as a plan; this requirement itself awaits approval. The framed protocol replaces scraping the SWI toplevel so several connections can be served at once.

## Source

> Phase 3 of the kibi check speed plan (concurrent Prolog engine); pending maintainer approval
