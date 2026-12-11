---
title: A brief that calls every added field or exception a conflict is rejected
status: active
expects: rejection
tags:
  - session-brief
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-11T07:32:00.000Z'
id: SCEN-NEG-session-brief-asks-when-why-is-defeated-ANY-ADDITION
type: scenario
---
Given a session brief that tells the agent to ask whenever a request adds a field or an exception to a recorded rule, when it is checked against the requirement, then it is rejected: an agent would stop on a request that keeps the rule's reason, such as a boolean flag added to a payload whose rule the person never stated as an exhaustive list.