---
title: 'Violation: query answered without one frame with diagnostics and bindings'
status: active
fact_kind: predicate
predicate_name: logical_requirement_rule
predicate_args:
  - kibi.engine.framed_query_protocol
  - query_answered
  - one_frame_with_diagnostics_and_bindings
predicate_namespace: kibi.requirements
polarity: deny
canonical_key: logical_requirement_rule(kibi.engine.framed_query_protocol,query_answered,one_frame_with_diagnostics_and_bindings)
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan (concurrent Prolog engine); the governing requirement REQ-prolog-framed-query-protocol was approved by the maintainer on 2026-12-20.
  recorded_at: '2026-12-20T10:48:30.245Z'
id: FACT-NEG-prolog-framed-query-protocol-query-answered
type: fact
subject_key: kibi.engine.framed_query_protocol
---
