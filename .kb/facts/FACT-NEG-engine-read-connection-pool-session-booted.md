---
title: 'Violation: session booted without bounded read helper defined before reads'
status: active
fact_kind: predicate
predicate_name: logical_requirement_rule
predicate_args:
  - kibi.engine.read_concurrency
  - session_booted
  - bounded_read_helper_defined_before_reads
canonical_key: logical_requirement_rule(kibi.engine.read_concurrency,session_booted,bounded_read_helper_defined_before_reads)
predicate_namespace: kibi.requirements
polarity: deny
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan (concurrent Prolog engine); the governing requirement REQ-engine-read-connection-pool was approved by the maintainer on 2026-12-20.
  approved_by: maintainer
  recorded_at: '2026-12-20T13:04:45.713Z'
id: FACT-NEG-engine-read-connection-pool-session-booted
type: fact
subject_key: kibi.engine.read_concurrency
---
