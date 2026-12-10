---
title: A held-out artifact root bound to one host or CLI version refuses another
status: active
tags:
  - skillopt
  - held-out
  - negative-path
expects: rejection
origin:
  kind: agent
  ref: 'Held-out check on every SkillOpt host: the held-out cohort ran only through the Codex route, so a claude-code or opencode run could not be gated.'
  recorded_at: '2026-12-10T20:20:43.624Z'
id: SCEN-skillopt-held-out-host-mismatch
type: scenario
---
Given a held-out artifact root whose earlier run recorded one host and CLI version
When the held-out command runs on that root with another host, or with another version of the same host's CLI
Then it is refused with held_out_host_mismatch or held_out_cli_version_mismatch before any cell runs
