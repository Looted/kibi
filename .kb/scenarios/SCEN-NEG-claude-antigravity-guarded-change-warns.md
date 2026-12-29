---
title: 'Refused: At least one of the Claude Code and Antigravity hooks lets a guarded change thro'
status: active
expects: rejection
tags:
  - negative-path
  - levels
text_ref: REQ-claude-antigravity-guarded-change-warns-agent-v2
origin:
  kind: agent
  recorded_at: '2026-12-18T20:59:41.908Z'
id: SCEN-NEG-claude-antigravity-guarded-change-warns
type: scenario
---
Given a project where at least one of the Claude Code and Antigravity hooks lets a guarded change through without warning the agent. REQ-claude-antigravity-guarded-change-warns-agent-v2 forbids that, so Kibi rejects the outcome, and TEST-claude-antigravity-guarded-change-warns fails if the code allows it.