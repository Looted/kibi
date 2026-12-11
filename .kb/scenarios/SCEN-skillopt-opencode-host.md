---
title: Operator runs SkillOpt cells and the revise step on the OpenCode CLI against an OpenAI-compatible endpoint
status: active
tags:
  - skillopt
  - opencode
  - evaluation
expects: success
origin:
  kind: agent
  ref: 'Operator request 2026-12-08: OpenCode as a third SkillOpt host'
  approved_by: maintainer
  recorded_at: '2026-12-08T21:36:38.954Z'
id: SCEN-skillopt-opencode-host
type: scenario
---
Given an operator who selects a harness, models and efforts for a SkillOpt run
When the selection is `KIBI_SKILLOPT_HOST=opencode` with a provider, pinned `coder` models and campaign evaluate, confirm, revise or the host cell smoke launches a cell
Then the cell runs `opencode run --format json` with the selected provider/model, only the brokered Kibi MCP server, the assembled project skills, a private config and home, file tools confined to the workspace and no shell or web tools
And the revise step runs with every tool denied and no MCP server
And its stream, including host tool output and token usage, is converted to Codex-shaped evidence and scored by the unchanged evaluator
And with no selection the run uses Codex
And an unknown harness value is refused before any cell work