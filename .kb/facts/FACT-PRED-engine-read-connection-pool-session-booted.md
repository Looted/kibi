---
title: The session defines its bounded-read helper at boot, before any read runs
status: active
tags:
  - lane:ontology
  - engine
  - concurrency
claim_key: CLAIM-64E33B3DB2BB5173
claim_text: The session defines its bounded-read helper at boot, before any read runs
text_ref: .kb/requirements/REQ-engine-read-connection-pool.md
fact_kind: predicate
predicate_name: logical_requirement_rule
predicate_args:
  - kibi.engine.read_concurrency
  - session_booted
  - bounded_read_helper_defined_before_reads
polarity: assert
canonical_key: logical_requirement_rule(kibi.engine.read_concurrency,session_booted,bounded_read_helper_defined_before_reads)
predicate_namespace: kibi.requirements
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan; pending maintainer approval
  recorded_at: '2026-12-19T20:01:51.129Z'
id: FACT-PRED-engine-read-connection-pool-session-booted
type: fact
---
