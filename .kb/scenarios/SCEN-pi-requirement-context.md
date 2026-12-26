---
title: A Pi session is briefed and sees linked requirements
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-25T02:34:56.699Z'
id: SCEN-pi-requirement-context
type: scenario
---
Given a Kibi workspace, when a Pi session starts a run and reads or edits linked code, then the session brief is in the conversation once and the call's result names the linked requirement.