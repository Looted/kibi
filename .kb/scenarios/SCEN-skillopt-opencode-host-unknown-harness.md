---
title: An unknown SkillOpt harness value is refused before any cell work
status: active
expects: rejection
tags:
  - skillopt
  - opencode
  - negative-path
origin:
  kind: agent
  ref: 'Operator request 2026-12-08: OpenCode as a third SkillOpt host'
  recorded_at: '2026-12-10T18:37:31.479Z'
id: SCEN-skillopt-opencode-host-unknown-harness
type: scenario
---
Given an operator who passes a harness value the SkillOpt host registry does not know
When the standalone host preflight resolves the host, or the campaign command selects it
Then the value is refused with a usage error before any cell work, and no cell runs on OpenCode or on the default host
And an opencode preflight without `--allow-paid` or `--skip-canary` is refused before the paid canary runs