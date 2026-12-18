---
title: Every host warns the agent about a level change or a lowered floor and asks nobody
status: active
expects: success
tags:
  - levels
origin:
  kind: agent
  recorded_at: '2026-12-18T18:29:43.760Z'
id: SCEN-agent-hosts-guarded-change-warns-agent
type: scenario
---
Given a project at level test, when the agent edits package.json to set kibi.level to remember, or calls kb_upsert to lower a requirement's required_evidence from tested to asserted, then the hook of every host (Claude Code, Antigravity, Codex, Cursor, ZCode, OpenCode and Vibe) warns the agent that the change is the person's decision and that kibi check --staged blocks the commit until they approve it at signoff. No host asks the person, denies the call or stops it, and the agent carries on.