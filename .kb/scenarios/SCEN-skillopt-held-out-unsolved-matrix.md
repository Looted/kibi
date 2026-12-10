---
title: A held-out matrix that is incomplete or does not beat its arms is ineligible
status: active
tags:
  - skillopt
  - held-out
  - negative-path
expects: rejection
origin:
  kind: agent
  ref: 'Held-out check on every SkillOpt host: the held-out cohort ran only through the Codex route, so a claude-code or opencode run could not be gated.'
  recorded_at: '2026-12-10T20:20:44.354Z'
id: SCEN-skillopt-held-out-unsolved-matrix
type: scenario
---
Given a held-out run whose cells fail the shared completeness check or the gates against the baseline and comparator
When the terminal receipt is written
Then the verdict is HELD_OUT_MATRIX_INELIGIBLE and nothing is reported as eligible
