---
title: 'Refused: At least one of the Vibe hooks lets a guarded change through without warning the'
status: active
expects: rejection
tags:
  - negative-path
  - levels
text_ref: REQ-vibe-guarded-change-warns-agent-v2
origin:
  kind: agent
  recorded_at: '2026-12-18T21:01:10.324Z'
id: SCEN-NEG-vibe-guarded-change-warns
type: scenario
---
Given a project where at least one of the Vibe hooks lets a guarded change through without warning the agent. REQ-vibe-guarded-change-warns-agent-v2 forbids that, so Kibi rejects the outcome, and TEST-vibe-guarded-change-warns fails if the code allows it.