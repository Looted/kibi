---
title: 'Refused: The Vibe warning leaves out that the change is the person''s decision or that the'
status: active
expects: rejection
tags:
  - negative-path
  - levels
text_ref: REQ-vibe-guarded-change-warns-agent-v2
origin:
  kind: agent
  recorded_at: '2026-12-18T21:01:15.656Z'
id: SCEN-NEG-vibe-guarded-change-names-commit-gate
type: scenario
---
Given a project where the Vibe warning leaves out that the change is the person's decision or that the commit is blocked until they approve it at signoff unless an open assumption records that exact change. REQ-vibe-guarded-change-warns-agent-v2 forbids that, so Kibi rejects the outcome, and TEST-vibe-guarded-change-warns fails if the code allows it.