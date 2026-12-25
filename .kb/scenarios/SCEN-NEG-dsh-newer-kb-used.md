---
title: Context built from a newer knowledge base
status: active
expects: rejection
tags:
  - dsh
  - negative-path
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s.'
  recorded_at: '2026-12-25T02:45:32.579Z'
id: SCEN-NEG-dsh-newer-kb-used
type: scenario
---
Given a manifest that records a newer schema, when the plugin mounts tools or skills or builds context from it, then the plugin and session tests fail.
