---
title: An answer without null scores carries no label
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-30T18:15:29.648Z'
id: SCEN-NEG-search-confidence-calibration
type: scenario
---
Given no null scores yet or an unreadable parameter file, when a search is answered, then it carries no confidence label.