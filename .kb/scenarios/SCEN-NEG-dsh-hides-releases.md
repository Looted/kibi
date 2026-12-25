---
title: A package that states no supported dsh releases
status: active
expects: rejection
tags:
  - dsh
  - negative-path
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s.'
  recorded_at: '2026-12-25T02:44:29.434Z'
id: SCEN-NEG-dsh-hides-releases
type: scenario
---
Given a packages/dsh manifest without engines.dsh, or with a peer range that differs from it, when the package contract test reads it, then the test fails.
