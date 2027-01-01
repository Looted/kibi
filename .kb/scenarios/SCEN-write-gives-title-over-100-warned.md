---
title: A title over 100 characters is warned about
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2027-01-01T17:02:01.401Z'
id: SCEN-write-gives-title-over-100-warned
type: scenario
---
Given a requirement title over 100 characters, when kb_upsert, kb_record or kb_supersede writes it, then the write is applied and the result asks for a shorter title.
