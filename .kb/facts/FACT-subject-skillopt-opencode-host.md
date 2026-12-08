---
title: SkillOpt OpenCode target host
status: active
fact_kind: subject
subject_key: kibi.skillopt.opencode_host
canonical_key: req.req_skillopt_opencode_host
tags:
  - strict-lane
origin:
  kind: agent
  ref: 'Operator request 2026-12-08: OpenCode as a third SkillOpt host'
  approved_by: maintainer
  recorded_at: '2026-12-08T21:33:19.475Z'
id: FACT-subject-skillopt-opencode-host
type: fact
---
OpenCode CLI as an opt-in SkillOpt target and optimizer host: each cell exposes only the evaluator broker as MCP server, runs preflight and a target-model canary first, and talks to an OpenAI-compatible endpoint. Other hosts are separate.