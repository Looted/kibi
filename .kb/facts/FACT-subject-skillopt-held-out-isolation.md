---
title: SkillOpt held-out tasks are reachable only through the held-out command
status: active
fact_kind: subject
subject_key: kibi.skillopt.held_out_isolation
canonical_key: req.req_skillopt_held_out_isolation
tags:
  - strict-lane
origin:
  kind: agent
  ref: 'Held-out check on every SkillOpt host: the held-out cohort ran only through the Codex route, so a claude-code or opencode run could not be gated.'
  recorded_at: '2026-12-10T19:54:13.576Z'
id: FACT-subject-skillopt-held-out-isolation
type: fact
---
Held-out tasks are materialized, run and recorded only by the held-out command; the development, train and revise routes never see them.