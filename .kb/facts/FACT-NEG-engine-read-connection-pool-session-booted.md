---
title: 'Violation: session booted without bounded read helper defined before reads'
status: active
fact_kind: predicate
predicate_name: logical_requirement_rule
predicate_args:
  - kibi.engine.read_concurrency
  - session_booted
  - bounded_read_helper_defined_before_reads
predicate_namespace: kibi.requirements
polarity: deny
canonical_key: logical_requirement_rule(kibi.engine.read_concurrency,session_booted,bounded_read_helper_defined_before_reads)
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan; pending maintainer approval
  recorded_at: '2026-12-19T20:01:59.482Z'
id: FACT-NEG-engine-read-connection-pool-session-booted
type: fact
---
