---
title: Live locks, unfinished recovery journals, and recovery-required markers refuse automatic reclaim and janitor cleanup
status: active
expects: rejection
tags:
  - negative-path
  - cli
  - recovery
origin:
  kind: agent
  recorded_at: '2026-12-21T11:24:32.145Z'
id: SCEN-NEG-source-mutation-lock-dead-holder-reclaim
type: scenario
---
Given a source-authoring.lock held by a live PID, or held by a dead PID alongside an unfinished recovery journal or explicit recovery-required.json marker, when a source-mutating operation runs or kibi engine janitor --apply executes, automatic reclaim is refused with SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED or timeout and janitor keeps the lock intact.