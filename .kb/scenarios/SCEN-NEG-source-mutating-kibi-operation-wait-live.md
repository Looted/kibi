---
title: A lock that no live writer is shown to hold is still refused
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
Given a workspace source lock whose owner record stays missing past the grace time, so no live writer is shown to hold it
When a source-mutating Kibi operation tries to take the lock
Then it is refused with SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED instead of waiting on