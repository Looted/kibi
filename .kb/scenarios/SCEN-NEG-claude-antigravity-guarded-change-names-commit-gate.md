---
title: 'Refused: The Claude Code and Antigravity warning leaves out that the change is the person'
status: active
expects: rejection
tags:
  - negative-path
  - levels
text_ref: REQ-claude-antigravity-guarded-change-warns-agent-v2
origin:
  kind: agent
  recorded_at: '2026-12-18T20:59:47.634Z'
id: SCEN-NEG-claude-antigravity-guarded-change-names-commit-gate
type: scenario
---
Given a project where the Claude Code and Antigravity warning leaves out that the change is the person's decision or that the commit is blocked until they approve it at signoff unless an open assumption records that exact change. REQ-claude-antigravity-guarded-change-warns-agent-v2 forbids that, so Kibi rejects the outcome, and TEST-claude-antigravity-guarded-change-warns fails if the code allows it.