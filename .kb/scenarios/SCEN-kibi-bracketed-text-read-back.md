---
title: Bracketed text in a scalar property reads back as text
status: active
origin:
  kind: agent
  recorded_at: '2026-12-23T01:37:18.477Z'
id: SCEN-kibi-bracketed-text-read-back
type: scenario
---
Given a fact whose title or value_string is written in square brackets, when it is queried, then the same string comes back and not a list.
