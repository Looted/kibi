---
title: 'Refused: At least one of the Codex, Cursor, ZCode and OpenCode hooks lets a guarded chang'
status: active
expects: rejection
tags:
  - negative-path
  - levels
text_ref: REQ-codex-cursor-zcode-opencode-guarded-change-warns-agent-v2
origin:
  kind: agent
  recorded_at: '2026-12-18T21:00:25.076Z'
id: SCEN-NEG-codex-cursor-zcode-opencode-guarded-change-warns
type: scenario
---
Given a project where at least one of the Codex, Cursor, ZCode and OpenCode hooks lets a guarded change through without warning the agent. REQ-codex-cursor-zcode-opencode-guarded-change-warns-agent-v2 forbids that, so Kibi rejects the outcome, and TEST-codex-cursor-zcode-opencode-guarded-change-warns fails if the code allows it.