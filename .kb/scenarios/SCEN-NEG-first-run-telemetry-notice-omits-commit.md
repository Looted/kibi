---
title: A first-run telemetry notice that omits the build commit is rejected
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2027-01-01T13:56:27.695Z'
id: SCEN-NEG-first-run-telemetry-notice-omits-commit
type: scenario
---
Given a first-run notice that lists what telemetry collects without the commit Kibi was built from, when the notice is checked against what a kibi CLI command prints, then it is rejected.