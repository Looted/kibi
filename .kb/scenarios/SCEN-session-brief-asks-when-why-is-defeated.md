---
title: The session brief asks about a request that defeats a rule's why and does the rest
status: active
expects: success
tags:
  - session-brief
origin:
  kind: agent
  recorded_at: '2026-12-11T07:32:00.000Z'
id: SCEN-session-brief-asks-when-why-is-defeated
type: scenario
---
Given the session brief from kibi-agent-core, when an agent reads it at session start, then it is told that a request that defeats a recorded requirement's why is a question to ask, and that a change the why allows, which only goes past what the person said (a list they left open) or what its test checks, is a task: the agent makes it and corrects the record's wording. packages/agent-core/tests/session-brief.test.ts asserts the line.