---
title: An OpenCode stream that ends in an error is converted into a failed turn
status: active
expects: rejection
tags:
  - skillopt
  - opencode
  - negative-path
origin:
  kind: agent
  ref: 'Operator request 2026-12-08: OpenCode as a third SkillOpt host'
  recorded_at: '2026-12-10T18:37:32.292Z'
id: SCEN-skillopt-opencode-host-errored-stream
type: scenario
---
Given an OpenCode run whose event stream ends in an error event or in a finish reason other than stop
When the stream is converted into Codex-shaped events
Then the conversion emits a failed turn carrying the error and no completed turn, so evidence replay and scoring never read the run as finished