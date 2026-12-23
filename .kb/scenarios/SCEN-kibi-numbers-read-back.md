---
title: A negative number reads back and a non-finite one is refused
status: active
origin:
  kind: agent
  recorded_at: '2026-12-23T01:37:11.068Z'
id: SCEN-kibi-numbers-read-back
type: scenario
---
Given a fact written with a negative value_int or value_number, when it is queried, then the same number comes back; and given a source holding NaN or an infinity, when kibi sync runs, then it refuses that source by field and value and compiles the others.
