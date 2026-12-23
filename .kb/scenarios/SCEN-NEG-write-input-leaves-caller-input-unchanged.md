---
title: A change to the caller's input while reading it is refused
status: active
priority: must
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-23T12:55:27.100Z'
tags:
  - negative-path
id: SCEN-NEG-write-input-leaves-caller-input-unchanged
type: scenario
---
Reading an input the caller holds that nothing may change: a change to it is refused, so a write never goes on with an input it altered.