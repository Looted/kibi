---
title: A requirement not shown again after compaction
status: active
expects: rejection
tags:
  - dsh
  - negative-path
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s.'
  recorded_at: '2026-12-25T02:45:23.634Z'
id: SCEN-NEG-dsh-row-lost
type: scenario
---
Given a requirement shown before a compaction, when the agent reads the file afterwards and gets no row, then the plugin test fails.
