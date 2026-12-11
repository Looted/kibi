---
title: A held-out run that stops early keeps the host and the cells it ran and is not complete
status: active
tags:
  - skillopt
  - held-out
  - negative-path
expects: rejection
origin:
  kind: agent
  ref: 'Held-out check on every SkillOpt host: the held-out cohort ran only through the Codex route, so a claude-code or opencode run could not be gated.'
  recorded_at: '2026-12-10T20:20:45.089Z'
id: SCEN-skillopt-held-out-unrecorded-cells
type: scenario
---
Given a held-out run on a selected host that stops after some cells
When the failure is persisted
Then the host, its CLI version and the cells that ran are on record and the campaign is marked failed, not complete
