---
title: A property-only update keeps a title that holds an unclosed parenthesis
status: active
origin:
  kind: agent
  recorded_at: '2026-12-17T21:16:05.380Z'
id: SCEN-kibi-read-back-typed-string-literal
type: scenario
expects: success
---
Given a requirement whose title holds an unclosed parenthesis and a non-ASCII ellipsis, when kb_upsert sends only origin for it, twice, then the stored title is still the same plain text.
