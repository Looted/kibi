---
title: Evaluate, confirm and revise cannot reach held-out tasks
status: active
tags:
  - skillopt
  - held-out
  - negative-path
expects: rejection
origin:
  kind: agent
  ref: 'Held-out check on every SkillOpt host: the held-out cohort ran only through the Codex route, so a claude-code or opencode run could not be gated.'
  recorded_at: '2026-12-10T20:20:45.959Z'
id: SCEN-skillopt-held-out-isolation
type: scenario
---
Given an operator who asks a development or train command for the held-out split
When `campaign.ts evaluate --split held-out` runs, or evaluate, confirm or revise prepare their fixtures
Then the split is refused with a usage error, those routes materialize no held-out task, and the held-out record is refused as revise feedback
