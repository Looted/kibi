---
title: A package without its bundle patch row
status: active
expects: rejection
tags:
  - dsh
  - negative-path
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s.'
  recorded_at: '2026-12-25T02:44:19.810Z'
id: SCEN-NEG-dsh-ships-no-patch
type: scenario
---
Given a packages/dsh manifest whose bundle patch is missing or adds another plugin row, when the package contract test reads it, then the test fails, so such a package is not published.
