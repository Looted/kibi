---
title: A long title never refuses the write
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2027-01-01T17:02:03.260Z'
id: SCEN-NEG-write-gives-title-over-100-warned
type: scenario
---
Given a requirement title over 100 characters, when it is written, then the write is not refused.
