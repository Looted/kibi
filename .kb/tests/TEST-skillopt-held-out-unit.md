---
title: The held-out campaign records its host, binds its root, budgets its cells and keeps held-out fixtures to its own route
status: passing
priority: should
tags:
  - skillopt
  - held-out
  - unit
verification_scope: unit
verification_perspective: internal
origin:
  kind: agent
  ref: 'Held-out check on every SkillOpt host: the held-out cohort ran only through the Codex route, so a claude-code or opencode run could not be gated.'
  recorded_at: '2026-12-10T19:55:13.873Z'
id: TEST-skillopt-held-out-unit
type: test
---
## Context
Covers runHeldOutCampaign with fake hosts, the host-neutral runtime check, the held-out and development fixture materializers, and the campaign command's options.