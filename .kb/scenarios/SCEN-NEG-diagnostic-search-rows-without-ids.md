---
title: A kb_search row without the returned ids is rejected
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2027-01-01T10:21:54.516Z'
id: SCEN-NEG-diagnostic-search-rows-without-ids
type: scenario
---
Given diagnostic mode on, when kb_search returns decisions, then a row that holds only their count is rejected.
