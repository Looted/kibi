---
title: A value REQ-retry-keeps-or-names-values forbids is refused or not produced
status: active
priority: must
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-22T11:14:58.077Z'
tags:
  - negative-path
id: SCEN-NEG-retry-keeps-or-names-values
type: scenario
---
A refused write must not drop a value the caller sent from its retry without naming that value in the refusal, or the caller loses it unnoticed.