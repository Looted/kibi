---
title: Nothing is logged unless the user enables it
status: active
origin:
  kind: agent
  recorded_at: '2026-12-29T20:42:16.378Z'
id: SCEN-NEG-shadow-answer-log-off
type: scenario
expects: rejection
---
Given local semantics in shadow mode without KIBI_SHADOW_LOG=1 in the process environment, even when the project .env.kibi sets it, when a shadow answer is given, then no log file is created.