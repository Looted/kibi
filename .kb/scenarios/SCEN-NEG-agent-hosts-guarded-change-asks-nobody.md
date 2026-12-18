---
title: Refused when a host's hook asks the person, denies the call or stops it for a guarded change
status: active
expects: rejection
tags:
  - negative-path
  - levels
text_ref: REQ-agent-hosts-guarded-change-warns-agent
origin:
  kind: agent
  recorded_at: '2026-12-18T18:29:39.913Z'
id: SCEN-NEG-agent-hosts-guarded-change-asks-nobody
type: scenario
---
Given a project where a host's hook asks the person, denies the call or stops it for a guarded change, which REQ-agent-hosts-guarded-change-warns-agent forbids, then Kibi rejects that outcome, and TEST-agent-hosts-guarded-change-ask fails if the code allows it.