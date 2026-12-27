---
title: The Prolog process reads a query as a length-prefixed frame that names a connection and an id
status: active
tags:
  - lane:ontology
  - engine
  - concurrency
claim_key: CLAIM-F5766046700AC255
claim_text: The Prolog process reads a query as a length-prefixed frame that names a connection and an id
text_ref: .kb/requirements/REQ-prolog-framed-query-protocol.md
fact_kind: predicate
predicate_name: logical_requirement_rule
predicate_args:
  - kibi.engine.framed_query_protocol
  - query_frame_received
  - goal_run_on_its_connection_thread
polarity: assert
canonical_key: logical_requirement_rule(kibi.engine.framed_query_protocol,query_frame_received,goal_run_on_its_connection_thread)
predicate_namespace: kibi.requirements
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan (concurrent Prolog engine); the governing requirement REQ-prolog-framed-query-protocol was approved by the maintainer on 2026-12-20.
  recorded_at: '2026-12-20T10:48:19.940Z'
id: FACT-PRED-prolog-framed-query-protocol-query-frame-received
type: fact
subject_key: kibi.engine.framed_query_protocol
---
