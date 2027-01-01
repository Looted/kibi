---
title: An agent reads the accepted verdict before recording a firm-edit review
status: active
origin:
  kind: agent
  recorded_at: '2026-12-31T10:21:26.818Z'
id: SCEN-firm-edit-verdicts-named
type: scenario
---
Given an edit of code that implements a firm requirement, when the agent runs kb_check, then each symbol is listed with the verdicts Kibi accepts now and why. When the agent sends a verdict Kibi does not accept, then the refusal carries the review to send instead.
