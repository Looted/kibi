---
title: A live concurrent writer is reported as needing operator recovery instead of waited for
status: active
fact_kind: property_value
subject_key: kibi.source_mutation_lock_recovery
property_key: live_concurrent_writer_waited_for
operator: eq
value_type: bool
value_bool: false
tags:
  - negative-path
  - cli
  - recovery
origin:
  kind: agent
  recorded_at: '2026-12-29T12:02:06.631Z'
id: FACT-NEG-source-mutation-lock-live-writer-not-waited
type: fact
---
Why: the failure the concurrent-writer tests must reject.