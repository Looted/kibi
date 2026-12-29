---
title: A key with a blank is refused without being repeated
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-29T02:20:44.104Z'
id: SCEN-NEG-kibi-write-refuse-malformed-fact-key
type: scenario
---
Given a fact whose subject_key holds spaces, when kb_upsert sends it, then the write is refused, the field is named and the value is not repeated.
