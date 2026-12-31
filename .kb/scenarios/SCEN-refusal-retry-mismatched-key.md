---
title: A refused mismatched fact key is retried with the derived key
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-29T12:41:15.500Z'
id: SCEN-refusal-retry-mismatched-key
type: scenario
---
Given a grounding fact whose claim_key does not match its claim_text, or a predicate fact whose canonical_key does not match its name and arguments, when kb_upsert refuses it, then the retry input holds the derived key.