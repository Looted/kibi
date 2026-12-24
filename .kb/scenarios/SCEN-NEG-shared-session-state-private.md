---
title: The store trusts a symlinked or foreign-owned state directory
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-23T22:49:04.468Z'
id: SCEN-NEG-shared-session-state-private
type: scenario
---
A state directory is a symlink or belongs to another user; the store must refuse it instead of reading or writing through it.