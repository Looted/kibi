---
title: A kb_search row without the searched commit is rejected
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2027-01-01T12:51:22.499Z'
id: SCEN-NEG-diagnostic-search-rows-without-commit
type: scenario
---
Given diagnostic mode on in a Git checkout, when kb_search runs, then a row that names no searched commit is rejected.