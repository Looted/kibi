---
title: 'Refused: One of the Vibe hooks still prompts the person, denies the tool call or stops it'
status: active
expects: rejection
tags:
  - negative-path
  - levels
text_ref: REQ-vibe-guarded-change-warns-agent-v2
origin:
  kind: agent
  recorded_at: '2026-12-18T21:01:20.852Z'
id: SCEN-NEG-vibe-guarded-change-asks-nobody
type: scenario
---
Given a project where one of the Vibe hooks still prompts the person, denies the tool call or stops it, which halts a session nobody is watching. REQ-vibe-guarded-change-warns-agent-v2 forbids that, so Kibi rejects the outcome, and TEST-vibe-guarded-change-warns fails if the code allows it.