---
title: A supersede call without approvedPlanHash returns the plan and writes nothing, and a call with a stale hash writes nothing.
status: active
priority: must
expects: success
tags:
  - supersede
origin:
  kind: agent
  recorded_at: '2026-12-16T15:09:11.218Z'
id: SCEN-kibi-supersede-write-nothing-until-caller
type: scenario
---
Given a requirement with a symbol, a scenario and a proved test, when kibi supersede is called without approvedPlanHash, then it returns outcome plan_returned with a planHash and the workspace is byte for byte unchanged. Given a plan whose workspace changed after it was returned, when the call sends the old hash, then it is refused with SUPERSEDE_PLAN_HASH_MISMATCH and nothing is written.