---
title: 'Refused: One of the Claude Code and Antigravity hooks still prompts the person, denies th'
status: active
expects: rejection
tags:
  - negative-path
  - levels
text_ref: REQ-claude-antigravity-guarded-change-warns-agent-v2
origin:
  kind: agent
  recorded_at: '2026-12-18T20:59:53.463Z'
id: SCEN-NEG-claude-antigravity-guarded-change-asks-nobody
type: scenario
---
Given a project where one of the Claude Code and Antigravity hooks still prompts the person, denies the tool call or stops it, which halts a session nobody is watching. REQ-claude-antigravity-guarded-change-warns-agent-v2 forbids that, so Kibi rejects the outcome, and TEST-claude-antigravity-guarded-change-warns fails if the code allows it.