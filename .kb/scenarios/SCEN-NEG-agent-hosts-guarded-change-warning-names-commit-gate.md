---
title: Refused when the warning does not name the commit gate
status: active
expects: rejection
tags:
  - negative-path
  - levels
text_ref: REQ-agent-hosts-guarded-change-warns-agent
origin:
  kind: agent
  recorded_at: '2026-12-18T18:29:33.332Z'
id: SCEN-NEG-agent-hosts-guarded-change-warning-names-commit-gate
type: scenario
---
Given a project where the warning does not name the commit gate, which REQ-agent-hosts-guarded-change-warns-agent forbids, then Kibi rejects that outcome, and TEST-agent-hosts-guarded-change-ask fails if the code allows it.