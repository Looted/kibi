---
title: A malformed scenario is accepted
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T15:32:13.669Z'
id: SCEN-NEG-differential-runner-malformed-corpus-VIOLATED
type: scenario
---
A scenario with a wrong id, no findings or no assertions is accepted and the run passes. This is the failure side the corpus loader must not produce; the unit tests for validateScenario cover this case.
