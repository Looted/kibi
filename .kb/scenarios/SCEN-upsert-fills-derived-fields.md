---
title: 'REQ-upsert-fills-derived-fields: happy path'
status: active
expects: success
priority: must
tags:
  - mutation
  - modeling
origin:
  kind: agent
  recorded_at: '2026-12-14T08:14:54.662Z'
id: SCEN-upsert-fills-derived-fields
type: scenario
---
Given a requirement write that sends a stale semantic_source_hash, a version of v0 and no logic_claims, and an update that sends no title or status, when kb_upsert runs, then it writes the version, source field, hash and logic claims Kibi derives from the statement and the stored title and status, and lists each in derivedFields as filled or replaced. derived-fields.test.ts, mutation.test.ts and upsert-review-lanes.test.ts exercise it.