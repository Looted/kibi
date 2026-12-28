---
title: A write read under another spelling leaves the caller's input as sent
status: active
priority: must
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-23T11:01:32.338Z'
id: SCEN-write-input-leaves-caller-input-unchanged
type: scenario
---
A write that gives a value under another spelling is read from a copy, and the input the caller holds stays as it was sent.