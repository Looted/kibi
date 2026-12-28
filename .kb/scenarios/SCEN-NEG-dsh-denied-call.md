---
title: Another tool call or a step the plugin refuses
status: active
expects: rejection
tags:
  - dsh
  - negative-path
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s.'
  recorded_at: '2026-12-25T02:45:12.306Z'
id: SCEN-NEG-dsh-denied-call
type: scenario
---
Given a tool call that opens no pull request, or a step, that dsh would allow, when the plugin denies or rejects it, then the plugin test fails, which checks that the decision comes back unchanged.