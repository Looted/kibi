---
title: 'Refused: The Codex, Cursor, ZCode and OpenCode warning leaves out that the change is the '
status: active
expects: rejection
tags:
  - negative-path
  - levels
text_ref: REQ-codex-cursor-zcode-opencode-guarded-change-warns-agent-v2
origin:
  kind: agent
  recorded_at: '2026-12-18T21:00:30.800Z'
id: SCEN-NEG-codex-cursor-zcode-opencode-guarded-change-names-commit-gate
type: scenario
---
Given a project where the Codex, Cursor, ZCode and OpenCode warning leaves out that the change is the person's decision or that the commit is blocked until they approve it at signoff unless an open assumption records that exact change. REQ-codex-cursor-zcode-opencode-guarded-change-warns-agent-v2 forbids that, so Kibi rejects the outcome, and TEST-codex-cursor-zcode-opencode-guarded-change-warns fails if the code allows it.