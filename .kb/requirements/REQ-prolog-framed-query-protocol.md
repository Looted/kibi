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
semantic_text: The Prolog process reads each query as a length-prefixed frame that names a connection and an id. It answers with one frame whose segments hold the query's diagnostics and its variable bindings. The frame header carries the success or failure status. A frame larger than the output bound ends the session with the output-overflow error.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: c45422aa9685ada314cf807df35c1e842a7447d851a9921c2b7b2f79271498e4
semantic_inventory:
  - claim_key: CLAIM-251CDFD7C565997F
    claim_text: The Prolog process reads each query as a length-prefixed frame that names a connection and an id
    role: descriptive
    status: missing
    span:
      start: 0
      end: 96
    subjects:
      - kibi.engine.framed_query_protocol
  - claim_key: CLAIM-06D2240C1A6DF3C3
    claim_text: It answers with one frame whose segments hold the query's diagnostics and its variable bindings
    role: descriptive
    status: missing
    span:
      start: 98
      end: 193
    subjects:
      - kibi.engine.framed_query_protocol
  - claim_key: CLAIM-96FC57E2DA1B5E20
    claim_text: The frame header carries the success or failure status
    role: descriptive
    status: missing
    span:
      start: 195
      end: 249
    subjects:
      - kibi.engine.framed_query_protocol
  - claim_key: CLAIM-D45AD46A81ACDC70
    claim_text: A frame larger than the output bound ends the session with the output-overflow error
    role: descriptive
    status: missing
    span:
      start: 251
      end: 335
    subjects:
      - kibi.engine.framed_query_protocol
logic_claims:
  - CLAIM-251CDFD7C565997F
  - CLAIM-06D2240C1A6DF3C3
  - CLAIM-96FC57E2DA1B5E20
  - CLAIM-D45AD46A81ACDC70
id: REQ-prolog-framed-query-protocol
type: req
rationale: Part of the concurrent Prolog engine step of the kibi check speed plan, approved by the maintainer as a plan; this requirement itself awaits approval. The framed protocol replaces scraping the SWI toplevel so several connections can be served at once.
---
The Prolog process reads each query as a length-prefixed frame that names a connection and an id. It answers with one frame whose segments hold the query's diagnostics and its variable bindings. The frame header carries the success or failure status. A frame larger than the output bound ends the session with the output-overflow error.

## Context

Part of the concurrent Prolog engine step of the kibi check speed plan, approved by the maintainer as a plan; this requirement itself awaits approval. The framed protocol replaces scraping the SWI toplevel so several connections can be served at once.

## Source

> Phase 3 of the kibi check speed plan (concurrent Prolog engine); pending maintainer approval
