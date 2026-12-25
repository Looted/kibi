---
title: Knowledge that only speaks about secrets is written
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-25T00:50:49.058Z'
id: SCEN-knowledge-write-secret-prose-accepted
type: scenario
---
Given a requirement whose text speaks about passwords, tokens or keys without holding a value, or cites a digest, an id or <redacted>, when it is written with kibi upsert and staged, then the write succeeds and kibi check --staged does not report a secret value.