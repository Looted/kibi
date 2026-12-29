---
title: A live concurrent writer is waited for, never reported as needing operator recovery
status: active
fact_kind: property_value
subject_key: kibi.source_mutation_lock_recovery
property_key: live_concurrent_writer_waited_for
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-823FE61038AB2A8F
claim_text: A source-mutating Kibi operation must wait for a live concurrent writer, not fail with SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED, when it sees a half-written owner record, separate brief missing-owner windows, or a holder pid owned by another user
origin:
  kind: agent
  recorded_at: '2026-12-29T10:36:08.059Z'
id: FACT-PROP-source-mutation-lock-live-writer-waits
type: fact
---
Why: false recovery-required errors under concurrent kb_upsert told agents to run the janitor against live locks.