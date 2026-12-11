---
title: An OpenCode target cell that keeps a shell or web tool enabled is rejected
status: active
tags:
  - skillopt
  - opencode
  - negative-path
expects: rejection
origin:
  kind: agent
  ref: 'Operator request 2026-12-08: OpenCode as a third SkillOpt host'
  approved_by: maintainer
  recorded_at: '2026-12-08T21:39:11.217Z'
id: SCEN-skillopt-opencode-host-tool-leak
type: scenario
---
Given an OpenCode target cell whose generated config leaves a shell, web or search tool enabled
When the cell is prepared and its permissions are checked against the host contract
Then the cell is rejected, because every tool other than the evaluator broker and the workspace file tools must be denied