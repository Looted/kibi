---
title: Refused when a host's hook lets a guarded change through without warning the agent
status: active
expects: rejection
tags:
  - negative-path
  - levels
text_ref: REQ-agent-hosts-guarded-change-warns-agent
origin:
  kind: agent
  recorded_at: '2026-12-18T18:29:26.929Z'
id: SCEN-NEG-agent-hosts-guarded-change-warns-every-host
type: scenario
---
Given a project where a host's hook lets a guarded change through without warning the agent, which REQ-agent-hosts-guarded-change-warns-agent forbids, then Kibi rejects that outcome, and TEST-agent-hosts-guarded-change-ask fails if the code allows it.