---
title: The Codex, Cursor, ZCode and OpenCode hooks warn the agent about a level change or a lowered floor and ask nobody
status: active
expects: success
tags:
  - levels
origin:
  kind: agent
  recorded_at: '2026-12-18T21:00:37.638Z'
id: SCEN-codex-cursor-zcode-opencode-guarded-change-warns-agent
type: scenario
---
Given a project at level test, when the agent edits package.json to set kibi.level to remember, or lowers a requirement's required_evidence from tested to asserted, then the Codex, Cursor, ZCode and OpenCode hook warns the agent that the change is the person's decision and that kibi check --staged blocks the commit until they approve it at signoff unless an open assumption records that exact change. The hook asks nobody, denies nothing and stops nothing, and the agent carries on.