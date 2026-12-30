---
title: An enabled shadow log records each shadow answer beside the built-in one
status: active
origin:
  kind: agent
  recorded_at: '2026-12-29T20:42:07.204Z'
id: SCEN-shadow-answer-log-enabled
type: scenario
---
Given local semantics in shadow mode and KIBI_SHADOW_LOG=1 in the process environment, when kibi semantic-advisor and kibi model answer, then .kb/briefs/shadow/answers.jsonl holds each shadow answer beside the built-in answer and Git ignores it.