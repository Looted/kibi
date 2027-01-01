---
title: A diagnostic kb_search row records the returned ids and the searched commit
status: active
origin:
  kind: agent
  recorded_at: '2027-01-01T10:21:52.685Z'
id: SCEN-diagnostic-search-rows
type: scenario
---
Given diagnostic mode on, when kb_search runs through the CLI or MCP, then each row lists the returned ids in rank order, the governing ids, the ranking and the searched commit, and the answer is the one given with the mode off.
