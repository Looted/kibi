---
title: A stored title is not rewritten as a typed literal
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-17T21:16:06.421Z'
id: SCEN-NEG-kibi-read-back-typed-string-literal
type: scenario
---
Given a requirement whose title holds an unclosed parenthesis, when kb_upsert sends only origin for it, then the stored title is not the serialized typed literal, wrapped once or twice.
