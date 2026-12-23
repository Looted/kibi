---
title: A non-finite number is not stored
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-23T04:02:07.350Z'
id: SCEN-NEG-kibi-non-finite-number-refused
type: scenario
---
Given a source holding NaN or an infinity, when kibi sync runs, then that source is quarantined and no number is stored from it.
