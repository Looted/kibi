---
title: 'Refused: One of the Codex, Cursor, ZCode and OpenCode hooks still prompts the person, den'
status: active
expects: rejection
tags:
  - negative-path
  - levels
text_ref: REQ-codex-cursor-zcode-opencode-guarded-change-warns-agent-v2
origin:
  kind: agent
  recorded_at: '2026-12-18T21:00:36.510Z'
id: SCEN-NEG-codex-cursor-zcode-opencode-guarded-change-asks-nobody
type: scenario
---
Given a project where one of the Codex, Cursor, ZCode and OpenCode hooks still prompts the person, denies the tool call or stops it, which halts a session nobody is watching. REQ-codex-cursor-zcode-opencode-guarded-change-warns-agent-v2 forbids that, so Kibi rejects the outcome, and TEST-codex-cursor-zcode-opencode-guarded-change-warns fails if the code allows it.