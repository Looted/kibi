---
title: Dead source-authoring lock is reclaimed automatically when clean and cleaned by engine janitor when corrupt
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-21T08:29:28.904Z'
id: SCEN-source-mutation-lock-dead-holder-reclaim
type: scenario
---
Given a dead-PID source-authoring.lock with no unfinished recovery journals, a subsequent kb_upsert, kb_delete, kb_ingest_proof, or kb_apply_plan reclaims the lock atomically; given a corrupt or missing-owner lock with no unfinished journals, kibi engine janitor --apply cleans it while leaving live locks and locks with unfinished recovery journals intact.