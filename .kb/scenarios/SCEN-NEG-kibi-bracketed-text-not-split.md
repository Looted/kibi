---
title: Bracketed scalar text is not split into a list
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-23T04:02:09.984Z'
id: SCEN-NEG-kibi-bracketed-text-not-split
type: scenario
---
Given a fact whose value_string is written in square brackets, when it is queried, then the value is not returned as a list of its parts.
