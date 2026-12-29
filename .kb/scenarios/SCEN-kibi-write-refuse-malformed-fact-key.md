---
title: A dotted key is written
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-29T02:20:41.616Z'
id: SCEN-kibi-write-refuse-malformed-fact-key
type: scenario
---
Given a fact whose subject_key is dotted words, when it is written, then the write succeeds.
