---
title: 'Refused: the reminder repeats and keeps the run going'
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-25T02:36:06.038Z'
text_ref: REQ-pi-decision-reminders
tags:
  - negative-path
id: SCEN-NEG-pi-decision-reminders
type: scenario
---
Given a Pi session whose end-of-turn reminder is added again after the run it asked for, the outcome is rejected and the hook test fails.