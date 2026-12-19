---
title: An approval is recorded with the person's name and words, and one without is refused
status: active
expects: success
tags:
  - levels
  - signoff
origin:
  kind: agent
  recorded_at: '2026-12-18T20:41:45.718Z'
id: SCEN-decision-approval-record
type: scenario
---
Given a level change waiting for the person's answer, when the person answers and the agent pipes the approval with the person's name and their words to kibi signoff --approve, then a file for that change is written under .kb/decision-approvals/ and the agent stages it. An approval whose name or words are empty, or still the placeholder, is refused and nothing is written.