---
title: A second reminder in the same session
status: active
expects: rejection
tags:
  - dsh
  - negative-path
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s.'
  recorded_at: '2026-12-25T02:45:01.514Z'
id: SCEN-NEG-dsh-second-reminder
type: scenario
---
Given a session that was already reminded, when its turn is about to end again, then no second reminder is steered in; a plugin that steers two fails the plugin test.
