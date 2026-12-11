---
title: Operator runs the held-out cohort of a skill on the claude-code or opencode host
status: active
tags:
  - skillopt
  - held-out
  - host
expects: success
origin:
  kind: agent
  ref: 'Held-out check on every SkillOpt host: the held-out cohort ran only through the Codex route, so a claude-code or opencode run could not be gated.'
  recorded_at: '2026-12-10T19:55:10.885Z'
id: SCEN-skillopt-held-out-host-neutral
type: scenario
---
Given an operator with a baseline skill body, a candidate manifest and a selected host (`--host claude-code` or `--host opencode`, with that host's executable and model variables)
When `campaign.ts held-out --skill kibi-decisions --candidate-manifest FILE --max-target-episodes 48 --allow-paid` runs
Then the held-out tasks are materialized once, every cell of the matrix runs on the selected host with the pinned model and `--cell-timeout-ms`, and each cell is recorded
And the reservation, execution lease, completeness check and terminal receipt are those of the Codex route
And the host and its CLI version are recorded, and the verdict is eligible only when the unchanged gates say so
