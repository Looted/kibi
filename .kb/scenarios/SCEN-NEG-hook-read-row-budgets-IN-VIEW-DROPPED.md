---
title: A requirement in view is dropped because the session characters are spent
status: active
expects: rejection
priority: must
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-09T12:27:56.100Z'
id: SCEN-NEG-hook-read-row-budgets-IN-VIEW-DROPPED
type: scenario
---
Given a session whose characters earlier hooks spent, when a whole-file read shows only one of two unseen requirements of its symbol and drops the one with rests_on, then it is refused: both are shown within the event's limits, the one with rests_on first. packages/agent-core/tests/read-context.test.ts exercises it.
