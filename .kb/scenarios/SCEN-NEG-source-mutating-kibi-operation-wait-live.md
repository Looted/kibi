---
title: Asking for operator recovery against a live concurrent writer is rejected
status: active
expects: rejection
tags:
  - negative-path
  - cli
  - recovery
origin:
  kind: agent
  recorded_at: '2026-12-29T12:00:55.351Z'
id: SCEN-NEG-source-mutating-kibi-operation-wait-live
type: scenario
---
Given a live concurrent writer holds the workspace source lock
When a source-mutating Kibi operation reports SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED instead of waiting for it
Then the concurrent-writer tests reject that behaviour