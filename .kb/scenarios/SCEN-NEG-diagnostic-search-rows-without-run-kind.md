---
title: A diagnostic usage row without its run kind is rejected
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2027-01-01T12:51:06.414Z'
id: SCEN-NEG-diagnostic-search-rows-without-run-kind
type: scenario
---
Given diagnostic mode on, when kb_search runs through the CLI or MCP, then a row that names no run kind is rejected.