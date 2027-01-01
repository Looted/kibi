---
title: The first-run telemetry notice names the build commit
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2027-01-01T13:56:26.215Z'
id: SCEN-first-run-telemetry-notice-names-commit
type: scenario
---
Given telemetry that is on and a notice not yet shown, when a kibi CLI command runs, then the notice printed on stderr names the commit Kibi was built from among the things telemetry collects, and it is printed once.