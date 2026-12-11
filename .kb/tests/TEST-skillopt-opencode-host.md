---
title: OpenCode host converts streams into scorer evidence, confines the target and runs the optimizer without tools
status: passing
priority: should
tags:
  - skillopt
  - opencode
  - integration
verification_scope: integration
verification_perspective: internal
origin:
  kind: agent
  ref: 'Operator request 2026-12-08: OpenCode as a third SkillOpt host'
  approved_by: maintainer
  recorded_at: '2026-12-08T21:34:23.022Z'
id: TEST-skillopt-opencode-host
type: test
---
## Context
The OpenCode host writes a private config with workspace-only file rules, denied private roots and only the evaluator broker as MCP server, converts `opencode run --format json` events into Codex-shaped JSONL with token usage, and runs the optimizer step with every tool denied. A stub executable stands in for the model, so no network is used.