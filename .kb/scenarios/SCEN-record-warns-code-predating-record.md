---
title: Writes warn when a related firm rule's code predates its record
status: active
origin:
  kind: agent
  recorded_at: '2026-12-25T12:43:57.030Z'
id: SCEN-record-warns-code-predating-record
type: scenario
---
Given a related firm requirement whose code got its behaviour before it was recorded, when another rule is recorded on the same code, then the result warns, naming the requirement, commit and subject, and that no-conflict compares records and not code.
