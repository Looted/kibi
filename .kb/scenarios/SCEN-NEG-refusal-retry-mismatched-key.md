---
title: A refused mismatched fact key is retried with the key as sent
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-29T16:58:02.613Z'
id: SCEN-NEG-refusal-retry-mismatched-key
type: scenario
---
Given a fact whose sent claim_key or canonical_key does not match, when the write is prepared, then Kibi does not replace the sent key and the write stays refused.