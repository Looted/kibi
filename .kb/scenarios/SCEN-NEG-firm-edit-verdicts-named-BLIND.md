---
title: A refused verdict that leaves the agent to guess the next one is wrong
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-31T10:30:44.584Z'
id: SCEN-NEG-firm-edit-verdicts-named-BLIND
type: scenario
---
Given a review with a verdict Kibi does not accept for the code, or without the conflictQuestion it needs, when Kibi refuses it, then nothing is recorded and the refusal carries the review to send instead.
