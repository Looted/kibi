---
title: The Prolog process answers queries over a length-prefixed frame protocol
status: open
priority: should
tags:
  - prolog
  - engine
  - protocol
required_evidence: tested
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan (concurrent Prolog engine); pending maintainer approval
  recorded_at: '2026-12-19T19:16:36.347Z'
semantic_text: The Prolog process reads a query as a length-prefixed frame that names a connection and an id. It answers with one frame whose segments hold the query's diagnostics and its variable bindings. The frame header carries the success or failure status. A frame larger than the output bound ends the session with the output-overflow error.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 0c78279f9417334d9606e626f845475c67e87a6a8ac990777cb09ee66dd0a4de
semantic_inventory:
  - claim_key: CLAIM-F5766046700AC255
    claim_text: The Prolog process reads a query as a length-prefixed frame that names a connection and an id
    role: descriptive
    status: modeled
    span:
      start: 0
      end: 93
    subjects:
      - kibi.engine.framed_query_protocol
  - claim_key: CLAIM-06D2240C1A6DF3C3
    claim_text: It answers with one frame whose segments hold the query's diagnostics and its variable bindings
    role: descriptive
    status: modeled
    span:
      start: 95
      end: 190
    subjects:
      - kibi.engine.framed_query_protocol
  - claim_key: CLAIM-96FC57E2DA1B5E20
    claim_text: The frame header carries the success or failure status
    role: descriptive
    status: modeled
    span:
      start: 192
      end: 246
    subjects:
      - kibi.engine.framed_query_protocol
  - claim_key: CLAIM-D45AD46A81ACDC70
    claim_text: A frame larger than the output bound ends the session with the output-overflow error
    role: descriptive
    status: modeled
    span:
      start: 248
      end: 332
    subjects:
      - kibi.engine.framed_query_protocol
logic_claims:
  - CLAIM-F5766046700AC255
  - CLAIM-06D2240C1A6DF3C3
  - CLAIM-96FC57E2DA1B5E20
  - CLAIM-D45AD46A81ACDC70
id: REQ-prolog-framed-query-protocol
type: req
rationale: Part of the concurrent Prolog engine step of the kibi check speed plan, approved by the maintainer as a plan; this requirement itself awaits approval. The framed protocol replaces scraping the SWI toplevel so several connections can be served at once.
---
The Prolog process reads a query as a length-prefixed frame that names a connection and an id. It answers with one frame whose segments hold the query's diagnostics and its variable bindings. The frame header carries the success or failure status. A frame larger than the output bound ends the session with the output-overflow error.

## Context

Part of the concurrent Prolog engine step of the kibi check speed plan, approved by the maintainer as a plan; this requirement itself awaits approval. The framed protocol replaces scraping the SWI toplevel so several connections can be served at once.

## Source

> Phase 3 of the kibi check speed plan (concurrent Prolog engine); pending maintainer approval
