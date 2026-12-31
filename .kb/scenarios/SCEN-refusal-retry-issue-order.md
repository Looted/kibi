---
title: The registry retry answers the earliest listed issue that yields one
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-29T14:58:45.907Z'
id: SCEN-refusal-retry-issue-order
type: scenario
---
Given a refused kb_upsert that lists an issue with no retry and then two issues that each have one, when the retry is built, then it corrects only what the earlier of the two names.